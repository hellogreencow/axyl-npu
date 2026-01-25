import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import OpenAI from "openai";
import { randomBytes, createHash } from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import { db } from "./db";
import { conversations, messages, memories, userCredits, creditTransactions, users, passwordResetTokens, mcpServers } from "@shared/schema";
import { eq, desc, sql, inArray } from "drizzle-orm";
import { webSearch, scrapePage, searchAndScrape, buildSearchContext } from "./webSearch";
import { SUBSCRIPTION_TIERS, CREDIT_PACKS, getModelPrice, CHAT_MODELS, IMAGE_MODELS, VIDEO_MODELS, calculateCreditsFromTokens } from "./pricing";
import { stripeService } from "./stripeService";
import { getStripePublishableKey } from "./stripeClient";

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

function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

function generateToken(): string {
  return randomBytes(32).toString("hex");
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

export async function registerRoutes(app: Express): Promise<Server> {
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

      const hashedPassword = hashPassword(password);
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
      console.log("Login attempt:", { username, hasPassword: !!password });
      
      if (!username || !password) {
        return res.status(400).json({ error: "username and password required" });
      }

      const [user] = await db.select().from(users).where(eq(users.username, username.toLowerCase()));
      console.log("User lookup for:", username.toLowerCase(), "Found:", !!user);
      
      if (!user) {
        return res.status(401).json({ error: "invalid credentials" });
      }

      const hashedPassword = hashPassword(password);
      const passwordMatches = user.password === hashedPassword;
      console.log("Password check:", { matches: passwordMatches });
      
      if (!passwordMatches) {
        return res.status(401).json({ error: "invalid credentials" });
      }

      console.log("Login success for:", user.username);
      res.json({ 
        user: { id: user.id, username: user.username, email: user.email }
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "login failed" });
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

      const hashedPassword = hashPassword(password);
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
      
      let [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
      
      if (!userCredit) {
        [userCredit] = await db.insert(userCredits).values({
          visitorId: userId,
          credits: "50",
          subscriptionTier: "free",
        }).returning();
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

  // Admin endpoint to set unlimited credits (temporary for setup)
  app.post("/api/admin/set-unlimited", async (req: Request, res: Response) => {
    try {
      const { userId, secret } = req.body;
      
      // Simple secret check - in production, use proper auth
      if (secret !== "axyl-admin-2024") {
        return res.status(401).json({ error: "unauthorized" });
      }
      
      const [existing] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
      
      if (existing) {
        await db.update(userCredits)
          .set({ 
            subscriptionTier: "unlimited", 
            credits: "999999",
            updatedAt: new Date() 
          })
          .where(eq(userCredits.visitorId, userId));
      } else {
        await db.insert(userCredits).values({
          visitorId: userId,
          credits: "999999",
          subscriptionTier: "unlimited",
        });
      }
      
      res.json({ success: true, message: "User set to unlimited" });
    } catch (error) {
      console.error("Error setting unlimited:", error);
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
      const { content, model = "meta-llama/llama-3.3-70b-instruct", imageModel, webSearchEnabled, userId, attachments } = req.body;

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
      const chatMessages = allMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

      let fullResponse = "";
      let imageUrl = "";
      let actionType: "text" | "image" | "image_offer" | "web_search" = "text";
      let sources: Array<{ title: string; url: string }> = [];
      const progressSteps: string[] = [];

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
        }
      ];

      try {
        // Get memories for context
        const allMemories = await db.select().from(memories).orderBy(desc(memories.createdAt)).limit(20);
        const memoryContext = allMemories.length > 0 
          ? `\n\nThings I remember about you:\n${allMemories.map(m => `- ${m.content}`).join('\n')}`
          : "";

        const topic = content.split(/\s+/).slice(0, 5).join(" ");
        progressSteps.push(`understanding "${topic.slice(0, 30)}"`);

        const systemPrompt = `You are a helpful AI assistant with access to tools. You can:
1. Generate images when asked to create visual content
2. Search the web for current/time-sensitive information
3. Have normal conversations and answer questions

When the user asks you to create an image, draw something, or generate visual content, use the generate_image tool.
When the user needs current information (news, prices, weather, recent events), use the web_search tool.
For general questions and conversation, respond directly without using tools.

Be concise and helpful. Skip unnecessary pleasantries.
${memoryContext}`;

        // First call: let AI decide if it needs tools
        const initialCompletion = await openrouter.chat.completions.create({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            ...chatMessages,
          ],
          tools: webSearchEnabled ? tools : tools, // Always provide tools
          tool_choice: "auto",
          max_tokens: 2048,
        });

        const message = initialCompletion.choices[0]?.message;
        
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
            
            if (!imageModel) {
              // No image model selected - prompt user to select one
              actionType = "image_offer";
              fullResponse = `I'd love to create "${toolArgs.prompt}" for you! Please select an image model first.`;
            } else {
              // Generate the image
              const imageResponse = await fetch("https://openrouter.ai/api/v1/responses", {
                method: "POST",
                headers: {
                  "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: imageModel,
                  input: toolArgs.prompt,
                  modalities: ["text", "image"],
                }),
              });

              if (imageResponse.ok) {
                const data = await imageResponse.json() as {
                  output?: Array<{ content?: Array<{ type: string; image_url?: { url: string }; text?: string }> }>;
                };
                if (data.output) {
                  for (const item of data.output) {
                    if (item.content) {
                      for (const part of item.content) {
                        if (part.type === "image_url" && part.image_url?.url) {
                          imageUrl = part.image_url.url;
                        } else if (part.type === "text" && part.text) {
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

              const searchSystemPrompt = `You are a helpful AI assistant. Use the web search results below to answer the user's question accurately. Cite sources when helpful.

Web research:
${context}`;

              const searchCompletion = await openrouter.chat.completions.create({
                model,
                messages: [
                  { role: "system", content: searchSystemPrompt },
                  ...chatMessages,
                ],
                max_tokens: 2048,
              });

              fullResponse = searchCompletion.choices[0]?.message?.content || "";
              
              if (searchCompletion.usage) {
                tokenUsage.promptTokens += searchCompletion.usage.prompt_tokens || 0;
                tokenUsage.completionTokens += searchCompletion.usage.completion_tokens || 0;
              }
            } else {
              fullResponse = "I tried to search but couldn't find relevant results. Let me answer based on what I know.";
            }
          }
        } else {
          // No tool call - AI responded directly with text
          fullResponse = message?.content || "";
          progressSteps.push("forming response");
        }
      } catch (aiError) {
        console.error("AI API error:", aiError);
        fullResponse = "I apologize, but I encountered an error processing your request. Please try again.";
      }
      
      // Bill for actual token usage (chat/search - images are flat rate billed upfront)
      if (userId && tokenUsage.promptTokens + tokenUsage.completionTokens > 0 && actionType !== "image") {
        const billingResult = await deductCreditsFromUsage(
          userId, 
          model, 
          tokenUsage.promptTokens, 
          tokenUsage.completionTokens
        );
        if (billingResult.creditsUsed) {
          console.log(`Billed ${billingResult.creditsUsed} credits for ${tokenUsage.promptTokens + tokenUsage.completionTokens} tokens`);
        }
      }

      const rememberPatterns = [
        /remember\s+(?:that\s+)?(?:my\s+)?(.+)/i,
        /don't forget\s+(?:that\s+)?(.+)/i,
        /keep in mind\s+(?:that\s+)?(.+)/i,
        /note\s+(?:that\s+)?(.+)/i,
      ];

      for (const pattern of rememberPatterns) {
        const match = content.match(pattern);
        if (match) {
          const memoryContent = match[1].trim().replace(/[.!?]+$/, '');
          if (memoryContent.length > 3) {
            await db.insert(memories).values({ content: memoryContent, category: "user_preference" });
            break;
          }
        }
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
      });
    } catch (error) {
      console.error("Error sending message:", error);
      res.status(500).json({ error: "Failed to send message" });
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
      const { content, category, userId } = req.body;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const [memory] = await db.insert(memories).values({ userId, content, category: category || "general" }).returning();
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

  // MCP Servers API
  app.get("/api/mcp-servers", async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId as string;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const servers = await db.select().from(mcpServers)
        .where(eq(mcpServers.userId, userId))
        .orderBy(mcpServers.name);
      res.json(servers);
    } catch (error) {
      console.error("Error fetching MCP servers:", error);
      res.status(500).json({ error: "Failed to fetch MCP servers" });
    }
  });

  app.post("/api/mcp-servers", async (req: Request, res: Response) => {
    try {
      const { userId, name, url, description, enabled } = req.body;
      if (!userId || !name || !url) {
        return res.status(400).json({ error: "userId, name, and url required" });
      }
      const [server] = await db.insert(mcpServers).values({ 
        userId, 
        name, 
        url, 
        description, 
        enabled: enabled ?? true 
      }).returning();
      res.status(201).json(server);
    } catch (error) {
      console.error("Error creating MCP server:", error);
      res.status(500).json({ error: "Failed to create MCP server" });
    }
  });

  app.patch("/api/mcp-servers/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const { userId, name, url, description, enabled } = req.body;
      const updateData: Record<string, unknown> = { updatedAt: new Date() };
      if (name !== undefined) updateData.name = name;
      if (url !== undefined) updateData.url = url;
      if (description !== undefined) updateData.description = description;
      if (enabled !== undefined) updateData.enabled = enabled;
      
      const conditions = userId 
        ? sql`${mcpServers.id} = ${id} AND ${mcpServers.userId} = ${userId}`
        : eq(mcpServers.id, id);
      const [updated] = await db.update(mcpServers).set(updateData).where(conditions).returning();
      res.json(updated);
    } catch (error) {
      console.error("Error updating MCP server:", error);
      res.status(500).json({ error: "Failed to update MCP server" });
    }
  });

  app.delete("/api/mcp-servers/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id as string);
      const userId = req.query.userId as string;
      const conditions = userId 
        ? sql`${mcpServers.id} = ${id} AND ${mcpServers.userId} = ${userId}`
        : eq(mcpServers.id, id);
      await db.delete(mcpServers).where(conditions);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting MCP server:", error);
      res.status(500).json({ error: "Failed to delete MCP server" });
    }
  });

  app.post("/api/import-chatgpt", async (req: Request, res: Response) => {
    try {
      const { data, extractMemories = true } = req.body;
      
      if (!Array.isArray(data)) {
        return res.status(400).json({ error: "Invalid data format" });
      }

      let importedCount = 0;
      const allUserMessages: string[] = [];

      for (const chat of data) {
        if (!chat.title || !chat.mapping) continue;

        const [conversation] = await db.insert(conversations).values({
          title: chat.title,
          model: "imported"
        }).returning();

        const messageNodes = Object.values(chat.mapping) as Array<{
          message?: {
            author?: { role?: string };
            content?: { parts?: string[] };
            create_time?: number;
          };
        }>;
        
        const sortedMessages = messageNodes
          .filter((node) => node.message?.content?.parts?.[0])
          .sort((a, b) => (a.message?.create_time || 0) - (b.message?.create_time || 0));

        for (const node of sortedMessages) {
          const authorRole = node.message?.author?.role;
          if (authorRole === "system") continue;
          const role = authorRole === "assistant" ? "assistant" : "user";
          const content = node.message?.content?.parts?.join("\n") || "";
          if (content) {
            await db.insert(messages).values({
              conversationId: conversation.id,
              role,
              content
            });
            if (role === "user" && content.length > 10) {
              allUserMessages.push(content);
            }
          }
        }

        importedCount++;
      }

      let extractedMemories: string[] = [];
      if (extractMemories && allUserMessages.length > 0) {
        try {
          const BATCH_SIZE = 500;
          const batches: string[][] = [];
          
          for (let i = 0; i < allUserMessages.length; i += BATCH_SIZE) {
            batches.push(allUserMessages.slice(i, i + BATCH_SIZE));
          }

          const analysisPrompt = (messages: string[]) => `Analyze these user messages from past conversations and extract key facts about this person. Focus on:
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
${messages.join("\n---\n")}`;

          const batchPromises = batches.slice(0, 4).map(async (batch) => {
            try {
              const completion = await openrouter.chat.completions.create({
                model: "x-ai/grok-4-0414",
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
              console.error("Batch analysis failed:", err);
              return [];
            }
          });

          const batchResults = await Promise.all(batchPromises);
          const allFacts = batchResults.flat();
          
          const uniqueFacts = [...new Set(allFacts.filter(f => typeof f === "string" && f.length > 3))];

          for (const fact of uniqueFacts) {
            await db.insert(memories).values({
              content: fact,
              category: "imported_insight",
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
        extractedMemories: extractedMemories.length,
        memories: extractedMemories 
      });
    } catch (error) {
      console.error("Error importing ChatGPT data:", error);
      res.status(500).json({ error: "Failed to import data" });
    }
  });

  // Image generation endpoint using OpenRouter Responses API
  app.post("/api/generate-image", async (req: Request, res: Response) => {
    try {
      const { prompt, model = "google/gemini-2.5-flash-preview-image-generation", aspectRatio = "1:1" } = req.body;

      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      // Use OpenRouter's Responses API for image generation
      const response = await fetch("https://openrouter.ai/api/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          input: prompt,
          modalities: ["text", "image"],
          image_config: {
            aspect_ratio: aspectRatio,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Image generation error:", errorText);
        throw new Error(`Image generation failed: ${response.status}`);
      }

      const data = await response.json() as {
        output?: Array<{
          type: string;
          content?: Array<{ type: string; image_url?: { url: string }; text?: string }>;
        }>;
        choices?: Array<{
          message: {
            content: string | Array<{ type: string; image_url?: { url: string }; text?: string }>;
            images?: Array<{ image_url: { url: string } }>;
          };
        }>;
      };

      let imageUrl = "";
      let textResponse = "";

      // Handle Responses API format
      if (data.output) {
        for (const item of data.output) {
          if (item.content) {
            for (const part of item.content) {
              if (part.type === "image_url" && part.image_url?.url) {
                imageUrl = part.image_url.url;
              } else if (part.type === "text" && part.text) {
                textResponse = part.text;
              }
            }
          }
        }
      }
      
      // Handle chat completions format (fallback)
      if (!imageUrl && data.choices) {
        const message = data.choices[0]?.message;
        if (message?.images?.[0]?.image_url?.url) {
          imageUrl = message.images[0].image_url.url;
        }
        const content = message?.content;
        if (Array.isArray(content)) {
          for (const part of content) {
            if (part.type === "image_url" && part.image_url?.url) {
              imageUrl = part.image_url.url;
            } else if (part.type === "text" && part.text) {
              textResponse = part.text;
            }
          }
        } else if (typeof content === "string") {
          if (content.startsWith("data:image")) {
            imageUrl = content;
          } else {
            textResponse = content;
          }
        }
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
      { id: "google/gemini-2.5-flash-preview-image-generation", name: "Gemini 2.5 Flash Image", provider: "Google", description: "Fast, high-quality image generation" },
      { id: "black-forest-labs/flux-1.1-pro", name: "FLUX 1.1 Pro", provider: "Black Forest Labs", description: "High-quality artistic images" },
      { id: "black-forest-labs/flux-schnell", name: "FLUX Schnell", provider: "Black Forest Labs", description: "Fast image generation" },
      { id: "openai/gpt-image-1", name: "GPT Image 1", provider: "OpenAI", description: "OpenAI's latest image model" },
      { id: "bytedance/seedream-4.5", name: "Seedream 4.5", provider: "ByteDance", description: "Enhanced editing and portraits" },
      { id: "stability/stable-diffusion-3", name: "Stable Diffusion 3", provider: "Stability AI", description: "Open-source image generation" },
    ];
    res.json(imageModels);
  });

  let cachedModels: Array<{ id: string; name: string; provider: string; contextLength?: number; pricing?: { prompt: number; completion: number }; supportsImages?: boolean }> | null = null;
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
          "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`,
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
        
        return {
          id: model.id,
          name: model.name || model.id.split("/").pop() || model.id,
          provider: providerFormatted,
          contextLength: model.context_length,
          pricing: model.pricing ? {
            prompt: parseFloat(model.pricing.prompt) * 1000000,
            completion: parseFloat(model.pricing.completion) * 1000000,
          } : undefined,
        };
      });
      
      cachedModels.sort((a, b) => a.name.localeCompare(b.name));
      modelsCacheTime = now;
      
      res.json(cachedModels);
    } catch (error) {
      console.error("Error fetching models from OpenRouter:", error);
      const fallbackModels = [
        { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B", provider: "Meta" },
        { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet", provider: "Anthropic" },
        { id: "openai/gpt-4o", name: "GPT-4o", provider: "OpenAI" },
        { id: "openai/gpt-4o-mini", name: "GPT-4o Mini", provider: "OpenAI" },
        { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash", provider: "Google" },
        { id: "mistralai/mistral-large-2411", name: "Mistral Large", provider: "Mistral" },
        { id: "deepseek/deepseek-chat", name: "DeepSeek Chat", provider: "DeepSeek" },
        { id: "qwen/qwen-2.5-72b-instruct", name: "Qwen 2.5 72B", provider: "Alibaba" },
      ];
      res.json(fallbackModels);
    }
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

  app.post("/api/mcp-setup-assist", async (req: Request, res: Response) => {
    try {
      const { query, history = [] } = req.body;

      if (!query) {
        return res.status(400).json({ error: "Query is required" });
      }

      const searchQuery = `MCP server ${query} model context protocol setup configuration`;
      const searchData = await searchAndScrape(searchQuery, 3, 2);
      const context = searchData.results.length > 0 ? buildSearchContext(searchData) : "";

      const mcpServerDatabase = `
Known MCP Servers and their configurations:
- Filesystem Server: Access local files. URL: npx -y @anthropics/mcp-filesystem-server (run locally)
- GitHub Server: Access GitHub repos. URL: npx -y @anthropics/mcp-github (needs GITHUB_TOKEN)
- Brave Search: Web search. URL: npx -y @anthropics/mcp-brave-search (needs BRAVE_API_KEY)
- Puppeteer: Browser automation. URL: npx -y @anthropics/mcp-puppeteer
- SQLite: Query databases. URL: npx -y @anthropics/mcp-sqlite
- Memory: Knowledge graph. URL: npx -y @anthropics/mcp-memory
- Postgres: PostgreSQL access. URL: npx -y @anthropics/mcp-postgres (needs DATABASE_URL)
- Slack: Slack integration. URL: npx -y @anthropics/mcp-slack (needs SLACK_TOKEN)
- Google Drive: Drive access. URL: npx -y @anthropics/mcp-google-drive
- Fetch: HTTP requests. URL: npx -y @anthropics/mcp-fetch

WebSocket URL format for local servers: ws://localhost:PORT/mcp
Default ports: 3001-3010 (increment for each server)`;

      const systemPrompt = `You are an MCP (Model Context Protocol) setup assistant. Help users find and configure MCP servers for their needs.

${mcpServerDatabase}

${context ? `Web search results:\n${context}` : ""}

When suggesting a server, provide a JSON object with this structure:
{"name": "Server Name", "url": "ws://localhost:PORT/mcp", "description": "What it does"}

Keep responses short and helpful. Focus on practical setup steps.
If the user describes a capability they need, suggest the most appropriate MCP server.
Always include realistic WebSocket URLs for local servers.`;

      const messages = [
        { role: "system" as const, content: systemPrompt },
        ...history.map((m: { role: string; content: string }) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user" as const, content: query },
      ];

      const completion = await openrouter.chat.completions.create({
        model: "meta-llama/llama-3.3-70b-instruct",
        messages,
        max_tokens: 500,
      });

      const response = completion.choices[0]?.message?.content || "I couldn't help with that.";

      const jsonMatch = response.match(/\{[^}]*"name"[^}]*"url"[^}]*"description"[^}]*\}/);
      let suggestedServer = null;

      if (jsonMatch) {
        try {
          suggestedServer = JSON.parse(jsonMatch[0]);
        } catch {
        }
      }

      const cleanMessage = response.replace(/\{[^}]*"name"[^}]*"url"[^}]*"description"[^}]*\}/g, "").trim();

      res.json({
        message: cleanMessage || response,
        suggestedServer,
        searchedSources: searchData.results.length,
      });
    } catch (error) {
      console.error("MCP setup assist error:", error);
      res.status(500).json({ error: "Failed to assist with MCP setup" });
    }
  });

  app.post("/api/mcp-test-connection", async (req: Request, res: Response) => {
    try {
      const { url } = req.body;

      if (!url) {
        return res.status(400).json({ success: false, error: "URL is required" });
      }

      const WebSocket = (await import("ws")).default;
      
      const testConnection = (): Promise<{ success: boolean; tools?: string[]; error?: string }> => {
        return new Promise((resolve) => {
          const timeout = setTimeout(() => {
            resolve({ success: false, error: "Connection timeout (10s)" });
          }, 10000);

          try {
            const ws = new WebSocket(url);
            
            ws.on("open", () => {
              const initRequest = {
                jsonrpc: "2.0",
                id: 1,
                method: "initialize",
                params: {
                  protocolVersion: "2024-11-05",
                  capabilities: {},
                  clientInfo: { name: "TestClient", version: "1.0" },
                },
              };
              ws.send(JSON.stringify(initRequest));
            });

            ws.on("message", (data: Buffer) => {
              try {
                const response = JSON.parse(data.toString());
                if (response.id === 1 && response.result) {
                  const toolsRequest = {
                    jsonrpc: "2.0",
                    id: 2,
                    method: "tools/list",
                    params: {},
                  };
                  ws.send(JSON.stringify(toolsRequest));
                } else if (response.id === 2) {
                  clearTimeout(timeout);
                  const tools = (response.result?.tools || []).map((t: { name: string }) => t.name);
                  ws.close();
                  resolve({ success: true, tools });
                }
              } catch {
              }
            });

            ws.on("error", (err: Error) => {
              clearTimeout(timeout);
              resolve({ success: false, error: err.message });
            });

            ws.on("close", () => {
            });
          } catch (err) {
            clearTimeout(timeout);
            resolve({ success: false, error: String(err) });
          }
        });
      };

      const result = await testConnection();
      res.json(result);
    } catch (error) {
      console.error("MCP test connection error:", error);
      res.status(500).json({ success: false, error: "Failed to test connection" });
    }
  });

  // ============ CREDITS & SUBSCRIPTION ENDPOINTS ============

  // Get or create user credits by visitor ID
  app.get("/api/credits/:visitorId", async (req: Request, res: Response) => {
    try {
      const { visitorId } = req.params;
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free",
        }).returning();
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
      
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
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
        .where(eq(userCredits.visitorId, visitorId));
      
      // Log transaction
      await db.insert(creditTransactions).values({
        visitorId,
        amount: (-creditsNeeded).toString(),
        action,
        model: modelId,
        description: `Used ${modelPrice.modelName}`,
      });
      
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
        .where(eq(creditTransactions.visitorId, visitorId))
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

      // Check user has Creator subscription
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const tier = SUBSCRIPTION_TIERS.find(t => t.name === user.subscriptionTier);
      if (!tier?.hasVideoAccess) {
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

      // Start video generation with Google Gemini API
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/veo-3.1-generate-preview:generateVideos?key=${process.env.GOOGLE_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: { text: prompt },
            config: {
              aspectRatio,
              durationSeconds: duration,
              generateAudio: true,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error("Veo API error:", error);
        return res.status(500).json({ error: "Video generation failed" });
      }

      const data = await response.json();
      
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
  app.get("/api/video-status/:operationName", async (req: Request, res: Response) => {
    try {
      const { operationName } = req.params;
      
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${operationName}?key=${process.env.GOOGLE_API_KEY}`
      );
      
      if (!response.ok) {
        return res.status(500).json({ error: "Failed to check status" });
      }
      
      const data = await response.json();
      
      if (data.done) {
        // Video is ready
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
    } catch (error) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: "Failed to create checkout session" });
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
      
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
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
    } catch (error) {
      console.error("Error creating credits checkout:", error);
      res.status(500).json({ error: "Failed to create checkout session" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
