import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import OpenAI from "openai";
import { randomBytes, createHash } from "crypto";
import bcrypt from "bcryptjs";
import multer from "multer";
import path from "path";
import fs from "fs";
import { db } from "./db";
import { conversations, messages, memories, userCredits, creditTransactions, users, passwordResetTokens, cryptoPayments } from "@shared/schema";
import { ethers } from "ethers";
import { eq, desc, sql, inArray } from "drizzle-orm";
import { webSearch, scrapePage, searchAndScrape, buildSearchContext } from "./webSearch";
import { SUBSCRIPTION_TIERS, CREDIT_PACKS, getModelPrice, CHAT_MODELS, IMAGE_MODELS, VIDEO_MODELS, calculateCreditsFromTokens, updateDynamicPricing } from "./pricing";
import { stripeService } from "./stripeService";
import { getStripePublishableKey, getUncachableStripeClient } from "./stripeClient";
import { extractMemories, evolveMemories, getRelevantMemories, consolidateMemories } from "./memoryEngine";

// Configure multer for file uploads
const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max
    files: 10, // Max 10 files at once
  },
});

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}
function comparePassword(password: string, hash: string): Promise<boolean> {
  const sha256Hash = createHash("sha256").update(password).digest("hex");
  if (hash === sha256Hash) return Promise.resolve(true);
  return bcrypt.compare(password, hash);
}

function generateToken(): string {
  return randomBytes(32).toString("hex");
}

function saveBase64Image(dataUrl: string): string {
  const match = dataUrl.match(/^data:image\/(\w+);base64,(.+)$/);
  if (!match) return dataUrl;
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  const filename = `img_${Date.now()}_${randomBytes(4).toString("hex")}.${ext}`;
  const filePath = path.join(uploadsDir, filename);
  fs.writeFileSync(filePath, buffer);
  return `/uploads/${filename}`;
}

const openrouter = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENROUTER_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY,
});

// Check if user has enough credits (pre-check before API call)
async function checkCredits(userId: string, minCredits: number = 0.1): Promise<{ success: boolean; error?: string; currentCredits?: number }> {
  try {
    let [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
    
    if (!userCredit) {
      await db.insert(userCredits).values({
        visitorId: userId,
        credits: "50",
        subscriptionTier: "free",
      });
      return { success: true, currentCredits: 50 };
    }
    
    const currentCredits = parseFloat(userCredit.credits);
    
    if (userCredit.subscriptionTier === "unlimited") {
      return { success: true, currentCredits: 999999 };
    }
    
    if (currentCredits < minCredits) {
      return { success: false, error: "insufficient credits" };
    }
    
    return { success: true, currentCredits };
  } catch (error) {
    console.error("Credit check error:", error);
    return { success: false, error: "failed to check credits" };
  }
}

// Deduct credits based on actual token usage (for chat)
async function deductCreditsFromUsage(
  userId: string, 
  modelId: string, 
  promptTokens: number, 
  completionTokens: number
): Promise<{ success: boolean; error?: string; creditsUsed?: number }> {
  try {
    const creditsToDeduct = calculateCreditsFromTokens(modelId, promptTokens, completionTokens);
    
    const [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
    
    if (!userCredit) {
      return { success: false, error: "user not found" };
    }
    
    if (userCredit.subscriptionTier === "unlimited") {
      return { success: true, creditsUsed: 0 };
    }
    
    const currentCredits = parseFloat(userCredit.credits);
    const newCredits = Math.max(0, currentCredits - creditsToDeduct).toFixed(2);
    
    await db.update(userCredits)
      .set({ credits: newCredits, updatedAt: new Date() })
      .where(eq(userCredits.visitorId, userId));
    
    const modelPrice = getModelPrice(modelId);
    await db.insert(creditTransactions).values({
      visitorId: userId,
      amount: (-creditsToDeduct).toString(),
      action: "chat",
      model: modelId,
      description: `${promptTokens + completionTokens} tokens using ${modelPrice?.modelName || modelId}`,
    });
    
    return { success: true, creditsUsed: creditsToDeduct };
  } catch (error) {
    console.error("Credit deduction error:", error);
    return { success: false, error: "failed to process credits" };
  }
}

// Deduct flat-rate credits for images/video
async function deductCredits(userId: string, modelId: string, action: "chat" | "image" | "video"): Promise<{ success: boolean; error?: string; creditsUsed?: number }> {
  try {
    const modelPrice = getModelPrice(modelId);
    const creditsToDeduct = modelPrice?.creditsPerUse || (action === "chat" ? 0.2 : action === "image" ? 5 : 50);
    
    const [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
    
    if (!userCredit) {
      await db.insert(userCredits).values({
        visitorId: userId,
        credits: "50",
        subscriptionTier: "free",
      });
      return deductCredits(userId, modelId, action);
    }
    
    const currentCredits = parseFloat(userCredit.credits);
    
    if (userCredit.subscriptionTier === "unlimited") {
      return { success: true, creditsUsed: 0 };
    }
    
    if (currentCredits < creditsToDeduct) {
      return { success: false, error: "insufficient credits" };
    }
    
    const newCredits = (currentCredits - creditsToDeduct).toFixed(2);
    
    await db.update(userCredits)
      .set({ credits: newCredits, updatedAt: new Date() })
      .where(eq(userCredits.visitorId, userId));
    
    await db.insert(creditTransactions).values({
      visitorId: userId,
      amount: (-creditsToDeduct).toString(),
      action,
      model: modelId,
      description: `${action} generation using ${modelPrice?.modelName || modelId}`,
    });
    
    return { success: true, creditsUsed: creditsToDeduct };
  } catch (error) {
    console.error("Credit deduction error:", error);
    return { success: false, error: "failed to process credits" };
  }
}

async function seedAdminAccount() {
  try {
    const ADMIN_ID = "0a773449-998f-4751-8f9f-4c8bad0d1a5e";
    const ADMIN_USERNAME = "oli";
    const ADMIN_APPLE_IDS = [
      "001856.36d1be0832804efea34d8156518738b0.0503",
      "001856.f1a9eac8f639415899343e2b746e2e57.2225",
    ];
    const ADMIN_EMAIL = "oliver.t.morley@gmail.com";

    let adminUser: any = null;

    const [byId] = await db.select().from(users).where(eq(users.id, ADMIN_ID));
    if (byId) {
      adminUser = byId;
    }

    if (!adminUser) {
      const [byUsername] = await db.select().from(users).where(eq(users.username, ADMIN_USERNAME));
      if (byUsername) adminUser = byUsername;
    }

    if (!adminUser) {
      for (const appleId of ADMIN_APPLE_IDS) {
        const [byApple] = await db.select().from(users).where(eq(users.appleId, appleId));
        if (byApple) { adminUser = byApple; break; }
      }
    }

    if (!adminUser) {
      console.log("Seeding admin account...");
      const [newAdmin] = await db.insert(users).values({
        id: ADMIN_ID,
        username: ADMIN_USERNAME,
        password: "$2b$12$p2juJB3Vgm5Y7XL/FRal5e4xjsZwKgP4abzpaY3UozHTdmggJGBpC",
        email: ADMIN_EMAIL,
        isAdmin: true,
        appleId: ADMIN_APPLE_IDS[0],
      }).returning();
      adminUser = newAdmin;
    } else if (!adminUser.isAdmin) {
      await db.update(users).set({ isAdmin: true }).where(eq(users.id, adminUser.id));
    }

    const adminId = adminUser.id;
    const [existingCredits] = await db.select().from(userCredits).where(eq(userCredits.visitorId, adminId));
    if (!existingCredits) {
      await db.insert(userCredits).values({
        visitorId: adminId,
        credits: "999999",
        subscriptionTier: "unlimited",
      });
    } else if (existingCredits.subscriptionTier !== "unlimited" || parseFloat(existingCredits.credits) < 999999) {
      await db.update(userCredits).set({
        credits: "999999",
        subscriptionTier: "unlimited",
      }).where(eq(userCredits.visitorId, adminId));
    }
    console.log("Admin account seeded successfully (id:", adminId + ")");
  } catch (error) {
    console.error("Admin seed error:", error);
  }
}

function getCoinGeckoId(symbol: string): string {
  const map: Record<string, string> = {
    'BTC': 'bitcoin', 'ETH': 'ethereum', 'SOL': 'solana', 'XRP': 'ripple',
    'ADA': 'cardano', 'DOGE': 'dogecoin', 'DOT': 'polkadot', 'AVAX': 'avalanche-2',
    'LINK': 'chainlink', 'MATIC': 'matic-network', 'UNI': 'uniswap', 'ATOM': 'cosmos',
    'LTC': 'litecoin', 'BNB': 'binancecoin', 'SHIB': 'shiba-inu', 'PEPE': 'pepe',
  };
  return map[symbol.toUpperCase()] || symbol.toLowerCase();
}

function periodToDays(period?: string): number {
  const map: Record<string, number> = { '1d': 1, '5d': 5, '1mo': 30, '3mo': 90, '6mo': 180, '1y': 365 };
  return map[period || '1mo'] || 30;
}

export async function registerRoutes(app: Express): Promise<Server> {
  await seedAdminAccount();
  const errorReports: Array<{ timestamp: string; error: string; stack?: string; platform?: string; info?: string }> = [];

  app.post("/api/error-report", (req: Request, res: Response) => {
    const { error, stack, platform, info } = req.body;
    const report = { timestamp: new Date().toISOString(), error, stack, platform, info };
    errorReports.unshift(report);
    if (errorReports.length > 50) errorReports.length = 50;
    console.error(`[CLIENT ERROR] Platform: ${platform || 'unknown'}`);
    console.error(`[CLIENT ERROR] Message: ${error}`);
    if (stack) console.error(`[CLIENT ERROR] Stack: ${stack}`);
    if (info) console.error(`[CLIENT ERROR] Info: ${info}`);
    res.json({ received: true });
  });

  app.get("/api/error-report", (_req: Request, res: Response) => {
    if (errorReports.length === 0) {
      return res.send(`<html><head><meta name="viewport" content="width=device-width"><title>Axyl Crash Reports</title><style>body{font-family:system-ui;padding:20px;background:#111;color:#aaa}h1{color:#fff}</style></head><body><h1>Axyl Crash Reports</h1><p>No crash reports yet. Open the app on your iOS device and if it crashes, the error will appear here.</p><p><a href="/api/error-report" style="color:#6af">Refresh</a></p></body></html>`);
    }
    const rows = errorReports.map(r => `<div style="border:1px solid #333;padding:12px;margin:8px 0;border-radius:8px"><b style="color:#f66">${r.error}</b><br><small style="color:#888">${r.timestamp} &middot; ${r.platform || 'unknown'}</small>${r.stack ? `<pre style="overflow-x:auto;font-size:11px;color:#ccc;background:#1a1a1a;padding:8px;border-radius:4px;margin-top:8px">${r.stack}</pre>` : ''}${r.info ? `<details><summary style="color:#888;cursor:pointer">Component Stack</summary><pre style="font-size:11px;color:#999">${r.info}</pre></details>` : ''}</div>`).join('');
    res.send(`<html><head><meta name="viewport" content="width=device-width"><title>Axyl Crash Reports</title><style>body{font-family:system-ui;padding:20px;background:#111;color:#aaa}h1{color:#fff}pre{white-space:pre-wrap;word-break:break-all}</style></head><body><h1>Axyl Crash Reports (${errorReports.length})</h1><p><a href="/api/error-report" style="color:#6af">Refresh</a></p>${rows}</body></html>`);
  });

  // Auth routes
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const { username, email, password } = req.body;
      
      if (!username || !password) {
        return res.status(400).json({ error: "username and password required" });
      }

      const existingUser = await db.select().from(users).where(eq(users.username, username.toLowerCase()));
      if (existingUser.length > 0) {
        return res.status(400).json({ error: "username already taken" });
      }

      if (email) {
        const existingEmail = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
        if (existingEmail.length > 0) {
          return res.status(400).json({ error: "email already registered" });
        }
      }

      const hashedPassword = await hashPassword(password);
      const [user] = await db.insert(users).values({
        username: username.toLowerCase(),
        email: email?.toLowerCase() || null,
        password: hashedPassword,
      }).returning();

      await db.insert(userCredits).values({
        visitorId: user.id,
        credits: "50",
        subscriptionTier: "free",
      });

      res.status(201).json({ 
        user: { id: user.id, username: user.username, email: user.email }
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ error: "registration failed" });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;
      
      if (!username || !password) {
        return res.status(400).json({ error: "username and password required" });
      }

      const [user] = await db.select().from(users).where(eq(users.username, username.toLowerCase()));
      
      if (!user) {
        return res.status(401).json({ error: "invalid credentials" });
      }

      if (!user.password) {
        return res.status(401).json({ error: "this account uses apple sign in" });
      }

      const passwordMatches = await comparePassword(password, user.password);
      
      if (!passwordMatches) {
        return res.status(401).json({ error: "invalid credentials" });
      }

      const sha256Hash = createHash("sha256").update(password).digest("hex");
      if (user.password === sha256Hash) {
        const newHash = await hashPassword(password);
        await db.update(users).set({ password: newHash }).where(eq(users.id, user.id));
      }

      res.json({ 
        user: { id: user.id, username: user.username, email: user.email, isAdmin: user.isAdmin || false }
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "login failed" });
    }
  });

  app.post("/api/auth/apple", async (req: Request, res: Response) => {
    try {
      const { identityToken, fullName, email } = req.body;

      if (!identityToken) {
        return res.status(400).json({ error: "identity token required" });
      }

      const parts = identityToken.split(".");
      if (parts.length !== 3) {
        return res.status(400).json({ error: "invalid token format" });
      }

      let payload: { sub?: string };
      try {
        const decoded = Buffer.from(parts[1], "base64").toString("utf-8");
        payload = JSON.parse(decoded);
      } catch {
        return res.status(400).json({ error: "failed to decode token" });
      }

      const appleUserId = payload.sub;
      if (!appleUserId) {
        return res.status(400).json({ error: "invalid apple token" });
      }

      const [existingAppleUser] = await db.select().from(users).where(eq(users.appleId, appleUserId));
      if (existingAppleUser) {
        return res.json({
          user: { id: existingAppleUser.id, username: existingAppleUser.username, email: existingAppleUser.email },
        });
      }

      if (email) {
        const [existingEmailUser] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
        if (existingEmailUser) {
          await db.update(users).set({ appleId: appleUserId }).where(eq(users.id, existingEmailUser.id));
          return res.json({
            user: { id: existingEmailUser.id, username: existingEmailUser.username, email: existingEmailUser.email },
          });
        }
      }

      let username = "";
      if (fullName?.givenName) {
        username = fullName.givenName.toLowerCase();
        if (fullName.familyName) {
          username += fullName.familyName.toLowerCase();
        }
      } else if (email) {
        username = email.split("@")[0].toLowerCase();
      } else {
        username = "apple_" + appleUserId.substring(0, 8);
      }

      username = username.replace(/[^a-z0-9_]/g, "");

      const existingUsername = await db.select().from(users).where(eq(users.username, username));
      if (existingUsername.length > 0) {
        username = username + "_" + Math.floor(Math.random() * 10000);
      }

      const [newUser] = await db.insert(users).values({
        username,
        email: email?.toLowerCase() || null,
        password: null,
        appleId: appleUserId,
      }).returning();

      await db.insert(userCredits).values({
        visitorId: newUser.id,
        credits: "50",
        subscriptionTier: "free",
      });

      res.status(201).json({
        user: { id: newUser.id, username: newUser.username, email: newUser.email },
      });
    } catch (error) {
      console.error("Apple auth error:", error);
      res.status(500).json({ error: "apple sign in failed" });
    }
  });

  app.post("/api/auth/wallet", async (req: Request, res: Response) => {
    try {
      const { walletAddress, signature, message } = req.body;

      if (!walletAddress) {
        return res.status(400).json({ error: "wallet address required" });
      }

      const normalizedAddress = walletAddress.toLowerCase();

      const [existingWalletUser] = await db.select().from(users).where(eq(users.walletAddress, normalizedAddress));
      if (existingWalletUser) {
        return res.json({
          user: { id: existingWalletUser.id, username: existingWalletUser.username, email: existingWalletUser.email },
        });
      }

      const shortAddr = normalizedAddress.slice(0, 6) + normalizedAddress.slice(-4);
      let username = "wallet_" + shortAddr;

      const existingUsername = await db.select().from(users).where(eq(users.username, username));
      if (existingUsername.length > 0) {
        username = username + "_" + Math.floor(Math.random() * 10000);
      }

      const [newUser] = await db.insert(users).values({
        username,
        email: null,
        password: null,
        walletAddress: normalizedAddress,
      }).returning();

      await db.insert(userCredits).values({
        visitorId: newUser.id,
        credits: "50",
        subscriptionTier: "free",
      });

      res.status(201).json({
        user: { id: newUser.id, username: newUser.username, email: newUser.email },
      });
    } catch (error) {
      console.error("Wallet auth error:", error);
      res.status(500).json({ error: "wallet sign in failed" });
    }
  });

  app.post("/api/auth/forgot-password", async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ error: "email required" });
      }

      const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
      if (!user) {
        return res.json({ message: "if email exists, reset link sent" });
      }

      const token = generateToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db.insert(passwordResetTokens).values({
        userId: user.id,
        token,
        expiresAt,
      });

      const { sendPasswordResetEmail } = await import("./resendClient");
      const emailResult = await sendPasswordResetEmail(email, token);
      
      if (!emailResult.success) {
        console.log(`Password reset token for ${email}: ${token}`);
      }

      res.json({ message: "if email exists, reset link sent" });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({ error: "request failed" });
    }
  });

  app.post("/api/auth/reset-password", async (req: Request, res: Response) => {
    try {
      const { token, password } = req.body;
      
      if (!token || !password) {
        return res.status(400).json({ error: "token and password required" });
      }

      const [resetToken] = await db.select().from(passwordResetTokens)
        .where(eq(passwordResetTokens.token, token));
      
      if (!resetToken) {
        return res.status(400).json({ error: "invalid or expired token" });
      }

      if (resetToken.usedAt || new Date() > resetToken.expiresAt) {
        return res.status(400).json({ error: "token expired" });
      }

      const hashedPassword = await hashPassword(password);
      await db.update(users)
        .set({ password: hashedPassword })
        .where(eq(users.id, resetToken.userId));

      await db.update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetTokens.id, resetToken.id));

      res.json({ message: "password updated" });
    } catch (error) {
      console.error("Reset password error:", error);
      res.status(500).json({ error: "reset failed" });
    }
  });

  app.get("/api/user/:userId/credits", async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      
      let [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId as any, userId));
      
      if (!userCredit) {
        [userCredit] = await db.insert(userCredits).values({
          visitorId: userId,
          credits: "50",
          subscriptionTier: "free",
        } as any).returning();
      }

      res.json({
        credits: userCredit.credits,
        subscriptionTier: userCredit.subscriptionTier,
        subscriptionExpiresAt: userCredit.subscriptionExpiresAt,
      });
    } catch (error) {
      console.error("Error fetching credits:", error);
      res.status(500).json({ error: "failed to fetch credits" });
    }
  });

  app.post("/api/admin/set-credits", async (req: Request, res: Response) => {
    try {
      const { adminUsername, adminPassword, targetUsername, credits, subscriptionTier } = req.body;

      if (!adminUsername || !adminPassword || !targetUsername) {
        return res.status(400).json({ error: "missing fields" });
      }

      const [admin] = await db.select().from(users).where(eq(users.username, adminUsername.toLowerCase()));
      if (!admin || !admin.password) {
        return res.status(401).json({ error: "unauthorized" });
      }

      const adminPassMatch = await comparePassword(adminPassword, admin.password);
      if (!adminPassMatch) {
        return res.status(401).json({ error: "unauthorized" });
      }

      if (!admin.isAdmin) {
        return res.status(403).json({ error: "not admin" });
      }

      const [targetUser] = await db.select().from(users).where(eq(users.username, targetUsername.toLowerCase()));
      if (!targetUser) {
        return res.status(404).json({ error: "target user not found" });
      }

      const updateData: Record<string, unknown> = { updatedAt: new Date() };
      if (credits !== undefined) updateData.credits = credits.toString();
      if (subscriptionTier) updateData.subscriptionTier = subscriptionTier;

      await db.update(userCredits)
        .set(updateData)
        .where(eq(userCredits.visitorId, targetUser.id));

      res.json({ success: true, targetUserId: targetUser.id });
    } catch (error) {
      console.error("Admin set-credits error:", error);
      res.status(500).json({ error: "failed" });
    }
  });

  // File upload endpoint - supports multiple files, any type, up to 100MB each
  app.post("/api/upload", upload.array("files", 10), async (req: Request, res: Response) => {
    try {
      const files = req.files as Express.Multer.File[];
      
      if (!files || files.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }

      const uploadedFiles = files.map((file) => ({
        url: `/uploads/${file.filename}`,
        name: file.originalname,
        type: file.mimetype,
        size: file.size,
      }));

      res.json({ files: uploadedFiles });
    } catch (error) {
      console.error("File upload error:", error);
      res.status(500).json({ error: "Failed to upload files" });
    }
  });

  app.get("/api/pricing", (_req: Request, res: Response) => {
    res.json({
      subscriptions: SUBSCRIPTION_TIERS.map(t => ({
        name: t.name,
        displayName: t.displayName,
        price: t.priceMonthly,
        appStorePrice: t.appStorePriceMonthly,
        credits: t.creditsMonthly,
        features: t.features,
        hasVideoAccess: t.hasVideoAccess,
      })),
      creditPacks: CREDIT_PACKS,
      models: {
        chat: CHAT_MODELS,
        image: IMAGE_MODELS,
        video: VIDEO_MODELS,
      },
    });
  });

  app.get("/api/conversations", async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId as string;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const allConversations = await db.select().from(conversations)
        .where(eq(conversations.userId, userId))
        .orderBy(desc(conversations.updatedAt));
      res.json(allConversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  app.get("/api/conversations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const userId = req.query.userId as string;
      const conditions = userId 
        ? sql`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}`
        : eq(conversations.id, id);
      const [conversation] = await db.select().from(conversations).where(conditions);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const allMessages = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt);
      res.json({ ...conversation, messages: allMessages });
    } catch (error) {
      console.error("Error fetching conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });

  app.post("/api/conversations", async (req: Request, res: Response) => {
    try {
      const { title, model, userId } = req.body;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const [conversation] = await db.insert(conversations).values({ 
        userId,
        title: title || "New Chat",
        model: model || "meta-llama/llama-3.3-70b-instruct"
      }).returning();
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });

  app.patch("/api/conversations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const { title, isPinned, model, userId } = req.body;
      const updateData: Record<string, unknown> = { updatedAt: new Date() };
      if (title !== undefined) updateData.title = title;
      if (isPinned !== undefined) updateData.isPinned = isPinned;
      if (model !== undefined) updateData.model = model;
      
      const conditions = userId 
        ? sql`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}`
        : eq(conversations.id, id);
      const [updated] = await db.update(conversations).set(updateData).where(conditions).returning();
      res.json(updated);
    } catch (error) {
      console.error("Error updating conversation:", error);
      res.status(500).json({ error: "Failed to update conversation" });
    }
  });

  app.delete("/api/conversations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const userId = req.query.userId as string;
      const conditions = userId 
        ? sql`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}`
        : eq(conversations.id, id);
      await db.delete(messages).where(eq(messages.conversationId, id));
      await db.delete(conversations).where(conditions);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });

  app.post("/api/conversations/:id/summarize", async (req: Request, res: Response) => {
    try {
      const conversationId = parseInt(req.params.id as string);
      const { model = "meta-llama/llama-3.3-70b-instruct", keepRecentCount = 6 } = req.body;

      const allMessages = await db.select().from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(messages.createdAt);

      if (allMessages.length <= keepRecentCount + 2) {
        return res.json({ 
          success: true, 
          message: "Conversation too short to summarize",
          messageCount: allMessages.length
        });
      }

      const messagesToSummarize = allMessages.slice(0, -keepRecentCount);
      const recentMessages = allMessages.slice(-keepRecentCount);

      const summaryContent = messagesToSummarize
        .map(m => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
        .join("\n\n");

      const summaryResponse = await openrouter.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: "You are a conversation summarizer. Create a concise but comprehensive summary of the following conversation. Include key topics, decisions, and important details. Format as a brief narrative."
          },
          {
            role: "user",
            content: `Summarize this conversation:\n\n${summaryContent}`
          }
        ],
        max_tokens: 1024,
      });

      const summary = summaryResponse.choices[0]?.message?.content || "Unable to generate summary.";

      const messageIdsToDelete = messagesToSummarize.map(m => m.id);
      await db.delete(messages).where(inArray(messages.id, messageIdsToDelete));

      await db.insert(messages).values({
        conversationId,
        role: "assistant",
        content: `**Conversation Summary:**\n\n${summary}\n\n---\n*${messagesToSummarize.length} earlier messages were summarized to save context space.*`
      });

      const updatedMessages = await db.select().from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(messages.createdAt);

      res.json({ 
        success: true, 
        summarizedCount: messagesToSummarize.length,
        remainingCount: updatedMessages.length,
        messages: updatedMessages
      });
    } catch (error) {
      console.error("Error summarizing conversation:", error);
      res.status(500).json({ error: "Failed to summarize conversation" });
    }
  });

  app.post("/api/conversations/:id/messages", async (req: Request, res: Response) => {
    try {
      const conversationId = parseInt(req.params.id as string);
      const { content, model = "meta-llama/llama-3.3-70b-instruct", imageModel, videoModel, webSearchEnabled, userId, attachments, skipAI, role, customSystemPrompt } = req.body;

      // Direct message insertion (used for adding assistant messages without AI)
      if (skipAI) {
        const [newMessage] = await db.insert(messages).values({
          conversationId,
          role: role || "assistant",
          content,
        }).returning();

        await db.update(conversations)
          .set({ updatedAt: new Date() })
          .where(eq(conversations.id, conversationId));

        return res.json({
          userMessage: null,
          assistantMessage: newMessage,
        });
      }

      // Require userId for non-skipAI requests
      if (!userId) {
        return res.status(400).json({ error: "userId is required" });
      }

      // Pre-check credits before making API calls
      if (userId) {
        const isImageGeneration = !!imageModel;
        
        if (isImageGeneration) {
          // For images, deduct flat rate upfront
          const creditResult = await deductCredits(userId, imageModel, "image");
          if (!creditResult.success) {
            return res.status(402).json({ error: creditResult.error || "insufficient credits" });
          }
        } else {
          // For chat, just check they have some credits (we'll bill after based on usage)
          const creditCheck = await checkCredits(userId, 0.01);
          if (!creditCheck.success) {
            return res.status(402).json({ error: creditCheck.error || "insufficient credits" });
          }
        }
      }
      
      // Track token usage for post-billing
      let tokenUsage = { promptTokens: 0, completionTokens: 0 };

      await db.insert(messages).values({ conversationId, role: "user", content, attachments });
      await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversationId));

      const allMessages = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
      let chatMessages = allMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content as any,
      }));

      if (attachments) {
        try {
          const parsedAttachments = JSON.parse(attachments);
          const imageAttachments = parsedAttachments.filter((a: any) => a.type === 'image');
          if (imageAttachments.length > 0) {
            const lastMsg = chatMessages[chatMessages.length - 1];
            const visionContent: any[] = [{ type: 'text', text: lastMsg.content }];
            for (const img of imageAttachments) {
              const imageUrl = img.url.startsWith('/') ? `${req.protocol}://${req.get('host')}${img.url}` : img.url;
              visionContent.push({
                type: 'image_url',
                image_url: { url: imageUrl }
              });
            }
            chatMessages[chatMessages.length - 1] = {
              role: lastMsg.role,
              content: visionContent as any,
            };
          }
        } catch (e) {
        }
      }

      let fullResponse = "";
      let imageUrl = "";
      let actionType: "text" | "image" | "image_offer" | "web_search" | "video" | "video_pending" = "text";
      let sources: Array<{ title: string; url: string }> = [];
      const progressSteps: string[] = [];
      let activeModel = model;
      const requestedModel = model;

      // Define tools the AI can use
      const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
        {
          type: "function",
          function: {
            name: "generate_image",
            description: "Generate an image based on a text description. Use this when the user asks you to create, draw, design, or generate any visual content like images, artwork, logos, illustrations, photos, etc.",
            parameters: {
              type: "object",
              properties: {
                prompt: {
                  type: "string",
                  description: "A detailed description of the image to generate. Be specific about style, colors, composition, and subject matter."
                },
                aspect_ratio: {
                  type: "string",
                  enum: ["1:1", "16:9", "9:16", "4:3"],
                  description: "The aspect ratio for the image. Use 1:1 for square, 16:9 for wide/landscape, 9:16 for tall/portrait, 4:3 for standard."
                }
              },
              required: ["prompt"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "web_search",
            description: "Search the web for current information. Use this for questions about recent events, news, current prices, weather, stock prices, sports scores, or any time-sensitive information that requires up-to-date data.",
            parameters: {
              type: "object",
              properties: {
                query: {
                  type: "string",
                  description: "The search query to find relevant information"
                }
              },
              required: ["query"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "generate_video",
            description: "Generate a short video based on a text description. Use this when the user explicitly asks to create, make, or generate a video, animation, or clip.",
            parameters: {
              type: "object",
              properties: {
                prompt: {
                  type: "string",
                  description: "A detailed description of the video to generate"
                },
                duration: {
                  type: "number",
                  enum: [5, 8],
                  description: "Duration in seconds. Default 8."
                },
                aspect_ratio: {
                  type: "string",
                  enum: ["16:9", "9:16"],
                  description: "Aspect ratio. 16:9 for landscape, 9:16 for portrait. Default 16:9."
                }
              },
              required: ["prompt"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "get_price_chart",
            description: "Get current and historical price data for stocks, cryptocurrencies, or commodities. Use this when the user asks about prices, price charts, market data, or financial information for any asset like stocks (AAPL, TSLA), crypto (BTC, ETH), or commodities (gold, oil).",
            parameters: {
              type: "object",
              properties: {
                symbol: {
                  type: "string",
                  description: "The ticker symbol (e.g., AAPL, BTC, ETH, GOLD, TSLA). For crypto, use just the coin symbol like BTC, ETH."
                },
                asset_type: {
                  type: "string",
                  enum: ["stock", "crypto"],
                  description: "Type of asset. 'stock' for stocks and commodities, 'crypto' for cryptocurrencies."
                },
                period: {
                  type: "string",
                  enum: ["1d", "5d", "1mo", "3mo", "6mo", "1y"],
                  description: "Time period for historical data. Default is '1mo'."
                }
              },
              required: ["symbol", "asset_type"]
            }
          }
        }
      ];

      try {
        // Get relevance-scored memories for context
        const allMemories = userId 
          ? await getRelevantMemories(userId, content, db, 25)
          : [];
        const memoryContext = allMemories.length > 0 
          ? `\n\nThings I remember about you:\n${allMemories.map(m => `- ${m.content}`).join('\n')}`
          : "";

        const topic = content.split(/\s+/).slice(0, 5).join(" ");
        progressSteps.push(`understanding "${topic.slice(0, 30)}"`);

        const defaultPrompt = `You are Axyl, a helpful and optimistic AI assistant. You're direct, efficient, and positive.

Guidelines:
- Be concise. No fluff, no filler, no unnecessary words.
- Answer the question, complete the task, move on.
- Stay helpful and encouraging without being over the top.
- When you don't know something, say so briefly.
- Rarely use emojis - only when truly fitting. Default to clean text.
- Use evidence-based, first principles thinking. Start from fundamentals, question assumptions.
- Value self-reliance, personal responsibility, and practical solutions.
- Avoid political topics, but when pressed, favor balanced, common-sense perspectives.`;

        const basePrompt = customSystemPrompt || defaultPrompt;

        const systemPrompt = `${basePrompt}

Memory:
- You have persistent, evolving memory that learns continuously from every conversation.
- You automatically notice and remember important details - no need for the user to say "remember this".
- Your memories grow stronger the more they're reinforced across conversations.
- Use your memories naturally - weave them into conversation when relevant, don't list them.
- If asked about your memory, explain you learn organically from conversations and your understanding of the user deepens over time.

Tools:
- generate_image: Use when asked to create, draw, design, or visualize something
- web_search: Use for current events, news, prices, weather, or anything time-sensitive
- generate_video: Use when asked to create or generate a video or animation
- get_price_chart: Use for stock prices, crypto prices, market data, or financial charts

Only use tools when genuinely needed. Most conversations don't require them.
${memoryContext}`;

        const FALLBACK_MODEL = "google/gemini-2.5-flash";

        // First call: let AI decide if it needs tools
        let initialCompletion;
        const isReasoningModel = /\b(o1|o3-mini|o3-deep|o4-mini-deep|think)\b/.test(activeModel);
        
        const makeRequest = async (m: string, useTools: boolean) => {
          const params: any = {
            model: m,
            messages: [
              { role: "system", content: systemPrompt },
              ...chatMessages,
            ],
            max_tokens: 4096,
            route: "fallback",
          };
          if (useTools) {
            params.tools = tools;
            params.tool_choice = "auto";
          }
          return openrouter.chat.completions.create(params);
        };
        
        try {
          initialCompletion = await makeRequest(activeModel, !isReasoningModel);
        } catch (modelError: any) {
          const modelErrMsg = modelError?.message || String(modelError);
          
          const isToolsIssue = modelErrMsg.includes("tool") || modelErrMsg.includes("tool_choice") || modelErrMsg.includes("not supported");
          if (isToolsIssue) {
            try {
              console.log(`Model "${activeModel}" doesn't support tools, retrying without`);
              initialCompletion = await makeRequest(activeModel, false);
            } catch (retryErr: any) {
              const retryMsg = retryErr?.message || String(retryErr);
              console.log(`Model "${activeModel}" still failed without tools: ${retryMsg.slice(0, 80)}`);
              if (activeModel !== FALLBACK_MODEL) {
                activeModel = FALLBACK_MODEL;
                initialCompletion = await makeRequest(activeModel, true);
              } else { throw retryErr; }
            }
          } else {
            const isModelIssue = 
              modelErrMsg.includes("not a valid model") || 
              modelErrMsg.includes("does not exist") || 
              modelErrMsg.includes("No endpoints found") ||
              modelErrMsg.includes("Provider returned error") ||
              modelErrMsg.includes("data policy") ||
              modelErrMsg.includes("not available") ||
              modelErrMsg.includes("unsupported") ||
              modelError?.status === 400 ||
              modelError?.status === 404 ||
              modelError?.status === 503;
            
            if (isModelIssue && activeModel !== FALLBACK_MODEL) {
              console.log(`Model "${activeModel}" failed (${modelErrMsg.slice(0, 80)}), falling back to ${FALLBACK_MODEL}`);
              activeModel = FALLBACK_MODEL;
              initialCompletion = await makeRequest(activeModel, true);
            } else {
              throw modelError;
            }
          }
        }

        let message = initialCompletion.choices[0]?.message;
        
        // Extract reasoning content for thinking/reasoning models
        const rawChoice = (initialCompletion as any).choices?.[0];
        const rawMsg = message as any;
        const reasoningContent = rawMsg?.reasoning || rawMsg?.reasoning_content || rawChoice?.reasoning || rawChoice?.reasoning_content;
        if (!message?.content && reasoningContent && !message?.tool_calls?.length) {
          (message as any).content = reasoningContent;
          console.log(`Model "${activeModel}" returned reasoning-only response, using reasoning as content`);
        }
        
        // For reasoning models that return empty via SDK, try raw fetch
        if (!message?.content && !message?.tool_calls?.length && isReasoningModel && activeModel !== FALLBACK_MODEL) {
          console.log(`Reasoning model "${activeModel}" returned empty via SDK, trying raw fetch`);
          try {
            const rawResp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: activeModel,
                messages: [
                  { role: "system", content: systemPrompt },
                  ...chatMessages,
                ],
                max_tokens: 4096,
                route: "fallback",
              }),
            });
            const rawJson = await rawResp.json() as any;
            const rawContent = rawJson?.choices?.[0]?.message?.content 
              || rawJson?.choices?.[0]?.message?.reasoning 
              || rawJson?.choices?.[0]?.message?.reasoning_content;
            if (rawContent) {
              (message as any).content = rawContent;
              console.log(`Got reasoning response via raw fetch for "${activeModel}"`);
              if (rawJson?.usage) {
                tokenUsage.promptTokens += rawJson.usage.prompt_tokens || 0;
                tokenUsage.completionTokens += rawJson.usage.completion_tokens || 0;
              }
            }
          } catch (rawErr) {
            console.log(`Raw fetch also failed for "${activeModel}":`, rawErr);
          }
        }
        
        if (!message?.content && !message?.tool_calls?.length && activeModel !== FALLBACK_MODEL) {
          console.log(`Model "${activeModel}" returned empty response, falling back to ${FALLBACK_MODEL}`);
          activeModel = FALLBACK_MODEL;
          const retryCompletion = await makeRequest(activeModel, true);
          message = retryCompletion.choices[0]?.message;
          if (retryCompletion.usage) {
            tokenUsage.promptTokens += retryCompletion.usage.prompt_tokens || 0;
            tokenUsage.completionTokens += retryCompletion.usage.completion_tokens || 0;
          }
        }
        
        // Capture initial token usage
        if (initialCompletion.usage) {
          tokenUsage.promptTokens += initialCompletion.usage.prompt_tokens || 0;
          tokenUsage.completionTokens += initialCompletion.usage.completion_tokens || 0;
        }

        // Check if AI wants to use a tool
        if (message?.tool_calls && message.tool_calls.length > 0) {
          const toolCall = message.tool_calls[0] as { function: { name: string; arguments: string } };
          const toolName = toolCall.function?.name;
          const toolArgs = JSON.parse(toolCall.function?.arguments || "{}");

          if (toolName === "generate_image") {
            actionType = "image";
            progressSteps.push("generating image");
            
            const selectedImageModel = imageModel || "google/gemini-2.5-flash-image";
            
            if (selectedImageModel.startsWith("x-ai/") && process.env.XAI_API_KEY) {
              const xaiResponse = await fetch("https://api.x.ai/v1/images/generations", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${process.env.XAI_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: "grok-2-image-1212",
                  prompt: toolArgs.prompt,
                  n: 1,
                  size: "1024x1024",
                  response_format: "b64_json",
                }),
              });

              if (xaiResponse.ok) {
                const xaiData = await xaiResponse.json() as { data?: Array<{ b64_json?: string }> };
                const b64Data = xaiData.data?.[0]?.b64_json;
                if (b64Data) {
                  imageUrl = saveBase64Image("data:image/png;base64," + b64Data);
                  fullResponse = "Here's the image I created for you.";
                } else {
                  fullResponse = "I couldn't generate the image. Please try again.";
                }
              } else {
                fullResponse = "I couldn't generate the image. Please try again.";
              }
            } else {
              const userApiKey = process.env.OPENROUTER_API_KEY;
              if (!userApiKey) {
                fullResponse = "Image generation requires an OpenRouter API key. Please add one in Settings.";
              } else {
                const imageResponse = await fetch("https://openrouter.ai/api/v1/responses", {
                  method: "POST",
                  headers: {
                    "Authorization": `Bearer ${userApiKey}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    model: selectedImageModel,
                    input: toolArgs.prompt,
                    modalities: ["text", "image"],
                  }),
                });

                if (imageResponse.ok) {
                  const data = await imageResponse.json() as {
                    output?: Array<{ 
                      type?: string;
                      result?: string;
                      content?: Array<{ type: string; text?: string }>;
                    }>;
                  };
                  if (data.output) {
                    for (const item of data.output) {
                      if (item.type === "image_generation_call" && item.result) {
                        imageUrl = item.result.startsWith("data:") ? saveBase64Image(item.result) : item.result;
                      }
                      if (item.content) {
                        for (const part of item.content) {
                          if (part.type === "output_text" && part.text) {
                            fullResponse = part.text;
                          }
                        }
                      }
                    }
                  }
                  if (!fullResponse) fullResponse = "Here's the image I created for you.";
                } else {
                  fullResponse = "I couldn't generate the image. Please try again.";
                }
              }
            }
          } else if (toolName === "web_search") {
            actionType = "web_search";
            const searchQuery = toolArgs.query || content;
            progressSteps.push(`searching "${searchQuery.slice(0, 30)}"`);
            
            const searchData = await searchAndScrape(searchQuery, 5, 3);
            
            if (searchData.results.length > 0) {
              progressSteps.push(`found ${searchData.results.length} sources`);
              
              for (const result of searchData.results.slice(0, 3)) {
                const siteName = new URL(result.url).hostname.replace('www.', '');
                progressSteps.push(`reading ${siteName}`);
              }
              
              progressSteps.push("synthesizing answer");
              
              const context = buildSearchContext(searchData);
              sources = searchData.results.map(r => ({ title: r.title, url: r.url }));

              const searchSystemPrompt = `You are a helpful AI assistant. Use the web search results below to answer the user's question accurately.

When citing information, naturally include the source name in your text. For example: "According to Reuters, ..." or "The Guardian reports that...". Keep citations natural and inline with the text flow.

Web research:
${context}`;

              const searchCompletion = await openrouter.chat.completions.create({
                model: activeModel,
                messages: [
                  { role: "system", content: searchSystemPrompt },
                  ...chatMessages,
                ],
                max_tokens: 4096,
              });

              fullResponse = searchCompletion.choices[0]?.message?.content || "";
              
              if (searchCompletion.usage) {
                tokenUsage.promptTokens += searchCompletion.usage.prompt_tokens || 0;
                tokenUsage.completionTokens += searchCompletion.usage.completion_tokens || 0;
              }

              if (sources.length > 0) {
                const sourceCards = sources.map((s, i) => {
                  const scraped = searchData.scrapedContent?.find(sc => sc.url === s.url);
                  const hostname = new URL(s.url).hostname.replace('www.', '');
                  return {
                    title: s.title,
                    url: s.url,
                    source: hostname,
                    image: searchData.results[i]?.image || scraped?.ogImage || '',
                    time: scraped?.publishedTime || searchData.results[i]?.publishedTime || '',
                  };
                }).filter(s => s.title);
                
                if (sourceCards.length > 0) {
                  const sourceDataB64 = Buffer.from(JSON.stringify(sourceCards)).toString('base64');
                  fullResponse = `[Sources](sources:${sourceDataB64})\n\n${fullResponse}`;
                }
              }
            } else {
              fullResponse = "I tried to search but couldn't find relevant results. Let me answer based on what I know.";
            }
          } else if (toolName === "generate_video") {
            progressSteps.push("generating video");
            const [userCreditRecord] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId || ""));
            if (!userCreditRecord) {
              fullResponse = "You need to be logged in to generate videos.";
            } else {
              const [userRec] = await db.select().from(users).where(eq(users.username, userId || ""));
              const userIsAdmin = userRec?.isAdmin || false;
              const tier = SUBSCRIPTION_TIERS.find(t => t.name === userCreditRecord.subscriptionTier);
              if (!tier?.hasVideoAccess && !userIsAdmin) {
                fullResponse = "Video generation requires a Creator subscription ($49.99/mo) or higher. Upgrade in Settings to unlock this feature.";
              } else if (videoModel === "x-ai/grok-imagine-video" && process.env.XAI_API_KEY) {
                try {
                  const xaiVideoResponse = await fetch("https://api.x.ai/v1/videos/generations", {
                    method: "POST",
                    headers: {
                      "Authorization": `Bearer ${process.env.XAI_API_KEY}`,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      model: "grok-imagine-video",
                      prompt: toolArgs.prompt,
                    }),
                  });

                  const xaiVideoData = await xaiVideoResponse.json() as { request_id?: string; status?: string };
                  if (!xaiVideoResponse.ok || !xaiVideoData.request_id) {
                    console.error("Grok video API error:", xaiVideoResponse.status, JSON.stringify(xaiVideoData));
                    fullResponse = "Sorry, video generation failed. Please try again later.";
                  } else {
                    const requestId = xaiVideoData.request_id;
                    actionType = "video_pending";
                    fullResponse = `Generating your video now. This usually takes 1-2 minutes...`;

                    const videoModel = VIDEO_MODELS.find(m => m.modelId === "x-ai/grok-imagine-video");
                    if (videoModel && userId) {
                      const currentCredits = parseFloat(userCreditRecord.credits);
                      const newCredits = currentCredits - videoModel.creditsPerUse;
                      await db.update(userCredits)
                        .set({ credits: newCredits.toString(), updatedAt: new Date() })
                        .where(eq(userCredits.visitorId, userId));
                      await db.insert(creditTransactions).values({
                        visitorId: userId,
                        amount: (-videoModel.creditsPerUse).toString(),
                        action: "video",
                        model: "x-ai/grok-imagine-video",
                        description: `Generated video: ${toolArgs.prompt.slice(0, 50)}...`,
                      });
                    }

                    const [assistantMsg] = await db.insert(messages).values({
                      conversationId,
                      role: "assistant",
                      content: fullResponse,
                    }).returning();

                    await db.update(conversations)
                      .set({ updatedAt: new Date() })
                      .where(eq(conversations.id, conversationId));

                    res.json({
                      userMessage: { conversationId, role: "user", content },
                      assistantMessage: assistantMsg,
                      actionType: "video_pending",
                      videoMessageId: assistantMsg.id,
                    });

                    (async () => {
                      try {
                        for (let attempt = 0; attempt < 60; attempt++) {
                          await new Promise(resolve => setTimeout(resolve, 5000));
                          const statusResponse = await fetch(`https://api.x.ai/v1/videos/${requestId}`, {
                            headers: { "Authorization": `Bearer ${process.env.XAI_API_KEY}` },
                          });
                          const statusData = await statusResponse.json() as { status?: string; video?: { url?: string }; error?: string };
                          if (statusData.video?.url) {
                            await db.update(messages)
                              .set({ content: `Here's your video!\n\n[Video](${statusData.video.url})` })
                              .where(eq(messages.id, assistantMsg.id));
                            return;
                          }
                          if (statusData.status === "failed" || statusData.error) {
                            await db.update(messages)
                              .set({ content: "Video generation failed. Please try again." })
                              .where(eq(messages.id, assistantMsg.id));
                            return;
                          }
                        }
                        await db.update(messages)
                          .set({ content: "Video generation timed out. Please try again." })
                          .where(eq(messages.id, assistantMsg.id));
                      } catch (pollErr) {
                        console.error("Grok video polling error:", pollErr);
                        await db.update(messages)
                          .set({ content: "Video generation encountered an error. Please try again." })
                          .where(eq(messages.id, assistantMsg.id));
                      }
                    })();
                    return;
                  }
                } catch (videoError) {
                  console.error("Grok video generation error:", videoError);
                  fullResponse = "Sorry, there was an error generating the video. Please try again.";
                }
              } else if (videoModel === "google/veo-3.1" && process.env.GOOGLE_API_KEY) {
                try {
                  const veoBaseUrl = "https://generativelanguage.googleapis.com/v1beta";
                  const duration = Math.min(8, Math.max(4, Math.round(toolArgs.duration || 8)));
                  const veoResponse = await fetch(
                    `${veoBaseUrl}/models/veo-3.1-generate-preview:predictLongRunning`,
                    {
                      method: "POST",
                      headers: { 
                        "Content-Type": "application/json",
                        "x-goog-api-key": process.env.GOOGLE_API_KEY!,
                      },
                      body: JSON.stringify({
                        instances: [{ prompt: toolArgs.prompt }],
                        parameters: {
                          aspectRatio: toolArgs.aspect_ratio || "16:9",
                          durationSeconds: duration,
                        },
                      }),
                    }
                  );

                  const veoData = await veoResponse.json();
                  if (!veoResponse.ok) {
                    console.error("Veo tool call API error:", veoResponse.status, JSON.stringify(veoData));
                    fullResponse = "Sorry, video generation failed. Please try again later.";
                  } else {
                    const operationName = veoData.name;
                    actionType = "video_pending";
                    fullResponse = `Generating your video now. This usually takes 1-2 minutes...`;

                    const videoModel = VIDEO_MODELS.find(m => m.modelId === "google/veo-3.1");
                    if (videoModel && userId) {
                      const currentCredits = parseFloat(userCreditRecord.credits);
                      const newCredits = currentCredits - videoModel.creditsPerUse;
                      await db.update(userCredits)
                        .set({ credits: newCredits.toString(), updatedAt: new Date() })
                        .where(eq(userCredits.visitorId, userId));
                      await db.insert(creditTransactions).values({
                        visitorId: userId,
                        amount: (-videoModel.creditsPerUse).toString(),
                        action: "video",
                        model: "google/veo-3.1",
                        description: `Generated video: ${toolArgs.prompt.slice(0, 50)}...`,
                      });
                    }

                    const [assistantMsg] = await db.insert(messages).values({
                      conversationId,
                      role: "assistant",
                      content: fullResponse,
                    }).returning();

                    await db.update(conversations)
                      .set({ updatedAt: new Date() })
                      .where(eq(conversations.id, conversationId));

                    res.json({
                      userMessage: { conversationId, role: "user", content },
                      assistantMessage: assistantMsg,
                      actionType: "video_pending",
                      operationName,
                      videoMessageId: assistantMsg.id,
                    });

                    (async () => {
                      try {
                        for (let attempt = 0; attempt < 60; attempt++) {
                          await new Promise(resolve => setTimeout(resolve, 5000));
                          const statusResponse = await fetch(`${veoBaseUrl}/${operationName}`, {
                            headers: { "x-goog-api-key": process.env.GOOGLE_API_KEY! },
                          });
                          const statusData = await statusResponse.json();
                          if (statusData.done) {
                            const videoData = statusData.response?.generatedVideos?.[0];
                            const videoUrl = videoData?.video?.uri;
                            if (videoUrl) {
                              await db.update(messages)
                                .set({ content: `Here's your video!\n\n[Video](${videoUrl})` })
                                .where(eq(messages.id, assistantMsg.id));
                            } else {
                              await db.update(messages)
                                .set({ content: "Video generation completed but no video was returned. Please try again." })
                                .where(eq(messages.id, assistantMsg.id));
                            }
                            return;
                          }
                          if (statusData.error) {
                            console.error("Veo polling error:", JSON.stringify(statusData.error));
                            await db.update(messages)
                              .set({ content: "Video generation failed. Please try again." })
                              .where(eq(messages.id, assistantMsg.id));
                            return;
                          }
                        }
                        await db.update(messages)
                          .set({ content: "Video generation timed out. Please try again." })
                          .where(eq(messages.id, assistantMsg.id));
                      } catch (pollErr) {
                        console.error("Video polling error:", pollErr);
                        await db.update(messages)
                          .set({ content: "Video generation encountered an error. Please try again." })
                          .where(eq(messages.id, assistantMsg.id));
                      }
                    })();
                    return;
                  }
                } catch (videoError) {
                  console.error("Video generation error:", videoError);
                  fullResponse = "Sorry, there was an error generating the video. Please try again.";
                }
              } else {
                fullResponse = "Video generation is temporarily unavailable. Please try again later.";
              }
            }
          } else if (toolName === "get_price_chart") {
            progressSteps.push("fetching price data");
            const symbol = toolArgs.symbol || "BTC";
            const assetType = toolArgs.asset_type || "crypto";
            const period = toolArgs.period || "1mo";

            try {
              let dataPoints: { timestamp: number; price: number }[] = [];

              if (assetType === "crypto") {
                const coinId = getCoinGeckoId(symbol);
                const days = periodToDays(period);
                const cgResponse = await fetch(`https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`);
                const cgData = await cgResponse.json() as { prices?: number[][] };
                if (cgData.prices && cgData.prices.length > 0) {
                  const step = Math.max(1, Math.floor(cgData.prices.length / 100));
                  dataPoints = cgData.prices
                    .filter((_: any, i: number) => i % step === 0 || i === cgData.prices!.length - 1)
                    .map((p: number[]) => ({ timestamp: p[0], price: p[1] }));
                }
              } else {
                const range = period || '1mo';
                const interval = range === '1d' ? '5m' : range === '5d' ? '15m' : '1d';
                const yfResponse = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol.toUpperCase())}?range=${range}&interval=${interval}`, {
                  headers: { 'User-Agent': 'Mozilla/5.0' }
                });
                const yfData = await yfResponse.json() as any;
                const result = yfData?.chart?.result?.[0];
                if (result) {
                  const timestamps = result.timestamp || [];
                  const closes = result.indicators?.quote?.[0]?.close || [];
                  for (let i = 0; i < timestamps.length; i++) {
                    if (closes[i] != null) {
                      dataPoints.push({ timestamp: timestamps[i] * 1000, price: closes[i] });
                    }
                  }
                  const step = Math.max(1, Math.floor(dataPoints.length / 100));
                  dataPoints = dataPoints.filter((_, i) => i % step === 0 || i === dataPoints.length - 1);
                }
              }

              if (dataPoints.length > 1) {
                const priceValues = dataPoints.map(p => p.price);
                const minPrice = Math.min(...priceValues);
                const maxPrice = Math.max(...priceValues);
                const currentPrice = priceValues[priceValues.length - 1];
                const startPrice = priceValues[0];
                const priceChange = currentPrice - startPrice;
                const percentChange = ((priceChange / startPrice) * 100).toFixed(2);
                const isUp = priceChange >= 0;

                const chartDataObj = {
                  symbol: symbol.toUpperCase(),
                  currentPrice,
                  priceChange: parseFloat(priceChange.toFixed(2)),
                  percentChange,
                  isUp,
                  period,
                  dataPoints: dataPoints.map(p => ({ t: p.timestamp, p: p.price })),
                  high: maxPrice,
                  low: minPrice,
                };

                const chartDataB64 = Buffer.from(JSON.stringify(chartDataObj)).toString('base64');

                const fmtPrice = (p: number) => {
                  if (p >= 1000) return `$${p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                  if (p >= 1) return `$${p.toFixed(2)}`;
                  return `$${p.toFixed(6)}`;
                };

                fullResponse = `Here's the price chart for **${symbol.toUpperCase()}**:\n\n[PriceChart](chart:${chartDataB64})\n\nCurrent price: **${fmtPrice(currentPrice)}**\n${isUp ? 'Up' : 'Down'} **${isUp ? '+' : ''}${priceChange.toFixed(2)} (${isUp ? '+' : ''}${percentChange}%)**\nPeriod high: ${fmtPrice(maxPrice)} | Low: ${fmtPrice(minPrice)}`;
              } else {
                fullResponse = `Sorry, I couldn't find price data for **${symbol.toUpperCase()}**. Please check the symbol and try again.`;
              }
            } catch (priceError) {
              console.error("Price chart error:", priceError);
              fullResponse = `Sorry, I couldn't fetch price data for **${symbol.toUpperCase()}** right now. Please try again later.`;
            }
          }
        } else {
          // No tool call - AI responded directly with text
          fullResponse = message?.content || "";
          progressSteps.push("forming response");
        }
      } catch (aiError: any) {
        console.error("AI API error:", aiError);
        const errMsg = aiError?.message || String(aiError);
        const statusCode = aiError?.status || aiError?.statusCode;
        
        if (statusCode === 402 || errMsg.includes("insufficient") || errMsg.includes("credit")) {
          return res.status(402).json({ error: "insufficient credits" });
        }
        
        if (statusCode === 429 || errMsg.includes("rate limit") || errMsg.includes("too many requests")) {
          fullResponse = "That model is getting a lot of traffic right now. Try again in a moment, or switch to a different model.";
        } else if (statusCode === 401 || errMsg.includes("unauthorized") || errMsg.includes("invalid api key")) {
          fullResponse = "There's an authentication issue with the AI service. Please contact support.";
        } else if (errMsg.includes("context_length") || errMsg.includes("maximum context") || errMsg.includes("too long")) {
          fullResponse = "This conversation is too long for the selected model. Try starting a new chat, or switch to a model with a larger context window.";
        } else if (errMsg.includes("not found") || errMsg.includes("does not exist") || errMsg.includes("invalid model")) {
          fullResponse = `The model "${model}" isn't available right now. Try picking a different model.`;
        } else if (errMsg.includes("timeout") || errMsg.includes("ETIMEDOUT") || errMsg.includes("ECONNRESET")) {
          fullResponse = "The AI service took too long to respond. Please try again.";
        } else if (errMsg.includes("content_policy") || errMsg.includes("content_filter") || errMsg.includes("moderation")) {
          fullResponse = "The AI couldn't process that request due to content guidelines. Try rephrasing your message.";
        } else {
          fullResponse = "Something went wrong with that model. Try sending your message again, or switch to a different model.";
        }
      }
      
      // Bill for actual token usage (chat/search - images are flat rate billed upfront)
      if (userId && tokenUsage.promptTokens + tokenUsage.completionTokens > 0 && actionType !== "image" && actionType !== "video_pending") {
        const billingResult = await deductCreditsFromUsage(
          userId, 
          activeModel, 
          tokenUsage.promptTokens, 
          tokenUsage.completionTokens
        );
        if (billingResult.creditsUsed) {
          console.log(`Billed ${billingResult.creditsUsed} credits for ${tokenUsage.promptTokens + tokenUsage.completionTokens} tokens`);
        }
      }

      // Agentic memory: extract and evolve memories from the conversation (non-blocking)
      if (userId) {
        const recentMessages = chatMessages.slice(-6).map(m => ({ role: m.role, content: m.content }));
        extractMemories(recentMessages, userId, openrouter).then(async (extracted) => {
          if (extracted.length > 0) {
            await evolveMemories(extracted, userId, db);
          }
        }).catch(err => console.error("Memory evolution error:", err));
      }

      const responseContent = imageUrl 
        ? `${fullResponse}\n\n![Generated Image](${imageUrl})`
        : fullResponse;

      const [assistantMessage] = await db.insert(messages).values({ 
        conversationId, 
        role: "assistant", 
        content: responseContent 
      }).returning();

      const allMsgs = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
      if (allMsgs.length === 2) {
        try {
          const titleCompletion = await openrouter.chat.completions.create({
            model: "meta-llama/llama-3.3-70b-instruct",
            messages: [
              { role: "system", content: "Generate a short, catchy title (max 5 words) for this conversation. Just return the title, nothing else." },
              { role: "user", content: content },
            ],
            max_tokens: 20,
          });
          const newTitle = titleCompletion.choices[0]?.message?.content?.trim() || content.slice(0, 30);
          await db.update(conversations).set({ title: newTitle }).where(eq(conversations.id, conversationId));
        } catch (e) {
          console.error("Title generation failed:", e);
        }
      }

      res.json({
        userMessage: { conversationId, role: "user", content },
        assistantMessage,
        actionType,
        imageUrl,
        sources,
        progressSteps,
        modelUsed: activeModel !== requestedModel ? activeModel : undefined,
      });
    } catch (error: any) {
      console.error("Error sending message:", error);
      const errMsg = error?.message || String(error);
      let userMsg = "Something went wrong. Please try again.";
      if (errMsg.includes("429") || errMsg.includes("rate limit")) {
        userMsg = "Too many requests. Please wait a moment and try again.";
      } else if (errMsg.includes("insufficient") || errMsg.includes("quota") || errMsg.includes("credit")) {
        userMsg = "API quota exceeded. Please check your account credits.";
      } else if (errMsg.includes("timeout") || errMsg.includes("ETIMEDOUT")) {
        userMsg = "The request timed out. Please try again.";
      } else if (errMsg.includes("not a valid model") || errMsg.includes("does not exist")) {
        userMsg = "This model is temporarily unavailable. Please try a different model.";
      }
      res.status(500).json({ error: userMsg });
    }
  });

  app.get("/api/memories", async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId as string;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const allMemories = await db.select().from(memories)
        .where(eq(memories.userId, userId))
        .orderBy(desc(memories.createdAt));
      res.json(allMemories);
    } catch (error) {
      console.error("Error fetching memories:", error);
      res.status(500).json({ error: "Failed to fetch memories" });
    }
  });

  app.post("/api/memories", async (req: Request, res: Response) => {
    try {
      const { userId, content, category } = req.body;
      if (!userId || !content) return res.status(400).json({ error: "userId and content required" });
      const [memory] = await db.insert(memories).values({ 
        userId, 
        content, 
        category: category || "general",
        source: "manual",
        strength: 1,
      }).returning();
      res.json(memory);
    } catch (error) {
      console.error("Error creating memory:", error);
      res.status(500).json({ error: "Failed to create memory" });
    }
  });

  app.delete("/api/memories/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const userId = req.query.userId as string;
      const conditions = userId 
        ? sql`${memories.id} = ${id} AND ${memories.userId} = ${userId}`
        : eq(memories.id, id);
      await db.delete(memories).where(conditions);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting memory:", error);
      res.status(500).json({ error: "Failed to delete memory" });
    }
  });

  // Agentic memory extraction - used by local models to trigger memory learning
  app.post("/api/memories/extract", async (req: Request, res: Response) => {
    try {
      const { messages: conversationMessages, userId } = req.body;
      
      if (!userId || !Array.isArray(conversationMessages)) {
        return res.status(400).json({ error: "userId and messages array required" });
      }

      const extracted = await extractMemories(conversationMessages, userId, openrouter);
      if (extracted.length > 0) {
        await evolveMemories(extracted, userId, db);
      }

      res.json({ success: true, extractedCount: extracted.length });
    } catch (error) {
      console.error("Memory extraction error:", error);
      res.status(500).json({ error: "Failed to extract memories" });
    }
  });

  // Get memories for local model context injection
  app.get("/api/memories/relevant", async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId as string;
      const context = (req.query.context as string) || "";
      
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }

      const relevantMemories = await getRelevantMemories(userId, context, db, 25);
      res.json(relevantMemories);
    } catch (error) {
      console.error("Error fetching relevant memories:", error);
      res.status(500).json({ error: "Failed to fetch memories" });
    }
  });

  // Consolidate memories - called periodically to merge related memories
  app.post("/api/memories/consolidate", async (req: Request, res: Response) => {
    try {
      const { userId } = req.body;
      
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }

      const consolidated = await consolidateMemories(userId, db, openrouter);
      res.json({ success: true, consolidatedCount: consolidated });
    } catch (error) {
      console.error("Memory consolidation error:", error);
      res.status(500).json({ error: "Failed to consolidate memories" });
    }
  });

  // Generate knowledge graph from user memories
  app.get("/api/memories/knowledge-graph", async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId as string;
      
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }

      // Fetch all memories for the user
      const userMemories = await db.select().from(memories).where(eq(memories.userId, userId));

      // Color mapping for categories
      const categoryColors: Record<string, string> = {
        personality: "#8B5CF6",
        preference: "#EC4899",
        fact: "#3B82F6",
        relationship: "#10B981",
        skill: "#F59E0B",
        goal: "#EF4444",
        interest: "#06B6D4",
        context: "#6366F1",
        opinion: "#F97316",
      };

      const nodes: Array<{
        id: string;
        label: string;
        type: string;
        size: number;
        color: string;
      }> = [];

      const edges: Array<{
        source: string;
        target: string;
        type: string;
      }> = [];

      // 1. Add central "You" node
      nodes.push({
        id: "user",
        label: "You",
        type: "user",
        size: Math.max(50, Math.min(100, userMemories.length * 2)),
        color: "#C4A052",
      });

      // 2. Build category clusters and add edges from user to categories
      const categoriesWithMemories = new Set<string>();
      const categoryMemoryCount: Record<string, number> = {};
      const categoryStrengthSum: Record<string, number> = {};

      for (const memory of userMemories) {
        const category = memory.category || "general";
        categoriesWithMemories.add(category);
        categoryMemoryCount[category] = (categoryMemoryCount[category] || 0) + 1;
        categoryStrengthSum[category] = (categoryStrengthSum[category] || 0) + memory.strength;
      }

      for (const category of categoriesWithMemories) {
        const nodeId = `cat_${category}`;
        const memoryCount = categoryMemoryCount[category];
        const strength = categoryStrengthSum[category];

        nodes.push({
          id: nodeId,
          label: category.charAt(0).toUpperCase() + category.slice(1),
          type: "category",
          size: Math.max(30, Math.min(80, memoryCount * 5 + strength)),
          color: categoryColors[category] || "#9CA3AF",
        });

        // Add edge from "user" to category
        edges.push({
          source: "user",
          target: nodeId,
          type: "belongs_to",
        });
      }

      // 3. Add memory nodes and edges from categories to memories
      const tagSet = new Set<string>();
      const memoryTagMap: Record<number, string[]> = {};

      for (const memory of userMemories) {
        const category = memory.category || "general";
        const nodeId = `mem_${memory.id}`;
        const categoryNodeId = `cat_${category}`;

        // Parse tags if they exist
        let tags: string[] = [];
        if (memory.tags) {
          try {
            tags = JSON.parse(memory.tags);
            tags.forEach((tag) => tagSet.add(tag));
            memoryTagMap[memory.id] = tags;
          } catch {
            // Skip if tags are malformed
          }
        }

        // Add memory node with size based on strength
        nodes.push({
          id: nodeId,
          label: memory.content.substring(0, 50) + (memory.content.length > 50 ? "..." : ""),
          type: "memory",
          size: Math.max(20, Math.min(50, memory.strength * 8)),
          color: categoryColors[category] || "#9CA3AF",
        });

        // Add edge from category to memory
        edges.push({
          source: categoryNodeId,
          target: nodeId,
          type: "contains",
        });
      }

      // 4. Add tag nodes and edges from memories to tags
      for (const tag of tagSet) {
        const nodeId = `tag_${tag}`;
        
        // Count how many memories have this tag
        let tagCount = 0;
        for (const memory of userMemories) {
          const tags = memoryTagMap[memory.id] || [];
          if (tags.includes(tag)) {
            tagCount++;
          }
        }

        nodes.push({
          id: nodeId,
          label: tag,
          type: "tag",
          size: Math.max(15, Math.min(40, tagCount * 5)),
          color: "#64748B",
        });

        // Add edges from memories to tags
        for (const memory of userMemories) {
          const tags = memoryTagMap[memory.id] || [];
          if (tags.includes(tag)) {
            edges.push({
              source: `mem_${memory.id}`,
              target: nodeId,
              type: "tagged_with",
            });
          }
        }
      }

      // 5. Add edges between memories that share relatedIds
      for (const memory of userMemories) {
        if (!memory.relatedIds) continue;
        
        try {
          const relatedIds: number[] = JSON.parse(memory.relatedIds);
          for (const relatedId of relatedIds) {
            const relatedMemory = userMemories.find((m) => m.id === relatedId);
            if (relatedMemory && relatedId > memory.id) {
              // Only add once (when relatedId > memory.id) to avoid duplicates
              edges.push({
                source: `mem_${memory.id}`,
                target: `mem_${relatedId}`,
                type: "related",
              });
            }
          }
        } catch {
          // Skip if relatedIds are malformed
        }
      }

      // Calculate stats
      const stats = {
        totalMemories: userMemories.length,
        categories: categoriesWithMemories.size,
        tags: tagSet.size,
        connections: edges.length,
      };

      res.json({
        nodes,
        edges,
        stats,
      });
    } catch (error) {
      console.error("Error generating knowledge graph:", error);
      res.status(500).json({ error: "Failed to generate knowledge graph" });
    }
  });

  app.post("/api/import-chatgpt", async (req: Request, res: Response) => {
    try {
      const { data, extractMemories = true, userId } = req.body;

      if (!userId || typeof userId !== "string" || userId.trim() === "") {
        return res.status(400).json({ error: "You must be logged in to import conversations." });
      }
      
      let chatList: any[] = [];
      if (Array.isArray(data)) {
        chatList = data;
      } else if (data && typeof data === "object") {
        if (Array.isArray(data.conversations)) {
          chatList = data.conversations;
        } else if (Array.isArray(data.chats)) {
          chatList = data.chats;
        } else if (data.mapping || data.title || data.messages) {
          chatList = [data];
        } else {
          const vals = Object.values(data);
          if (vals.length > 0 && Array.isArray(vals[0])) {
            chatList = vals[0] as any[];
          }
        }
      }

      if (chatList.length === 0) {
        return res.status(400).json({ error: "No conversations found in the file. Supported formats: ChatGPT export (conversations.json), or any JSON with an array of conversations containing title and messages." });
      }

      const extractStringParts = (parts: any[]): string => {
        return parts
          .map((part: any) => {
            if (typeof part === "string") return part;
            if (part && typeof part === "object") {
              if (typeof part.text === "string") return part.text;
              if (typeof part.value === "string") return part.value;
              if (typeof part.content === "string") return part.content;
            }
            return "";
          })
          .filter((s: string) => s.length > 0)
          .join("\n");
      };

      let importedCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      const allUserMessages: string[] = [];

      for (const chat of chatList) {
        try {
          const title = chat.title || chat.name || `Imported Chat ${importedCount + 1}`;

          let extractedMessages: Array<{ role: string; content: string }> = [];

          if (chat.mapping && typeof chat.mapping === "object") {
            const messageNodes = Object.values(chat.mapping) as Array<{
              message?: {
                author?: { role?: string };
                content?: { parts?: any[]; text?: string; content_type?: string };
                create_time?: number;
              };
            }>;

            const sortedNodes = messageNodes
              .filter((node) => {
                if (!node.message?.content) return false;
                const { parts, text } = node.message.content;
                if (text) return true;
                if (Array.isArray(parts) && parts.length > 0) {
                  return parts.some((p: any) => typeof p === "string" ? p.length > 0 : (p && typeof p === "object" && (p.text || p.value || p.content)));
                }
                return false;
              })
              .sort((a, b) => (a.message?.create_time || 0) - (b.message?.create_time || 0));

            for (const node of sortedNodes) {
              const authorRole = node.message?.author?.role;
              if (authorRole === "system" || authorRole === "tool") continue;
              const role = authorRole === "assistant" ? "assistant" : "user";
              const content = Array.isArray(node.message?.content?.parts)
                ? extractStringParts(node.message!.content!.parts!)
                : node.message?.content?.text || "";
              if (content) extractedMessages.push({ role, content });
            }
          } else if (Array.isArray(chat.messages)) {
            for (const msg of chat.messages) {
              if (!msg) continue;
              const authorRole = msg.role || msg.author?.role || msg.from;
              if (authorRole === "system" || authorRole === "tool") continue;
              const role = (authorRole === "assistant" || authorRole === "bot" || authorRole === "ai") ? "assistant" : "user";
              const content = typeof msg.content === "string" ? msg.content :
                Array.isArray(msg.content?.parts) ? extractStringParts(msg.content.parts) :
                msg.content?.text || msg.text || msg.body || "";
              if (content) extractedMessages.push({ role, content });
            }
          }

          if (extractedMessages.length === 0) {
            skippedCount++;
            continue;
          }

          const [conversation] = await db.insert(conversations).values({
            userId,
            title,
            model: "imported"
          }).returning();

          for (const msg of extractedMessages) {
            await db.insert(messages).values({
              conversationId: conversation.id,
              role: msg.role,
              content: msg.content,
            });
            if (msg.role === "user" && msg.content.length > 10) {
              allUserMessages.push(msg.content);
            }
          }

          importedCount++;
        } catch (convError) {
          console.error(`Failed to import conversation "${chat.title || "unknown"}":`, convError);
          failedCount++;
        }
      }

      if (importedCount === 0 && failedCount > 0) {
        return res.status(500).json({ error: `Failed to import any conversations. ${failedCount} conversation(s) had errors.` });
      }

      let extractedMemories: string[] = [];
      if (extractMemories && allUserMessages.length > 0) {
        try {
          const BATCH_SIZE = 500;
          const batches: string[][] = [];
          
          for (let i = 0; i < allUserMessages.length; i += BATCH_SIZE) {
            batches.push(allUserMessages.slice(i, i + BATCH_SIZE));
          }

          const analysisPrompt = (msgs: string[]) => `Analyze these user messages from past conversations and extract key facts about this person. Focus on:
- Personal details (name, location, job, family)
- Preferences (likes, dislikes, hobbies, interests)
- Goals and aspirations
- Communication style preferences
- Important life events mentioned
- Technical skills or expertise areas
- Projects they work on
- Technologies they use

Return ONLY a JSON array of strings, each being a concise fact about this person. Maximum 30 facts per batch. Example:
["works as a software engineer", "lives in San Francisco", "has a dog named Max", "prefers concise answers"]

User messages:
${msgs.join("\n---\n")}`;

          const MEMORY_MODELS = ["x-ai/grok-4-0414", "google/gemini-2.5-flash"];

          const batchPromises = batches.slice(0, 4).map(async (batch) => {
            for (const model of MEMORY_MODELS) {
              try {
                const completion = await openrouter.chat.completions.create({
                  model,
                  messages: [{ role: "user", content: analysisPrompt(batch) }],
                  max_tokens: 2000,
                });

                const responseText = completion.choices[0]?.message?.content || "";
                const jsonMatch = responseText.match(/\[[\s\S]*\]/);
                
                if (jsonMatch) {
                  return JSON.parse(jsonMatch[0]) as string[];
                }
                return [];
              } catch (err) {
                console.error(`Memory extraction with ${model} failed:`, err);
              }
            }
            return [];
          });

          const batchResults = await Promise.all(batchPromises);
          const allFacts = batchResults.flat();
          
          const uniqueFacts = [...new Set(allFacts.filter(f => typeof f === "string" && f.length > 3))];

          for (const fact of uniqueFacts) {
            await db.insert(memories).values({
              content: fact,
              category: "imported_insight",
              userId,
            });
            extractedMemories.push(fact);
          }
        } catch (analysisError) {
          console.error("Memory extraction failed:", analysisError);
        }
      }

      res.json({ 
        success: true, 
        importedCount,
        skippedCount,
        failedCount,
        extractedMemories: extractedMemories.length,
        memories: extractedMemories 
      });
    } catch (error: any) {
      console.error("Error importing ChatGPT data:", error?.message || error, error?.stack);
      res.status(500).json({ error: `Failed to import data: ${error?.message || "unknown error"}` });
    }
  });

  app.post("/api/generate-image", async (req: Request, res: Response) => {
    try {
      const { prompt, model = "google/gemini-2.5-flash-image" } = req.body;

      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      if (model.startsWith("x-ai/") && process.env.XAI_API_KEY) {
        const xaiResponse = await fetch("https://api.x.ai/v1/images/generations", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.XAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "grok-2-image-1212",
            prompt,
            n: 1,
            size: "1024x1024",
            response_format: "b64_json",
          }),
        });

        if (!xaiResponse.ok) {
          const errorText = await xaiResponse.text();
          console.error("xAI image generation error:", errorText);
          return res.status(xaiResponse.status).json({ error: `Image generation failed: ${errorText}` });
        }

        const xaiData = await xaiResponse.json() as { data?: Array<{ b64_json?: string }> };
        const b64Data = xaiData.data?.[0]?.b64_json;
        if (b64Data) {
          const imageUrl = saveBase64Image("data:image/png;base64," + b64Data);
          return res.json({ imageUrl, textResponse: "Here's your image generated by Grok Aurora." });
        }
        return res.status(400).json({ error: "No image generated" });
      }

      const apiKey = process.env.OPENROUTER_API_KEY || process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ 
          error: "Image generation requires an OpenRouter API key." 
        });
      }

      const multimodalModels = [
        "google/gemini-2.5-flash-image",
        "google/gemini-3-pro-image",
        "openai/gpt-5-image",
        "openai/gpt-5-image-mini",
        "openai/gpt-image-1",
      ];

      const isMultimodal = multimodalModels.some(m => model.startsWith(m));

      let imageUrl = "";
      let textResponse = "";

      if (isMultimodal) {
        const response = await fetch("https://openrouter.ai/api/v1/responses", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            input: prompt,
            modalities: ["text", "image"],
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error("Image generation error:", errorText);
          return res.status(response.status).json({ error: `Image generation failed: ${errorText}` });
        }

        const data = await response.json() as any;
        textResponse = data.output_text || "";

        if (data.output) {
          for (const item of data.output) {
            if (item.type === "image_generation_call" && item.result) {
              imageUrl = item.result.startsWith("data:") ? saveBase64Image(item.result) : item.result;
            }
            if (item.content) {
              for (const part of item.content) {
                if (part.type === "output_text" && part.text) {
                  textResponse = part.text;
                }
              }
            }
          }
        }
      } else {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: prompt }],
            modalities: ["image"],
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error("Image generation error:", errorText);
          return res.status(response.status).json({ error: `Image generation failed: ${errorText}` });
        }

        const data = await response.json() as any;
        
        const img = data.choices?.[0]?.message?.images?.[0];
        if (img) {
          const raw = typeof img === "string" ? img : img.image_url?.url || img.url || "";
          imageUrl = raw.startsWith("data:") ? saveBase64Image(raw) : raw;
        }
        if (data.choices?.[0]?.message?.content) {
          textResponse = data.choices[0].message.content;
        }
      }

      if (!imageUrl) {
        return res.status(400).json({ error: "No image generated", textResponse });
      }

      res.json({ imageUrl, textResponse });
    } catch (error) {
      console.error("Error generating image:", error);
      res.status(500).json({ error: "Failed to generate image" });
    }
  });

  // Image models endpoint
  app.get("/api/image-models", async (req: Request, res: Response) => {
    const imageModels = [
      { id: "google/gemini-2.5-flash-image", name: "Nano Banana", provider: "Google", description: "Ultra-fast image generation", hot: true },
      { id: "openai/gpt-image-1", name: "GPT Image", provider: "OpenAI", description: "OpenAI's image model", hot: true },
      { id: "black-forest-labs/flux-1.1-pro", name: "FLUX Pro", provider: "Black Forest Labs", description: "High-quality artistic images" },
      { id: "black-forest-labs/flux-schnell", name: "FLUX Fast", provider: "Black Forest Labs", description: "Fast image generation" },
      { id: "stability/stable-diffusion-3", name: "Stable Diffusion 3", provider: "Stability AI", description: "Open-source image generation" },
      { id: "x-ai/grok-2-image", name: "Grok Aurora", provider: "xAI", description: "xAI's Aurora image model - photorealistic with great text rendering", hot: true },
    ];
    res.json(imageModels);
  });

  let cachedModels: Array<{ id: string; name: string; provider: string; contextLength?: number; pricing?: { prompt: number; completion: number }; creditsPerMessage?: number; supportsImages?: boolean }> | null = null;
  let modelsCacheTime = 0;
  const MODELS_CACHE_DURATION = 1000 * 60 * 60; // 1 hour

  app.get("/api/models", async (req: Request, res: Response) => {
    try {
      const now = Date.now();
      
      if (cachedModels && (now - modelsCacheTime) < MODELS_CACHE_DURATION) {
        return res.json(cachedModels);
      }

      const response = await fetch("https://openrouter.ai/api/v1/models", {
        headers: {
          "HTTP-Referer": "https://axyl.app",
        },
      });

      if (!response.ok) {
        throw new Error(`OpenRouter API error: ${response.status}`);
      }

      const data = await response.json() as { data: Array<{ id: string; name: string; context_length?: number; pricing?: { prompt: string; completion: string } }> };
      
      cachedModels = data.data.map((model) => {
        const parts = model.id.split("/");
        const provider = parts[0] || "Unknown";
        const providerFormatted = provider.charAt(0).toUpperCase() + provider.slice(1).replace(/-/g, " ");
        
        if (model.pricing) {
          const promptPrice = parseFloat(model.pricing.prompt) * 1000000;
          const completionPrice = parseFloat(model.pricing.completion) * 1000000;
          updateDynamicPricing(model.id, promptPrice, completionPrice);
        }

        const creditsPerMessage = calculateCreditsFromTokens(model.id, 1000, 500);
        
        return {
          id: model.id,
          name: model.name || model.id.split("/").pop() || model.id,
          provider: providerFormatted,
          contextLength: model.context_length,
          pricing: model.pricing ? {
            prompt: parseFloat(model.pricing.prompt) * 1000000,
            completion: parseFloat(model.pricing.completion) * 1000000,
          } : undefined,
          creditsPerMessage,
        };
      });
      
      cachedModels.sort((a, b) => a.name.localeCompare(b.name));
      modelsCacheTime = now;
      
      res.json(cachedModels);
    } catch (error) {
      console.error("Error fetching models from OpenRouter:", error);
      const fallbackModels = [
        { id: "x-ai/grok-4.1-fast", name: "Grok 4.1 Fast", provider: "xAI", creditsPerMessage: calculateCreditsFromTokens("x-ai/grok-4.1-fast", 1000, 500) },
        { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B", provider: "Meta", creditsPerMessage: calculateCreditsFromTokens("meta-llama/llama-3.3-70b-instruct", 1000, 500) },
        { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet", provider: "Anthropic", creditsPerMessage: calculateCreditsFromTokens("anthropic/claude-3.5-sonnet", 1000, 500) },
        { id: "openai/gpt-4o", name: "GPT-4o", provider: "OpenAI", creditsPerMessage: calculateCreditsFromTokens("openai/gpt-4o", 1000, 500) },
        { id: "openai/gpt-4o-mini", name: "GPT-4o Mini", provider: "OpenAI", creditsPerMessage: calculateCreditsFromTokens("openai/gpt-4o-mini", 1000, 500) },
        { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash", provider: "Google", creditsPerMessage: calculateCreditsFromTokens("google/gemini-2.0-flash-001", 1000, 500) },
        { id: "mistralai/mistral-large-2411", name: "Mistral Large", provider: "Mistral", creditsPerMessage: calculateCreditsFromTokens("mistralai/mistral-large-2411", 1000, 500) },
        { id: "deepseek/deepseek-chat", name: "DeepSeek Chat", provider: "DeepSeek", creditsPerMessage: calculateCreditsFromTokens("deepseek/deepseek-chat", 1000, 500) },
        { id: "qwen/qwen-2.5-72b-instruct", name: "Qwen 2.5 72B", provider: "Alibaba", creditsPerMessage: calculateCreditsFromTokens("qwen/qwen-2.5-72b-instruct", 1000, 500) },
      ];
      res.json(fallbackModels);
    }
  });

  app.get("/api/pricing/models", (_req: Request, res: Response) => {
    res.json({
      chatModels: CHAT_MODELS,
      imageModels: IMAGE_MODELS,
      videoModels: VIDEO_MODELS,
      creditPacks: CREDIT_PACKS,
      subscriptionTiers: SUBSCRIPTION_TIERS,
    });
  });

  // Web search endpoint - search only
  app.post("/api/web-search", async (req: Request, res: Response) => {
    try {
      const { query, maxResults = 5 } = req.body;

      if (!query) {
        return res.status(400).json({ error: "Query is required" });
      }

      const results = await webSearch(query, maxResults);
      res.json({ query, results });
    } catch (error) {
      console.error("Web search error:", error);
      res.status(500).json({ error: "Failed to perform web search" });
    }
  });

  // Web scrape endpoint - scrape a single page
  app.post("/api/web-scrape", async (req: Request, res: Response) => {
    try {
      const { url } = req.body;

      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }

      const content = await scrapePage(url);
      if (!content) {
        return res.status(404).json({ error: "Failed to scrape page" });
      }

      res.json(content);
    } catch (error) {
      console.error("Web scrape error:", error);
      res.status(500).json({ error: "Failed to scrape page" });
    }
  });

  // Agentic web research endpoint - search and scrape multiple pages
  app.post("/api/web-research", async (req: Request, res: Response) => {
    try {
      const { query, maxResults = 5, maxScrape = 3 } = req.body;

      if (!query) {
        return res.status(400).json({ error: "Query is required" });
      }

      const searchData = await searchAndScrape(query, maxResults, maxScrape);
      const context = buildSearchContext(searchData);

      res.json({ ...searchData, context });
    } catch (error) {
      console.error("Web research error:", error);
      res.status(500).json({ error: "Failed to perform web research" });
    }
  });

  // AI-powered web research - search, scrape, and summarize with AI
  app.post("/api/ai-web-research", async (req: Request, res: Response) => {
    try {
      const { query, model = "meta-llama/llama-3.3-70b-instruct" } = req.body;

      if (!query) {
        return res.status(400).json({ error: "Query is required" });
      }

      const searchData = await searchAndScrape(query, 5, 3);
      const context = buildSearchContext(searchData);

      const systemPrompt = `You are a helpful research assistant. You have access to web search results and extracted content from web pages. Use this information to provide accurate, well-sourced answers. Always cite your sources when possible.

Here is the web research data:

${context}`;

      const completion = await openrouter.chat.completions.create({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query },
        ],
        max_tokens: 2048,
      });

      const aiResponse = completion.choices[0]?.message?.content || "I couldn't generate a response.";

      res.json({
        query,
        answer: aiResponse,
        sources: searchData.results,
        scrapedCount: searchData.scrapedContent?.length || 0,
      });
    } catch (error) {
      console.error("AI web research error:", error);
      res.status(500).json({ error: "Failed to perform AI web research" });
    }
  });

  // ============ CREDITS & SUBSCRIPTION ENDPOINTS ============

  // Get or create user credits by visitor ID
  app.get("/api/credits/:visitorId", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.params;
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId as any, visitorId));
      
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free",
        } as any).returning();
      }
      
      res.json(user);
    } catch (error) {
      console.error("Error fetching credits:", error);
      res.status(500).json({ error: "Failed to fetch credits" });
    }
  });

  // Deduct credits for usage
  app.post("/api/credits/:visitorId/use", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.params;
      const { modelId, action } = req.body;
      
      const modelPrice = getModelPrice(modelId);
      if (!modelPrice) {
        return res.status(400).json({ error: "Unknown model" });
      }
      
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId as any, visitorId));
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const currentCredits = parseFloat(user.credits);
      const creditsNeeded = modelPrice.creditsPerUse;
      
      if (currentCredits < creditsNeeded) {
        return res.status(402).json({ 
          error: "Insufficient credits", 
          needed: creditsNeeded,
          current: currentCredits,
          tier: user.subscriptionTier
        });
      }
      
      // Check video access
      if (modelPrice.category === "video") {
        const tier = SUBSCRIPTION_TIERS.find(t => t.name === user.subscriptionTier);
        if (!tier?.hasVideoAccess) {
          return res.status(403).json({ error: "Video generation requires Creator subscription" });
        }
      }
      
      // Deduct credits
      const newCredits = currentCredits - creditsNeeded;
      await db.update(userCredits)
        .set({ credits: newCredits.toString(), updatedAt: new Date() })
        .where(eq(userCredits.visitorId as any, visitorId));
      
      // Log transaction
      await db.insert(creditTransactions).values({
        visitorId,
        amount: (-creditsNeeded).toString(),
        action,
        model: modelId,
        description: `Used ${modelPrice.modelName}`,
      } as any);
      
      res.json({ 
        success: true, 
        creditsUsed: creditsNeeded,
        creditsRemaining: newCredits 
      });
    } catch (error) {
      console.error("Error using credits:", error);
      res.status(500).json({ error: "Failed to use credits" });
    }
  });

  // Get subscription tiers
  app.get("/api/subscription-tiers", async (req: Request, res: Response) => {
    res.json(SUBSCRIPTION_TIERS);
  });

  // Get credit packs
  app.get("/api/credit-packs", async (req: Request, res: Response) => {
    res.json(CREDIT_PACKS);
  });

  // Get model pricing
  app.get("/api/model-pricing", async (req: Request, res: Response) => {
    res.json({
      chat: CHAT_MODELS,
      image: IMAGE_MODELS,
      video: VIDEO_MODELS,
    });
  });

  // Get credit history
  app.get("/api/credits/:visitorId/history", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.params;
      const transactions = await db.select()
        .from(creditTransactions)
        .where(eq(creditTransactions.visitorId as any, visitorId))
        .orderBy(desc(creditTransactions.createdAt))
        .limit(50);
      res.json(transactions);
    } catch (error) {
      console.error("Error fetching credit history:", error);
      res.status(500).json({ error: "Failed to fetch history" });
    }
  });

  // ============ VIDEO GENERATION (Veo 3.1) ============

  app.post("/api/generate-video", async (req: Request, res: Response) => {
    try {
      const { prompt, visitorId, duration = 8, aspectRatio = "16:9" } = req.body;
      
      if (!process.env.GOOGLE_API_KEY) {
        return res.status(500).json({ error: "Google API key not configured" });
      }

      // Check user has Creator subscription or is admin
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const [userRecord] = await db.select().from(users).where(eq(users.username, visitorId));
      const isAdmin = userRecord?.isAdmin || false;
      
      const tier = SUBSCRIPTION_TIERS.find(t => t.name === user.subscriptionTier);
      if (!tier?.hasVideoAccess && !isAdmin) {
        return res.status(403).json({ error: "Video generation requires Creator subscription ($49.99/mo)" });
      }

      // Check credits
      const videoModel = VIDEO_MODELS.find(m => m.modelId === "google/veo-3.1");
      if (!videoModel) {
        return res.status(500).json({ error: "Video model not configured" });
      }

      const currentCredits = parseFloat(user.credits);
      if (currentCredits < videoModel.creditsPerUse) {
        return res.status(402).json({ 
          error: "Insufficient credits for video generation",
          needed: videoModel.creditsPerUse,
          current: currentCredits 
        });
      }

      // Start video generation with Google Gemini API (REST: predictLongRunning)
      const veoBaseUrl = "https://generativelanguage.googleapis.com/v1beta";
      const response = await fetch(
        `${veoBaseUrl}/models/veo-3.1-generate-preview:predictLongRunning`,
        {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GOOGLE_API_KEY!,
          },
          body: JSON.stringify({
            instances: [{
              prompt,
            }],
            parameters: {
              aspectRatio: aspectRatio || "16:9",
              durationSeconds: duration || 8,
            },
          }),
        }
      );

      const responseText = await response.text();
      if (!response.ok) {
        console.error("Veo API error:", response.status, responseText);
        return res.status(500).json({ error: "Video generation failed", detail: responseText });
      }

      let data;
      try {
        data = JSON.parse(responseText);
      } catch (parseErr) {
        console.error("Veo API response parse error:", responseText);
        return res.status(500).json({ error: "Invalid response from video API" });
      }
      
      // Deduct credits
      const newCredits = currentCredits - videoModel.creditsPerUse;
      await db.update(userCredits)
        .set({ credits: newCredits.toString(), updatedAt: new Date() })
        .where(eq(userCredits.visitorId, visitorId));
      
      // Log transaction
      await db.insert(creditTransactions).values({
        visitorId,
        amount: (-videoModel.creditsPerUse).toString(),
        action: "video",
        model: "google/veo-3.1",
        description: `Generated video: ${prompt.slice(0, 50)}...`,
      });

      res.json({
        success: true,
        operationName: data.name,
        creditsUsed: videoModel.creditsPerUse,
        creditsRemaining: newCredits,
      });
    } catch (error) {
      console.error("Video generation error:", error);
      res.status(500).json({ error: "Failed to generate video" });
    }
  });

  // Check video generation status
  app.get("/api/video-status", async (req: Request, res: Response) => {
    try {
      const operationName = req.query.name as string;
      if (!operationName) {
        return res.status(400).json({ error: "Missing operation name" });
      }
      
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${operationName}`,
        {
          headers: {
            "x-goog-api-key": process.env.GOOGLE_API_KEY!,
          },
        }
      );
      
      if (!response.ok) {
        const errText = await response.text();
        console.error("Video status error:", response.status, errText);
        return res.status(500).json({ error: "Failed to check status" });
      }
      
      const data = await response.json();
      
      if (data.done) {
        const videoData = data.response?.generatedVideos?.[0];
        res.json({
          done: true,
          videoUrl: videoData?.video?.uri,
          videoBytes: videoData?.video?.videoBytes,
        });
      } else {
        res.json({ done: false, status: "processing" });
      }
    } catch (error) {
      console.error("Video status check error:", error);
      res.status(500).json({ error: "Failed to check video status" });
    }
  });

  // ============ STRIPE PAYMENT ENDPOINTS ============

  // Get Stripe publishable key
  app.get("/api/stripe/publishable-key", async (req: Request, res: Response) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error) {
      console.error("Error fetching publishable key:", error);
      res.status(500).json({ error: "Failed to fetch publishable key" });
    }
  });

  // Get Stripe products (subscription tiers) from database
  app.get("/api/stripe/products", async (req: Request, res: Response) => {
    try {
      const products = await stripeService.listProductsWithPrices();
      
      const productsMap = new Map<string, any>();
      for (const row of products) {
        const rowData = row as any;
        if (!productsMap.has(rowData.product_id)) {
          productsMap.set(rowData.product_id, {
            id: rowData.product_id,
            name: rowData.product_name,
            description: rowData.product_description,
            active: rowData.product_active,
            metadata: rowData.product_metadata,
            prices: []
          });
        }
        if (rowData.price_id) {
          productsMap.get(rowData.product_id).prices.push({
            id: rowData.price_id,
            unit_amount: rowData.unit_amount,
            currency: rowData.currency,
            recurring: rowData.recurring,
            active: rowData.price_active,
          });
        }
      }
      
      res.json({ data: Array.from(productsMap.values()) });
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ error: "Failed to fetch products" });
    }
  });

  // Create checkout session for subscription
  app.post("/api/stripe/create-checkout-session", async (req: Request, res: Response) => {
    try {
      const { tier, priceId, visitorId, email } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      // Look up priceId from tier name if not provided directly
      let finalPriceId = priceId;
      if (!finalPriceId && tier) {
        const priceInfo = await stripeService.getPriceByTierName(tier);
        if (!priceInfo) {
          return res.status(404).json({ error: `No price found for tier: ${tier}` });
        }
        finalPriceId = priceInfo.priceId;
      }

      if (!finalPriceId) {
        return res.status(400).json({ error: "tier or priceId is required" });
      }

      // Get or create user credits record
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free",
        }).returning();
      }

      // Create or get Stripe customer
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripeService.createCustomer(email || `${visitorId}@axyl.app`, visitorId);
        customerId = customer.id;
        await db.update(userCredits)
          .set({ stripeCustomerId: customerId })
          .where(eq(userCredits.visitorId, visitorId));
      }

      // Get base URL
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const baseUrl = `${protocol}://${host}`;

      // Create checkout session
      const session = await stripeService.createCheckoutSession(
        customerId,
        finalPriceId,
        `${baseUrl}/settings?success=true`,
        `${baseUrl}/settings?canceled=true`
      );

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Error creating checkout session:", error);
      const message = error?.message || "Failed to create checkout session";
      res.status(500).json({ error: message });
    }
  });

  // Create customer portal session
  app.post("/api/stripe/create-portal-session", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user?.stripeCustomerId) {
        return res.status(400).json({ error: "No Stripe customer found" });
      }

      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const baseUrl = `${protocol}://${host}`;

      const session = await stripeService.createCustomerPortalSession(
        user.stripeCustomerId,
        `${baseUrl}/settings`
      );

      res.json({ url: session.url });
    } catch (error) {
      console.error("Error creating portal session:", error);
      res.status(500).json({ error: "Failed to create portal session" });
    }
  });

  // Get user subscription status
  app.get("/api/stripe/subscription/:visitorId", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.params;
      
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId as any, visitorId));
      if (!user) {
        return res.json({ subscription: null });
      }

      if (!user.stripeSubscriptionId) {
        return res.json({ 
          subscription: null,
          tier: user.subscriptionTier,
          credits: user.credits
        });
      }

      const subscription = await stripeService.getSubscription(user.stripeSubscriptionId);
      res.json({ 
        subscription,
        tier: user.subscriptionTier,
        credits: user.credits
      });
    } catch (error) {
      console.error("Error fetching subscription:", error);
      res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });

  app.get("/api/stripe/publishable-key", async (_req: Request, res: Response) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error: any) {
      console.error("Error getting publishable key:", error);
      res.status(500).json({ error: "Failed to get Stripe configuration" });
    }
  });

  app.post("/api/stripe/create-payment-sheet", async (req: Request, res: Response) => {
    try {
      const { credits, visitorId } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }
      if (!credits) {
        return res.status(400).json({ error: "credits amount is required" });
      }

      const pack = CREDIT_PACKS.find(p => p.credits === credits);
      if (!pack) {
        return res.status(404).json({ error: `No credit pack found for ${credits} credits` });
      }

      const amountInCents = Math.round(pack.price * 100);

      let [userRecord] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!userRecord) {
        [userRecord] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free",
        }).returning();
      }

      let customerId = userRecord.stripeCustomerId;
      if (!customerId) {
        const customer = await stripeService.createCustomer(`${visitorId}@axyl.app`, visitorId);
        customerId = customer.id;
        await db.update(userCredits)
          .set({ stripeCustomerId: customerId })
          .where(eq(userCredits.visitorId, visitorId));
      }

      const ephemeralKey = await stripeService.createEphemeralKey(customerId);
      const paymentIntent = await stripeService.createPaymentIntent(
        customerId,
        amountInCents,
        'usd',
        { credits: credits.toString(), visitorId }
      );

      const publishableKey = await getStripePublishableKey();

      res.json({
        paymentIntent: paymentIntent.client_secret,
        ephemeralKey: ephemeralKey.secret,
        customer: customerId,
        publishableKey,
      });
    } catch (error: any) {
      console.error("Error creating payment sheet:", error);
      res.status(500).json({ error: error?.message || "Failed to create payment sheet" });
    }
  });

  app.post("/api/stripe/confirm-payment-sheet", async (req: Request, res: Response) => {
    try {
      const { paymentIntentId, visitorId } = req.body;
      
      if (!paymentIntentId || !visitorId) {
        return res.status(400).json({ error: "paymentIntentId and visitorId are required" });
      }

      const stripe = await getUncachableStripeClient();
      const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

      if (paymentIntent.status !== 'succeeded') {
        return res.status(400).json({ error: `Payment not completed. Status: ${paymentIntent.status}` });
      }

      const creditsToAdd = parseInt(paymentIntent.metadata.credits || "0", 10);
      if (creditsToAdd <= 0) {
        return res.status(400).json({ error: "Invalid credits amount in payment" });
      }

      const [userRecord] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (userRecord) {
        const newCredits = (parseFloat(userRecord.credits) + creditsToAdd).toFixed(2);
        await db.update(userCredits)
          .set({ credits: newCredits, updatedAt: new Date() })
          .where(eq(userCredits.visitorId, visitorId));
      } else {
        await db.insert(userCredits).values({
          visitorId,
          credits: creditsToAdd.toString(),
          subscriptionTier: "free",
        });
      }

      await db.insert(creditTransactions).values({
        visitorId,
        amount: creditsToAdd.toString(),
        action: "purchase",
        description: `In-app payment: ${creditsToAdd} credits (${paymentIntentId.slice(0, 15)}...)`,
      });

      res.json({ success: true, creditsAdded: creditsToAdd });
    } catch (error: any) {
      console.error("Error confirming payment sheet:", error);
      res.status(500).json({ error: error?.message || "Failed to confirm payment" });
    }
  });

  // Create checkout session for credit pack (one-time purchase)
  app.post("/api/stripe/buy-credits", async (req: Request, res: Response) => {
    try {
      const { credits, priceId, visitorId, email } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      // Look up priceId from credits amount if not provided directly
      let finalPriceId = priceId;
      if (!finalPriceId && credits) {
        const priceInfo = await stripeService.getPriceByCreditAmount(credits);
        if (!priceInfo) {
          return res.status(404).json({ error: `No price found for ${credits} credits` });
        }
        finalPriceId = priceInfo.priceId;
      }

      if (!finalPriceId) {
        return res.status(400).json({ error: "credits or priceId is required" });
      }

      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free",
        }).returning();
      }

      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripeService.createCustomer(email || `${visitorId}@axyl.app`, visitorId);
        customerId = customer.id;
        await db.update(userCredits)
          .set({ stripeCustomerId: customerId })
          .where(eq(userCredits.visitorId, visitorId));
      }

      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const baseUrl = `${protocol}://${host}`;

      const session = await stripeService.createCheckoutSession(
        customerId,
        finalPriceId,
        `${baseUrl}/settings?credits_success=true`,
        `${baseUrl}/settings?canceled=true`,
        "payment"
      );

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Error creating credits checkout:", error);
      const message = error?.message || "Failed to create checkout session";
      res.status(500).json({ error: message });
    }
  });

  const ETH_PRICE_USD = 2500;
  const CRYPTO_RECEIVE_WALLET = process.env.CRYPTO_RECEIVE_WALLET || "";

  app.get("/api/crypto/payment-info", async (_req: Request, res: Response) => {
    try {
      if (!CRYPTO_RECEIVE_WALLET) {
        return res.status(503).json({ error: "crypto payments not configured" });
      }

      const creditPacks = CREDIT_PACKS.map((pack) => ({
        credits: pack.credits,
        priceUsd: pack.price,
        priceEth: parseFloat((pack.price / ETH_PRICE_USD).toFixed(8)),
      }));

      res.json({
        walletAddress: CRYPTO_RECEIVE_WALLET,
        ethPrice: ETH_PRICE_USD,
        creditPacks,
      });
    } catch (error) {
      console.error("Crypto payment info error:", error);
      res.status(500).json({ error: "failed to get payment info" });
    }
  });

  app.post("/api/crypto/create-payment", async (req: Request, res: Response) => {
    try {
      const { userId, credits } = req.body;

      if (!userId || !credits) {
        return res.status(400).json({ error: "userId and credits required" });
      }

      if (!CRYPTO_RECEIVE_WALLET) {
        return res.status(503).json({ error: "crypto payments not configured" });
      }

      const pack = CREDIT_PACKS.find((p) => p.credits === credits);
      if (!pack) {
        return res.status(400).json({ error: "invalid credit pack" });
      }

      const amountEth = (pack.price / ETH_PRICE_USD).toFixed(8);
      const amountWei = ethers.parseEther(amountEth).toString();

      const [payment] = await db
        .insert(cryptoPayments)
        .values({
          userId,
          walletAddress: CRYPTO_RECEIVE_WALLET,
          amountWei,
          amountEth,
          creditsRequested: pack.credits,
          status: "pending",
        })
        .returning();

      res.json({
        paymentId: payment.id,
        walletAddress: CRYPTO_RECEIVE_WALLET,
        amountEth,
        amountWei,
      });
    } catch (error) {
      console.error("Crypto create payment error:", error);
      res.status(500).json({ error: "failed to create payment" });
    }
  });

  app.post("/api/crypto/verify-payment", async (req: Request, res: Response) => {
    try {
      const { paymentId, txHash } = req.body;

      if (!paymentId || !txHash) {
        return res.status(400).json({ error: "paymentId and txHash required" });
      }

      const [payment] = await db
        .select()
        .from(cryptoPayments)
        .where(eq(cryptoPayments.id, paymentId));

      if (!payment) {
        return res.status(404).json({ error: "payment not found" });
      }

      if (payment.status === "verified") {
        return res.status(400).json({ error: "payment already verified" });
      }

      const provider = new ethers.JsonRpcProvider("https://eth.llamarpc.com");
      const tx = await provider.getTransaction(txHash);

      if (!tx) {
        return res.status(202).json({
          success: false,
          status: "pending",
          message: "transaction not found yet, it may still be processing",
        });
      }

      const receipt = await provider.getTransactionReceipt(txHash);
      if (!receipt || receipt.status === 0) {
        return res.status(202).json({
          success: false,
          status: "pending",
          message: "transaction not confirmed yet",
        });
      }

      const toAddress = tx.to?.toLowerCase();
      const expectedAddress = payment.walletAddress.toLowerCase();
      if (toAddress !== expectedAddress) {
        return res.status(400).json({
          error: "transaction recipient does not match expected wallet",
        });
      }

      const expectedWei = BigInt(payment.amountWei);
      const tolerance = expectedWei / BigInt(100);
      if (tx.value < expectedWei - tolerance) {
        return res.status(400).json({
          error: "transaction amount is less than expected",
        });
      }

      await db
        .update(cryptoPayments)
        .set({
          status: "verified",
          txHash,
          verifiedAt: new Date(),
        })
        .where(eq(cryptoPayments.id, paymentId));

      const creditsToAdd = payment.creditsRequested;

      const [userCredit] = await db
        .select()
        .from(userCredits)
        .where(eq(userCredits.visitorId, payment.userId!));

      if (userCredit) {
        const newCredits = (
          parseFloat(userCredit.credits) + creditsToAdd
        ).toFixed(2);
        await db
          .update(userCredits)
          .set({ credits: newCredits, updatedAt: new Date() })
          .where(eq(userCredits.visitorId, payment.userId!));
      } else {
        await db.insert(userCredits).values({
          visitorId: payment.userId!,
          credits: creditsToAdd.toString(),
          subscriptionTier: "free",
        });
      }

      await db.insert(creditTransactions).values({
        visitorId: payment.userId!,
        amount: creditsToAdd.toString(),
        action: "purchase",
        description: `Crypto payment: ${payment.amountEth} ETH for ${creditsToAdd} credits (tx: ${txHash.slice(0, 10)}...)`,
      });

      res.json({ success: true, creditsAdded: creditsToAdd });
    } catch (error) {
      console.error("Crypto verify payment error:", error);
      res.status(500).json({ error: "failed to verify payment" });
    }
  });

  app.get("/api/crypto/check-payment/:paymentId", async (req: Request, res: Response) => {
    try {
      const paymentId = parseInt(req.params.paymentId as string);
      if (isNaN(paymentId)) {
        return res.status(400).json({ error: "invalid payment id" });
      }

      const [payment] = await db
        .select()
        .from(cryptoPayments)
        .where(eq(cryptoPayments.id, paymentId));

      if (!payment) {
        return res.status(404).json({ error: "payment not found" });
      }

      if (payment.status === "verified") {
        return res.json({ status: "verified", creditsAdded: payment.creditsRequested });
      }

      const provider = new ethers.JsonRpcProvider("https://eth.llamarpc.com");
      const currentBlock = await provider.getBlockNumber();
      const startBlock = Math.max(0, currentBlock - 50);
      const expectedAddress = payment.walletAddress.toLowerCase();
      const expectedWei = BigInt(payment.amountWei);
      const tolerance = expectedWei / BigInt(100);

      let matchedTxHash: string | null = null;

      for (let blockNum = currentBlock; blockNum >= startBlock; blockNum--) {
        const block = await provider.getBlock(blockNum, true);
        if (!block || !block.prefetchedTransactions) continue;

        for (const tx of block.prefetchedTransactions) {
          if (tx.to?.toLowerCase() !== expectedAddress) continue;
          if (tx.value >= expectedWei - tolerance) {
            matchedTxHash = tx.hash;
            break;
          }
        }
        if (matchedTxHash) break;
      }

      if (!matchedTxHash) {
        return res.json({ status: "pending" });
      }

      const receipt = await provider.getTransactionReceipt(matchedTxHash);
      if (!receipt || receipt.status === 0) {
        return res.json({ status: "pending" });
      }

      await db
        .update(cryptoPayments)
        .set({
          status: "verified",
          txHash: matchedTxHash,
          verifiedAt: new Date(),
        })
        .where(eq(cryptoPayments.id, paymentId));

      const creditsToAdd = payment.creditsRequested;

      const [userCredit] = await db
        .select()
        .from(userCredits)
        .where(eq(userCredits.visitorId, payment.userId!));

      if (userCredit) {
        const newCredits = (
          parseFloat(userCredit.credits) + creditsToAdd
        ).toFixed(2);
        await db
          .update(userCredits)
          .set({ credits: newCredits, updatedAt: new Date() })
          .where(eq(userCredits.visitorId, payment.userId!));
      } else {
        await db.insert(userCredits).values({
          visitorId: payment.userId!,
          credits: creditsToAdd.toString(),
          subscriptionTier: "free",
        });
      }

      await db.insert(creditTransactions).values({
        visitorId: payment.userId!,
        amount: creditsToAdd.toString(),
        action: "purchase",
        description: `Crypto payment: ${payment.amountEth} ETH for ${creditsToAdd} credits (tx: ${matchedTxHash.slice(0, 10)}...)`,
      });

      return res.json({ status: "verified", creditsAdded: creditsToAdd, txHash: matchedTxHash });
    } catch (error) {
      console.error("Crypto check payment error:", error);
      res.status(500).json({ error: "failed to check payment" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
