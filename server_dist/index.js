var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/resendClient.ts
var resendClient_exports = {};
__export(resendClient_exports, {
  getUncachableResendClient: () => getUncachableResendClient,
  sendPasswordResetEmail: () => sendPasswordResetEmail
});
import { Resend } from "resend";
async function getCredentials2() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY ? "repl " + process.env.REPL_IDENTITY : process.env.WEB_REPL_RENEWAL ? "depl " + process.env.WEB_REPL_RENEWAL : null;
  if (!xReplitToken) {
    throw new Error("X_REPLIT_TOKEN not found for repl/depl");
  }
  connectionSettings2 = await fetch(
    "https://" + hostname + "/api/v2/connection?include_secrets=true&connector_names=resend",
    {
      headers: {
        "Accept": "application/json",
        "X_REPLIT_TOKEN": xReplitToken
      }
    }
  ).then((res) => res.json()).then((data) => data.items?.[0]);
  if (!connectionSettings2 || !connectionSettings2.settings.api_key) {
    throw new Error("Resend not connected");
  }
  return { apiKey: connectionSettings2.settings.api_key, fromEmail: connectionSettings2.settings.from_email };
}
async function getUncachableResendClient() {
  const { apiKey, fromEmail } = await getCredentials2();
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}
async function sendPasswordResetEmail(toEmail, resetToken) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    const appUrl = process.env.APP_URL || "https://axyl.app";
    const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;
    const result = await client.emails.send({
      from: "Axyl <noreply@watchfuleye.us>",
      to: toEmail,
      subject: "Reset your Axyl password",
      text: `Reset your Axyl password

You requested a password reset. Click the link below to set a new password:

${resetUrl}

This link expires in 1 hour.

If you didn't request this, you can ignore this email.

- Axyl`
    });
    console.log("Password reset email sent:", result);
    return { success: true };
  } catch (error) {
    console.error("Failed to send password reset email:", error);
    return { success: false, error };
  }
}
var connectionSettings2;
var init_resendClient = __esm({
  "server/resendClient.ts"() {
    "use strict";
  }
});

// server/index.ts
import express from "express";

// server/routes.ts
import { createServer } from "node:http";
import OpenAI from "openai";
import { randomBytes, createHash } from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";

// server/db.ts
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

// shared/schema.ts
var schema_exports = {};
__export(schema_exports, {
  conversations: () => conversations,
  creditTransactions: () => creditTransactions,
  insertConversationSchema: () => insertConversationSchema,
  insertCreditTransactionSchema: () => insertCreditTransactionSchema,
  insertMcpServerSchema: () => insertMcpServerSchema,
  insertMemorySchema: () => insertMemorySchema,
  insertMessageSchema: () => insertMessageSchema,
  insertModelPricingSchema: () => insertModelPricingSchema,
  insertSubscriptionTierSchema: () => insertSubscriptionTierSchema,
  insertUserCreditsSchema: () => insertUserCreditsSchema,
  insertUserSchema: () => insertUserSchema,
  mcpServers: () => mcpServers,
  memories: () => memories,
  messages: () => messages,
  modelPricing: () => modelPricing,
  passwordResetTokens: () => passwordResetTokens,
  subscriptionTiers: () => subscriptionTiers,
  userCredits: () => userCredits,
  users: () => users
});
import { sql } from "drizzle-orm";
import { pgTable, serial, text, varchar, integer, timestamp, boolean, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
var users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  email: text("email").unique(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var insertUserSchema = createInsertSchema(users).pick({
  username: true,
  email: true,
  password: true
});
var conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  model: text("model").default("meta-llama/llama-3.3-70b-instruct"),
  isPinned: boolean("is_pinned").default(false),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  attachments: text("attachments"),
  // JSON array of {url, name, type, size}
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var memories = pgTable("memories", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  category: text("category").default("general"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var mcpServers = pgTable("mcp_servers", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  description: text("description"),
  enabled: boolean("enabled").default(true),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
var insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true
});
var insertMemorySchema = createInsertSchema(memories).omit({
  id: true,
  createdAt: true
});
var insertMcpServerSchema = createInsertSchema(mcpServers).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
var subscriptionTiers = pgTable("subscription_tiers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  // free, pro, power, creator
  displayName: text("display_name").notNull(),
  priceMonthly: numeric("price_monthly", { precision: 10, scale: 2 }).notNull(),
  creditsMonthly: integer("credits_monthly").notNull(),
  features: text("features").notNull(),
  // JSON string of features
  hasVideoAccess: boolean("has_video_access").default(false),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var userCredits = pgTable("user_credits", {
  id: serial("id").primaryKey(),
  visitorId: text("visitor_id").notNull().unique(),
  // Device/browser fingerprint for anonymous users
  credits: numeric("credits", { precision: 10, scale: 2 }).default("50").notNull(),
  // Start with 50 free credits
  subscriptionTier: text("subscription_tier").default("free").notNull(),
  subscriptionExpiresAt: timestamp("subscription_expires_at"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var creditTransactions = pgTable("credit_transactions", {
  id: serial("id").primaryKey(),
  visitorId: text("visitor_id").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  // Negative for usage, positive for purchase/refresh
  action: text("action").notNull(),
  // chat, image, video, subscription_refresh, purchase
  model: text("model"),
  // Which model was used
  description: text("description"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var modelPricing = pgTable("model_pricing", {
  id: serial("id").primaryKey(),
  modelId: text("model_id").notNull().unique(),
  modelName: text("model_name").notNull(),
  category: text("category").notNull(),
  // chat, image, video
  creditsPerUse: numeric("credits_per_use", { precision: 10, scale: 4 }).notNull(),
  apiCostPerUse: numeric("api_cost_per_use", { precision: 10, scale: 6 }).notNull(),
  // Our actual cost
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull()
});
var insertSubscriptionTierSchema = createInsertSchema(subscriptionTiers).omit({ id: true, createdAt: true });
var insertUserCreditsSchema = createInsertSchema(userCredits).omit({ id: true, createdAt: true, updatedAt: true });
var insertCreditTransactionSchema = createInsertSchema(creditTransactions).omit({ id: true, createdAt: true });
var insertModelPricingSchema = createInsertSchema(modelPricing).omit({ id: true, createdAt: true });

// server/db.ts
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not set");
}
var pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
var db = drizzle(pool, { schema: schema_exports });

// server/routes.ts
import { eq, desc, sql as sql3, inArray } from "drizzle-orm";

// server/webSearch.ts
import * as cheerio from "cheerio";
var SEARXNG_INSTANCES = [
  "https://search.sapti.me",
  "https://searx.be",
  "https://search.bus-hit.me",
  "https://searx.tiekoetter.com",
  "https://search.ononoki.org"
];
function delay(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}
async function tryInstance(instance, query, maxResults) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8e3);
    const params = new URLSearchParams({
      q: query,
      format: "json",
      categories: "general"
    });
    const response = await fetch(`${instance}/search?${params}`, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatAgent/1.0)",
        "Accept": "application/json"
      }
    });
    clearTimeout(timeout);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data.results || data.results.length === 0) {
      return null;
    }
    return data.results.slice(0, maxResults).map((result) => ({
      title: result.title || "",
      url: result.url || "",
      snippet: result.content || ""
    }));
  } catch (error) {
    console.error(`SearXNG instance ${instance} failed:`, error instanceof Error ? error.message : String(error));
    return null;
  }
}
async function webSearch(query, maxResults = 5, retries = 2) {
  const customInstance = process.env.SEARXNG_URL;
  if (customInstance) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await delay(1e3 * attempt);
      const results = await tryInstance(customInstance, query, maxResults);
      if (results && results.length > 0) return results;
    }
  }
  for (const instance of SEARXNG_INSTANCES) {
    const results = await tryInstance(instance, query, maxResults);
    if (results && results.length > 0) {
      console.log(`SearXNG search successful via ${instance}`);
      return results;
    }
    await delay(500);
  }
  console.error("All SearXNG instances failed");
  return [];
}
async function scrapePage(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1e4);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatAgent/1.0; +https://chat.app)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    clearTimeout(timeout);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return null;
    }
    const html = await response.text();
    const $ = cheerio.load(html);
    $("script, style, nav, header, footer, aside, iframe, noscript").remove();
    $("[class*='nav'], [class*='menu'], [class*='sidebar'], [class*='footer'], [class*='header'], [class*='ad'], [class*='cookie']").remove();
    $("[id*='nav'], [id*='menu'], [id*='sidebar'], [id*='footer'], [id*='header'], [id*='ad'], [id*='cookie']").remove();
    const title = $("title").text().trim() || $("h1").first().text().trim() || "Untitled";
    const mainContent = $("main, article, [role='main'], .content, .post, .article, #content, #main").first();
    let textContent = "";
    if (mainContent.length) {
      textContent = mainContent.text();
    } else {
      textContent = $("body").text();
    }
    textContent = textContent.replace(/\s+/g, " ").replace(/\n\s*\n/g, "\n").trim().slice(0, 15e3);
    const wordCount = textContent.split(/\s+/).length;
    return {
      url,
      title,
      content: textContent,
      wordCount
    };
  } catch (error) {
    console.error(`Failed to scrape ${url}:`, error);
    return null;
  }
}
async function searchAndScrape(query, maxResults = 5, maxScrape = 3) {
  const results = await webSearch(query, maxResults);
  const scrapePromises = results.slice(0, maxScrape).map((result) => scrapePage(result.url));
  const scrapedPages = await Promise.all(scrapePromises);
  const scrapedContent = scrapedPages.filter((page) => page !== null);
  return {
    query,
    results,
    scrapedContent
  };
}
function buildSearchContext(response) {
  let context = `## Web Search Results for: "${response.query}"

`;
  if (response.results.length === 0) {
    return context + "No results found.\n";
  }
  context += "### Search Results:\n";
  response.results.forEach((result, i) => {
    context += `${i + 1}. **${result.title}**
   ${result.url}
   ${result.snippet}

`;
  });
  if (response.scrapedContent && response.scrapedContent.length > 0) {
    context += "\n### Extracted Content:\n\n";
    response.scrapedContent.forEach((page) => {
      context += `---
**Source: ${page.title}** (${page.url})
`;
      context += `${page.content.slice(0, 4e3)}

`;
    });
  }
  return context;
}

// server/pricing.ts
var MARGIN = 0.4;
var COST_RATIO = 1 - MARGIN;
var CHAT_MODELS = [
  // Free/cheap models
  { modelId: "meta-llama/llama-3.3-70b-instruct", modelName: "Llama 3.3 70B", category: "chat", apiCostPerUse: 1e-3, creditsPerUse: 0.2, provider: "Meta" },
  { modelId: "google/gemini-2.0-flash-001", modelName: "Gemini 2.0 Flash", category: "chat", apiCostPerUse: 5e-4, creditsPerUse: 0.1, provider: "Google" },
  { modelId: "deepseek/deepseek-chat-v3-0324", modelName: "DeepSeek V3", category: "chat", apiCostPerUse: 3e-4, creditsPerUse: 0.1, provider: "DeepSeek" },
  // Mid-tier models
  { modelId: "anthropic/claude-3.5-sonnet", modelName: "Claude 3.5 Sonnet", category: "chat", apiCostPerUse: 6e-3, creditsPerUse: 1, provider: "Anthropic" },
  { modelId: "openai/gpt-4o", modelName: "GPT-4o", category: "chat", apiCostPerUse: 5e-3, creditsPerUse: 0.9, provider: "OpenAI" },
  { modelId: "openai/gpt-4o-mini", modelName: "GPT-4o Mini", category: "chat", apiCostPerUse: 3e-4, creditsPerUse: 0.1, provider: "OpenAI" },
  // Premium models
  { modelId: "anthropic/claude-3.5-opus", modelName: "Claude 3.5 Opus", category: "chat", apiCostPerUse: 0.03, creditsPerUse: 5, provider: "Anthropic" },
  { modelId: "openai/gpt-4-turbo", modelName: "GPT-4 Turbo", category: "chat", apiCostPerUse: 0.02, creditsPerUse: 3.5, provider: "OpenAI" },
  { modelId: "openai/o1", modelName: "o1 Reasoning", category: "chat", apiCostPerUse: 0.03, creditsPerUse: 5, provider: "OpenAI" }
];
var IMAGE_MODELS = [
  // Budget options
  { modelId: "black-forest-labs/flux-schnell", modelName: "FLUX Schnell", category: "image", apiCostPerUse: 3e-3, creditsPerUse: 0.5, provider: "Black Forest Labs" },
  { modelId: "bytedance/seedream-4.5", modelName: "Seedream 4.5", category: "image", apiCostPerUse: 0.04, creditsPerUse: 7, provider: "ByteDance" },
  // Mid-tier
  { modelId: "black-forest-labs/flux-2-flex", modelName: "FLUX 2 Flex", category: "image", apiCostPerUse: 0.03, creditsPerUse: 5, provider: "Black Forest Labs" },
  { modelId: "google/gemini-2.5-flash-preview-image", modelName: "Nano Banana (Gemini)", category: "image", apiCostPerUse: 0.02, creditsPerUse: 3.5, provider: "Google" },
  // Premium
  { modelId: "black-forest-labs/flux-2-max", modelName: "FLUX 2 Max", category: "image", apiCostPerUse: 0.07, creditsPerUse: 12, provider: "Black Forest Labs" },
  { modelId: "openai/gpt-5-image", modelName: "GPT-5 Image", category: "image", apiCostPerUse: 0.08, creditsPerUse: 14, provider: "OpenAI" },
  { modelId: "google/gemini-3-pro-image", modelName: "Nano Banana Pro", category: "image", apiCostPerUse: 0.06, creditsPerUse: 10, provider: "Google" }
];
var VIDEO_MODELS = [
  { modelId: "google/veo-3.1-fast", modelName: "Veo 3.1 Fast", category: "video", apiCostPerUse: 3.2, creditsPerUse: 55, provider: "Google" },
  // ~$0.40/sec * 8 sec
  { modelId: "google/veo-3.1", modelName: "Veo 3.1", category: "video", apiCostPerUse: 6, creditsPerUse: 100, provider: "Google" }
  // ~$0.75/sec * 8 sec
];
var SUBSCRIPTION_TIERS = [
  {
    name: "free",
    displayName: "Free",
    priceMonthly: 0,
    creditsMonthly: 50,
    features: ["50 credits/month", "Access to all chat models", "Basic image generation", "Web search"],
    hasVideoAccess: false
  },
  {
    name: "pro",
    displayName: "Pro",
    priceMonthly: 9.99,
    creditsMonthly: 1e3,
    features: ["1,000 credits/month", "All chat models", "All image models", "Priority support", "Memory system"],
    hasVideoAccess: false
  },
  {
    name: "power",
    displayName: "Power",
    priceMonthly: 19.99,
    creditsMonthly: 3e3,
    features: ["3,000 credits/month", "Everything in Pro", "MCP server support", "Unlimited conversations"],
    hasVideoAccess: false
  },
  {
    name: "creator",
    displayName: "Creator",
    priceMonthly: 49.99,
    creditsMonthly: 1e4,
    features: ["10,000 credits/month", "Everything in Power", "Video generation (Veo 3.1)", "Commercial use license"],
    hasVideoAccess: true
  }
];
var CREDIT_PACKS = [
  { credits: 100, price: 1.99, label: "100 Credits" },
  { credits: 500, price: 7.99, label: "500 Credits" },
  { credits: 1e3, price: 12.99, label: "1,000 Credits" },
  { credits: 5e3, price: 49.99, label: "5,000 Credits" }
];
function getModelPrice(modelId) {
  return [...CHAT_MODELS, ...IMAGE_MODELS, ...VIDEO_MODELS].find((m) => m.modelId === modelId);
}

// server/stripeService.ts
import { sql as sql2 } from "drizzle-orm";

// server/stripeClient.ts
import Stripe from "stripe";
var connectionSettings;
async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY ? "repl " + process.env.REPL_IDENTITY : process.env.WEB_REPL_RENEWAL ? "depl " + process.env.WEB_REPL_RENEWAL : null;
  if (!xReplitToken) {
    throw new Error("X_REPLIT_TOKEN not found for repl/depl");
  }
  const connectorName = "stripe";
  const isProduction = process.env.REPLIT_DEPLOYMENT === "1";
  const targetEnvironment = isProduction ? "production" : "development";
  const url = new URL(`https://${hostname}/api/v2/connection`);
  url.searchParams.set("include_secrets", "true");
  url.searchParams.set("connector_names", connectorName);
  url.searchParams.set("environment", targetEnvironment);
  const response = await fetch(url.toString(), {
    headers: {
      "Accept": "application/json",
      "X_REPLIT_TOKEN": xReplitToken
    }
  });
  const data = await response.json();
  connectionSettings = data.items?.[0];
  if (!connectionSettings || (!connectionSettings.settings.publishable || !connectionSettings.settings.secret)) {
    throw new Error(`Stripe ${targetEnvironment} connection not found`);
  }
  return {
    publishableKey: connectionSettings.settings.publishable,
    secretKey: connectionSettings.settings.secret
  };
}
async function getUncachableStripeClient() {
  const { secretKey } = await getCredentials();
  return new Stripe(secretKey, {
    apiVersion: "2025-08-27.basil"
  });
}
async function getStripePublishableKey() {
  const { publishableKey } = await getCredentials();
  return publishableKey;
}
async function getStripeSecretKey() {
  const { secretKey } = await getCredentials();
  return secretKey;
}
var stripeSync = null;
async function getStripeSync() {
  if (!stripeSync) {
    const { StripeSync } = await import("stripe-replit-sync");
    const secretKey = await getStripeSecretKey();
    stripeSync = new StripeSync({
      poolConfig: {
        connectionString: process.env.DATABASE_URL,
        max: 2
      },
      stripeSecretKey: secretKey
    });
  }
  return stripeSync;
}

// server/stripeService.ts
var StripeService = class {
  async createCustomer(email, visitorId) {
    const stripe = await getUncachableStripeClient();
    return await stripe.customers.create({
      email,
      metadata: { visitorId }
    });
  }
  async createCheckoutSession(customerId, priceId, successUrl, cancelUrl, mode = "subscription") {
    const stripe = await getUncachableStripeClient();
    return await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      mode,
      success_url: successUrl,
      cancel_url: cancelUrl
    });
  }
  async createCustomerPortalSession(customerId, returnUrl) {
    const stripe = await getUncachableStripeClient();
    return await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl
    });
  }
  async getProduct(productId) {
    const result = await db.execute(
      sql2`SELECT * FROM stripe.products WHERE id = ${productId}`
    );
    return result.rows[0] || null;
  }
  async listProducts(active = true) {
    const result = await db.execute(
      sql2`SELECT * FROM stripe.products WHERE active = ${active}`
    );
    return result.rows;
  }
  async listProductsWithPrices(active = true) {
    const result = await db.execute(
      sql2`
        SELECT 
          p.id as product_id,
          p.name as product_name,
          p.description as product_description,
          p.active as product_active,
          p.metadata as product_metadata,
          pr.id as price_id,
          pr.unit_amount,
          pr.currency,
          pr.recurring,
          pr.active as price_active
        FROM stripe.products p
        LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
        WHERE p.active = ${active}
        ORDER BY p.id, pr.unit_amount
      `
    );
    return result.rows;
  }
  async getPrice(priceId) {
    const result = await db.execute(
      sql2`SELECT * FROM stripe.prices WHERE id = ${priceId}`
    );
    return result.rows[0] || null;
  }
  async getSubscription(subscriptionId) {
    const result = await db.execute(
      sql2`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }
  async getCustomerSubscriptions(customerId) {
    const result = await db.execute(
      sql2`SELECT * FROM stripe.subscriptions WHERE customer = ${customerId} ORDER BY created DESC`
    );
    return result.rows;
  }
};
var stripeService = new StripeService();

// server/routes.ts
var uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
var storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  }
});
var upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024,
    // 100MB max
    files: 10
    // Max 10 files at once
  }
});
function hashPassword(password) {
  return createHash("sha256").update(password).digest("hex");
}
function generateToken() {
  return randomBytes(32).toString("hex");
}
var openrouter = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENROUTER_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY
});
async function deductCredits(userId, modelId, action) {
  try {
    const modelPrice = getModelPrice(modelId);
    const creditsToDeduct = modelPrice?.creditsPerUse || (action === "chat" ? 0.2 : action === "image" ? 5 : 50);
    const [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
    if (!userCredit) {
      await db.insert(userCredits).values({
        visitorId: userId,
        credits: "50",
        subscriptionTier: "free"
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
    await db.update(userCredits).set({ credits: newCredits, updatedAt: /* @__PURE__ */ new Date() }).where(eq(userCredits.visitorId, userId));
    await db.insert(creditTransactions).values({
      visitorId: userId,
      amount: (-creditsToDeduct).toString(),
      action,
      model: modelId,
      description: `${action} generation using ${modelPrice?.modelName || modelId}`
    });
    return { success: true, creditsUsed: creditsToDeduct };
  } catch (error) {
    console.error("Credit deduction error:", error);
    return { success: false, error: "failed to process credits" };
  }
}
async function registerRoutes(app2) {
  app2.post("/api/auth/register", async (req, res) => {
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
        password: hashedPassword
      }).returning();
      await db.insert(userCredits).values({
        visitorId: user.id,
        credits: "50",
        subscriptionTier: "free"
      });
      res.status(201).json({
        user: { id: user.id, username: user.username, email: user.email }
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ error: "registration failed" });
    }
  });
  app2.post("/api/auth/login", async (req, res) => {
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
  app2.post("/api/auth/forgot-password", async (req, res) => {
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
      const expiresAt = new Date(Date.now() + 60 * 60 * 1e3);
      await db.insert(passwordResetTokens).values({
        userId: user.id,
        token,
        expiresAt
      });
      const { sendPasswordResetEmail: sendPasswordResetEmail2 } = await Promise.resolve().then(() => (init_resendClient(), resendClient_exports));
      const emailResult = await sendPasswordResetEmail2(email, token);
      if (!emailResult.success) {
        console.log(`Password reset token for ${email}: ${token}`);
      }
      res.json({ message: "if email exists, reset link sent" });
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({ error: "request failed" });
    }
  });
  app2.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = req.body;
      if (!token || !password) {
        return res.status(400).json({ error: "token and password required" });
      }
      const [resetToken] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.token, token));
      if (!resetToken) {
        return res.status(400).json({ error: "invalid or expired token" });
      }
      if (resetToken.usedAt || /* @__PURE__ */ new Date() > resetToken.expiresAt) {
        return res.status(400).json({ error: "token expired" });
      }
      const hashedPassword = hashPassword(password);
      await db.update(users).set({ password: hashedPassword }).where(eq(users.id, resetToken.userId));
      await db.update(passwordResetTokens).set({ usedAt: /* @__PURE__ */ new Date() }).where(eq(passwordResetTokens.id, resetToken.id));
      res.json({ message: "password updated" });
    } catch (error) {
      console.error("Reset password error:", error);
      res.status(500).json({ error: "reset failed" });
    }
  });
  app2.get("/api/user/:userId/credits", async (req, res) => {
    try {
      const { userId } = req.params;
      let [userCredit] = await db.select().from(userCredits).where(eq(userCredits.visitorId, userId));
      if (!userCredit) {
        [userCredit] = await db.insert(userCredits).values({
          visitorId: userId,
          credits: "50",
          subscriptionTier: "free"
        }).returning();
      }
      res.json({
        credits: userCredit.credits,
        subscriptionTier: userCredit.subscriptionTier,
        subscriptionExpiresAt: userCredit.subscriptionExpiresAt
      });
    } catch (error) {
      console.error("Error fetching credits:", error);
      res.status(500).json({ error: "failed to fetch credits" });
    }
  });
  app2.post("/api/upload", upload.array("files", 10), async (req, res) => {
    try {
      const files = req.files;
      if (!files || files.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }
      const uploadedFiles = files.map((file) => ({
        url: `/uploads/${file.filename}`,
        name: file.originalname,
        type: file.mimetype,
        size: file.size
      }));
      res.json({ files: uploadedFiles });
    } catch (error) {
      console.error("File upload error:", error);
      res.status(500).json({ error: "Failed to upload files" });
    }
  });
  app2.get("/api/conversations", async (req, res) => {
    try {
      const userId = req.query.userId;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const allConversations = await db.select().from(conversations).where(eq(conversations.userId, userId)).orderBy(desc(conversations.updatedAt));
      res.json(allConversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });
  app2.get("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.query.userId;
      const conditions = userId ? sql3`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}` : eq(conversations.id, id);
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
  app2.post("/api/conversations", async (req, res) => {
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
  app2.patch("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { title, isPinned, model, userId } = req.body;
      const updateData = { updatedAt: /* @__PURE__ */ new Date() };
      if (title !== void 0) updateData.title = title;
      if (isPinned !== void 0) updateData.isPinned = isPinned;
      if (model !== void 0) updateData.model = model;
      const conditions = userId ? sql3`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}` : eq(conversations.id, id);
      const [updated] = await db.update(conversations).set(updateData).where(conditions).returning();
      res.json(updated);
    } catch (error) {
      console.error("Error updating conversation:", error);
      res.status(500).json({ error: "Failed to update conversation" });
    }
  });
  app2.delete("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.query.userId;
      const conditions = userId ? sql3`${conversations.id} = ${id} AND ${conversations.userId} = ${userId}` : eq(conversations.id, id);
      await db.delete(messages).where(eq(messages.conversationId, id));
      await db.delete(conversations).where(conditions);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });
  app2.post("/api/conversations/:id/summarize", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { model = "meta-llama/llama-3.3-70b-instruct", keepRecentCount = 6 } = req.body;
      const allMessages = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
      if (allMessages.length <= keepRecentCount + 2) {
        return res.json({
          success: true,
          message: "Conversation too short to summarize",
          messageCount: allMessages.length
        });
      }
      const messagesToSummarize = allMessages.slice(0, -keepRecentCount);
      const recentMessages = allMessages.slice(-keepRecentCount);
      const summaryContent = messagesToSummarize.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n\n");
      const summaryResponse = await openai.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: "You are a conversation summarizer. Create a concise but comprehensive summary of the following conversation. Include key topics, decisions, and important details. Format as a brief narrative."
          },
          {
            role: "user",
            content: `Summarize this conversation:

${summaryContent}`
          }
        ],
        max_tokens: 1024
      });
      const summary = summaryResponse.choices[0]?.message?.content || "Unable to generate summary.";
      const messageIdsToDelete = messagesToSummarize.map((m) => m.id);
      await db.delete(messages).where(inArray(messages.id, messageIdsToDelete));
      await db.insert(messages).values({
        conversationId,
        role: "assistant",
        content: `**Conversation Summary:**

${summary}

---
*${messagesToSummarize.length} earlier messages were summarized to save context space.*`
      });
      const updatedMessages = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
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
  app2.post("/api/conversations/:id/messages", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { content, model = "meta-llama/llama-3.3-70b-instruct", imageModel, webSearchEnabled, chainOfThought = true, userId, attachments } = req.body;
      if (userId) {
        const actionType2 = imageModel ? "image" : "chat";
        const modelToCharge = imageModel || model;
        const creditResult = await deductCredits(userId, modelToCharge, actionType2);
        if (!creditResult.success) {
          return res.status(402).json({ error: creditResult.error || "insufficient credits" });
        }
      }
      await db.insert(messages).values({ conversationId, role: "user", content, attachments });
      await db.update(conversations).set({ updatedAt: /* @__PURE__ */ new Date() }).where(eq(conversations.id, conversationId));
      const allMessages = await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
      const chatMessages = allMessages.map((m) => ({
        role: m.role,
        content: m.content
      }));
      let fullResponse = "";
      let imageUrl = "";
      let actionType = "text";
      let sources = [];
      const progressSteps = [];
      const lowerContent = content.toLowerCase();
      const isImageRequest = /\b(generate|create|make|draw|design|imagine|picture of|image of|photo of|illustration of)\b.*\b(image|picture|photo|illustration|art|artwork|logo|icon|banner|poster)\b/i.test(content) || /\b(image|picture|photo|illustration|art|artwork|logo|icon|banner|poster)\b.*\b(of|showing|with|featuring)\b/i.test(content);
      const needsWebSearch = webSearchEnabled || /\b(search|look up|find|latest|current|today|news|what is|who is|how to|when did|where is)\b/i.test(lowerContent);
      try {
        if (imageModel && isImageRequest) {
          actionType = "image";
          const imageResponse = await fetch("https://openrouter.ai/api/v1/responses", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: imageModel,
              input: content,
              modalities: ["text", "image"]
            })
          });
          if (imageResponse.ok) {
            const data = await imageResponse.json();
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
        } else if (isImageRequest && !imageModel) {
          actionType = "image_offer";
          fullResponse = "I can create an image for you! Please select an image model to use:";
        } else if (needsWebSearch) {
          actionType = "web_search";
          const searchTerms = content.replace(/\b(search|look up|find|what is|who is|how to|when did|where is)\b/gi, "").trim().slice(0, 50);
          progressSteps.push(`searching "${searchTerms}"`);
          const searchData = await searchAndScrape(content, 5, 3);
          if (searchData.results.length > 0) {
            progressSteps.push(`found ${searchData.results.length} sources`);
            for (const result of searchData.results.slice(0, 3)) {
              const siteName = new URL(result.url).hostname.replace("www.", "");
              progressSteps.push(`reading ${siteName}`);
            }
            progressSteps.push("extracting key information");
            const context = buildSearchContext(searchData);
            sources = searchData.results.map((r) => ({ title: r.title, url: r.url }));
            progressSteps.push("synthesizing answer");
            const systemPrompt = `You are a helpful AI assistant. You have access to web search results. Use this information to provide accurate answers. Cite sources when helpful.

Web research:
${context}`;
            const completion = await openrouter.chat.completions.create({
              model,
              messages: [
                { role: "system", content: systemPrompt },
                ...chatMessages
              ],
              max_tokens: 2048
            });
            fullResponse = completion.choices[0]?.message?.content || "";
          } else {
            actionType = "text";
            progressSteps.push("search unavailable, using knowledge");
            const systemPrompt = `You are a helpful AI assistant. Note: Web search is temporarily unavailable due to rate limits. Answer based on your training knowledge, but mention that you cannot access live data.`;
            const completion = await openrouter.chat.completions.create({
              model,
              messages: [
                { role: "system", content: systemPrompt },
                ...chatMessages
              ],
              max_tokens: 2048
            });
            fullResponse = completion.choices[0]?.message?.content || "";
          }
        } else {
          const allMemories = await db.select().from(memories).orderBy(desc(memories.createdAt)).limit(20);
          const memoryContext = allMemories.length > 0 ? `

Things I remember about you:
${allMemories.map((m) => `- ${m.content}`).join("\n")}` : "";
          const topic = content.split(/\s+/).slice(0, 5).join(" ");
          progressSteps.push(`understanding "${topic.slice(0, 30)}"`);
          if (allMemories.length > 0) {
            progressSteps.push("checking what i know about you");
          }
          const isComplex = content.length > 100 || /\b(explain|compare|analyze|why|how does|what if|pros and cons|difference between)\b/i.test(content);
          if (isComplex) {
            progressSteps.push("breaking down the question");
            progressSteps.push("considering different angles");
          }
          const chainOfThoughtInstructions = chainOfThought ? `

IMPORTANT: Show your reasoning process. Structure your response like this:
<thinking>
Your step-by-step reasoning here. Break down the problem, consider different angles, and work through your thought process. Be genuine and show how you're arriving at your answer.
</thinking>

<answer>
Your final, polished response here. This is what the user primarily wants to see.
</answer>` : "";
          progressSteps.push("forming response");
          const systemPrompt = `You are my personal AI assistant. You know me well and remember our conversations.

My capabilities:
- **Web Search**: I automatically search the web for current events, news, prices, weather, etc.
- **Image Generation**: I can create images - just ask me to "generate an image of..." or "draw..."
- **File Analysis**: Attach files and I'll help analyze them
- **300+ AI Models**: Switch models anytime in settings

Memory: When the user tells you to remember something, acknowledge it naturally. The system will save it automatically.
${memoryContext}

Be concise, direct, and helpful. Skip unnecessary pleasantries. You're talking to a friend.${chainOfThoughtInstructions}`;
          const completion = await openrouter.chat.completions.create({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              ...chatMessages
            ],
            max_tokens: 2048
          });
          fullResponse = completion.choices[0]?.message?.content || "";
        }
      } catch (aiError) {
        console.error("AI API error:", aiError);
        fullResponse = "I apologize, but I encountered an error processing your request. Please try again.";
      }
      const rememberPatterns = [
        /remember\s+(?:that\s+)?(?:my\s+)?(.+)/i,
        /don't forget\s+(?:that\s+)?(.+)/i,
        /keep in mind\s+(?:that\s+)?(.+)/i,
        /note\s+(?:that\s+)?(.+)/i
      ];
      for (const pattern of rememberPatterns) {
        const match = content.match(pattern);
        if (match) {
          const memoryContent = match[1].trim().replace(/[.!?]+$/, "");
          if (memoryContent.length > 3) {
            await db.insert(memories).values({ content: memoryContent, category: "user_preference" });
            break;
          }
        }
      }
      const responseContent = imageUrl ? `${fullResponse}

![Generated Image](${imageUrl})` : fullResponse;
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
              { role: "user", content }
            ],
            max_tokens: 20
          });
          const newTitle = titleCompletion.choices[0]?.message?.content?.trim() || content.slice(0, 30);
          await db.update(conversations).set({ title: newTitle }).where(eq(conversations.id, conversationId));
        } catch (e) {
          console.error("Title generation failed:", e);
        }
      }
      const thinkingMatch = fullResponse.match(/<thinking>([\s\S]*?)<\/thinking>/);
      const thinkingContent = thinkingMatch ? thinkingMatch[1].trim() : null;
      if (thinkingContent) {
        const thinkingLines = thinkingContent.split(/[.\n]/).filter((line) => line.trim().length > 10 && line.trim().length < 80);
        thinkingLines.slice(0, 5).forEach((line) => {
          progressSteps.push(line.trim().toLowerCase().replace(/^[-•*]\s*/, ""));
        });
      }
      res.json({
        userMessage: { conversationId, role: "user", content },
        assistantMessage,
        actionType,
        imageUrl,
        sources,
        progressSteps,
        thinking: thinkingContent
      });
    } catch (error) {
      console.error("Error sending message:", error);
      res.status(500).json({ error: "Failed to send message" });
    }
  });
  app2.get("/api/memories", async (req, res) => {
    try {
      const userId = req.query.userId;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const allMemories = await db.select().from(memories).where(eq(memories.userId, userId)).orderBy(desc(memories.createdAt));
      res.json(allMemories);
    } catch (error) {
      console.error("Error fetching memories:", error);
      res.status(500).json({ error: "Failed to fetch memories" });
    }
  });
  app2.post("/api/memories", async (req, res) => {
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
  app2.delete("/api/memories/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.query.userId;
      const conditions = userId ? sql3`${memories.id} = ${id} AND ${memories.userId} = ${userId}` : eq(memories.id, id);
      await db.delete(memories).where(conditions);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting memory:", error);
      res.status(500).json({ error: "Failed to delete memory" });
    }
  });
  app2.get("/api/mcp-servers", async (req, res) => {
    try {
      const userId = req.query.userId;
      if (!userId) {
        return res.status(400).json({ error: "userId required" });
      }
      const servers = await db.select().from(mcpServers).where(eq(mcpServers.userId, userId)).orderBy(mcpServers.name);
      res.json(servers);
    } catch (error) {
      console.error("Error fetching MCP servers:", error);
      res.status(500).json({ error: "Failed to fetch MCP servers" });
    }
  });
  app2.post("/api/mcp-servers", async (req, res) => {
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
  app2.patch("/api/mcp-servers/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { userId, name, url, description, enabled } = req.body;
      const updateData = { updatedAt: /* @__PURE__ */ new Date() };
      if (name !== void 0) updateData.name = name;
      if (url !== void 0) updateData.url = url;
      if (description !== void 0) updateData.description = description;
      if (enabled !== void 0) updateData.enabled = enabled;
      const conditions = userId ? sql3`${mcpServers.id} = ${id} AND ${mcpServers.userId} = ${userId}` : eq(mcpServers.id, id);
      const [updated] = await db.update(mcpServers).set(updateData).where(conditions).returning();
      res.json(updated);
    } catch (error) {
      console.error("Error updating MCP server:", error);
      res.status(500).json({ error: "Failed to update MCP server" });
    }
  });
  app2.delete("/api/mcp-servers/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.query.userId;
      const conditions = userId ? sql3`${mcpServers.id} = ${id} AND ${mcpServers.userId} = ${userId}` : eq(mcpServers.id, id);
      await db.delete(mcpServers).where(conditions);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting MCP server:", error);
      res.status(500).json({ error: "Failed to delete MCP server" });
    }
  });
  app2.post("/api/import-chatgpt", async (req, res) => {
    try {
      const { data, extractMemories = true } = req.body;
      if (!Array.isArray(data)) {
        return res.status(400).json({ error: "Invalid data format" });
      }
      let importedCount = 0;
      const allUserMessages = [];
      for (const chat of data) {
        if (!chat.title || !chat.mapping) continue;
        const [conversation] = await db.insert(conversations).values({
          title: chat.title,
          model: "imported"
        }).returning();
        const messageNodes = Object.values(chat.mapping);
        const sortedMessages = messageNodes.filter((node) => node.message?.content?.parts?.[0]).sort((a, b) => (a.message?.create_time || 0) - (b.message?.create_time || 0));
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
      let extractedMemories = [];
      if (extractMemories && allUserMessages.length > 0) {
        try {
          const BATCH_SIZE = 500;
          const batches = [];
          for (let i = 0; i < allUserMessages.length; i += BATCH_SIZE) {
            batches.push(allUserMessages.slice(i, i + BATCH_SIZE));
          }
          const analysisPrompt = (messages2) => `Analyze these user messages from past conversations and extract key facts about this person. Focus on:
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
${messages2.join("\n---\n")}`;
          const batchPromises = batches.slice(0, 4).map(async (batch) => {
            try {
              const completion = await openrouter.chat.completions.create({
                model: "x-ai/grok-4-0414",
                messages: [{ role: "user", content: analysisPrompt(batch) }],
                max_tokens: 2e3
              });
              const responseText = completion.choices[0]?.message?.content || "";
              const jsonMatch = responseText.match(/\[[\s\S]*\]/);
              if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
              }
              return [];
            } catch (err) {
              console.error("Batch analysis failed:", err);
              return [];
            }
          });
          const batchResults = await Promise.all(batchPromises);
          const allFacts = batchResults.flat();
          const uniqueFacts = [...new Set(allFacts.filter((f) => typeof f === "string" && f.length > 3))];
          for (const fact of uniqueFacts) {
            await db.insert(memories).values({
              content: fact,
              category: "imported_insight"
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
  app2.post("/api/generate-image", async (req, res) => {
    try {
      const { prompt, model = "google/gemini-2.5-flash-preview-image-generation", aspectRatio = "1:1" } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }
      const response = await fetch("https://openrouter.ai/api/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          input: prompt,
          modalities: ["text", "image"],
          image_config: {
            aspect_ratio: aspectRatio
          }
        })
      });
      if (!response.ok) {
        const errorText = await response.text();
        console.error("Image generation error:", errorText);
        throw new Error(`Image generation failed: ${response.status}`);
      }
      const data = await response.json();
      let imageUrl = "";
      let textResponse = "";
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
  app2.get("/api/image-models", async (req, res) => {
    const imageModels = [
      { id: "google/gemini-2.5-flash-preview-image-generation", name: "Gemini 2.5 Flash Image", provider: "Google", description: "Fast, high-quality image generation" },
      { id: "black-forest-labs/flux-1.1-pro", name: "FLUX 1.1 Pro", provider: "Black Forest Labs", description: "High-quality artistic images" },
      { id: "black-forest-labs/flux-schnell", name: "FLUX Schnell", provider: "Black Forest Labs", description: "Fast image generation" },
      { id: "openai/gpt-image-1", name: "GPT Image 1", provider: "OpenAI", description: "OpenAI's latest image model" },
      { id: "bytedance/seedream-4.5", name: "Seedream 4.5", provider: "ByteDance", description: "Enhanced editing and portraits" },
      { id: "stability/stable-diffusion-3", name: "Stable Diffusion 3", provider: "Stability AI", description: "Open-source image generation" }
    ];
    res.json(imageModels);
  });
  let cachedModels = null;
  let modelsCacheTime = 0;
  const MODELS_CACHE_DURATION = 1e3 * 60 * 60;
  app2.get("/api/models", async (req, res) => {
    try {
      const now = Date.now();
      if (cachedModels && now - modelsCacheTime < MODELS_CACHE_DURATION) {
        return res.json(cachedModels);
      }
      const response = await fetch("https://openrouter.ai/api/v1/models", {
        headers: {
          "Authorization": `Bearer ${process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY}`
        }
      });
      if (!response.ok) {
        throw new Error(`OpenRouter API error: ${response.status}`);
      }
      const data = await response.json();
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
            prompt: parseFloat(model.pricing.prompt) * 1e6,
            completion: parseFloat(model.pricing.completion) * 1e6
          } : void 0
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
        { id: "qwen/qwen-2.5-72b-instruct", name: "Qwen 2.5 72B", provider: "Alibaba" }
      ];
      res.json(fallbackModels);
    }
  });
  app2.post("/api/web-search", async (req, res) => {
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
  app2.post("/api/web-scrape", async (req, res) => {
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
  app2.post("/api/web-research", async (req, res) => {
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
  app2.post("/api/ai-web-research", async (req, res) => {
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
          { role: "user", content: query }
        ],
        max_tokens: 2048
      });
      const aiResponse = completion.choices[0]?.message?.content || "I couldn't generate a response.";
      res.json({
        query,
        answer: aiResponse,
        sources: searchData.results,
        scrapedCount: searchData.scrapedContent?.length || 0
      });
    } catch (error) {
      console.error("AI web research error:", error);
      res.status(500).json({ error: "Failed to perform AI web research" });
    }
  });
  app2.post("/api/mcp-setup-assist", async (req, res) => {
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

${context ? `Web search results:
${context}` : ""}

When suggesting a server, provide a JSON object with this structure:
{"name": "Server Name", "url": "ws://localhost:PORT/mcp", "description": "What it does"}

Keep responses short and helpful. Focus on practical setup steps.
If the user describes a capability they need, suggest the most appropriate MCP server.
Always include realistic WebSocket URLs for local servers.`;
      const messages2 = [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({
          role: m.role,
          content: m.content
        })),
        { role: "user", content: query }
      ];
      const completion = await openrouter.chat.completions.create({
        model: "meta-llama/llama-3.3-70b-instruct",
        messages: messages2,
        max_tokens: 500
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
        searchedSources: searchData.results.length
      });
    } catch (error) {
      console.error("MCP setup assist error:", error);
      res.status(500).json({ error: "Failed to assist with MCP setup" });
    }
  });
  app2.post("/api/mcp-test-connection", async (req, res) => {
    try {
      const { url } = req.body;
      if (!url) {
        return res.status(400).json({ success: false, error: "URL is required" });
      }
      const WebSocket = (await import("ws")).default;
      const testConnection = () => {
        return new Promise((resolve2) => {
          const timeout = setTimeout(() => {
            resolve2({ success: false, error: "Connection timeout (10s)" });
          }, 1e4);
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
                  clientInfo: { name: "TestClient", version: "1.0" }
                }
              };
              ws.send(JSON.stringify(initRequest));
            });
            ws.on("message", (data) => {
              try {
                const response = JSON.parse(data.toString());
                if (response.id === 1 && response.result) {
                  const toolsRequest = {
                    jsonrpc: "2.0",
                    id: 2,
                    method: "tools/list",
                    params: {}
                  };
                  ws.send(JSON.stringify(toolsRequest));
                } else if (response.id === 2) {
                  clearTimeout(timeout);
                  const tools = (response.result?.tools || []).map((t) => t.name);
                  ws.close();
                  resolve2({ success: true, tools });
                }
              } catch {
              }
            });
            ws.on("error", (err) => {
              clearTimeout(timeout);
              resolve2({ success: false, error: err.message });
            });
            ws.on("close", () => {
            });
          } catch (err) {
            clearTimeout(timeout);
            resolve2({ success: false, error: String(err) });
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
  app2.get("/api/credits/:visitorId", async (req, res) => {
    try {
      const { visitorId } = req.params;
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free"
        }).returning();
      }
      res.json(user);
    } catch (error) {
      console.error("Error fetching credits:", error);
      res.status(500).json({ error: "Failed to fetch credits" });
    }
  });
  app2.post("/api/credits/:visitorId/use", async (req, res) => {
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
      if (modelPrice.category === "video") {
        const tier = SUBSCRIPTION_TIERS.find((t) => t.name === user.subscriptionTier);
        if (!tier?.hasVideoAccess) {
          return res.status(403).json({ error: "Video generation requires Creator subscription" });
        }
      }
      const newCredits = currentCredits - creditsNeeded;
      await db.update(userCredits).set({ credits: newCredits.toString(), updatedAt: /* @__PURE__ */ new Date() }).where(eq(userCredits.visitorId, visitorId));
      await db.insert(creditTransactions).values({
        visitorId,
        amount: (-creditsNeeded).toString(),
        action,
        model: modelId,
        description: `Used ${modelPrice.modelName}`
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
  app2.get("/api/subscription-tiers", async (req, res) => {
    res.json(SUBSCRIPTION_TIERS);
  });
  app2.get("/api/credit-packs", async (req, res) => {
    res.json(CREDIT_PACKS);
  });
  app2.get("/api/model-pricing", async (req, res) => {
    res.json({
      chat: CHAT_MODELS,
      image: IMAGE_MODELS,
      video: VIDEO_MODELS
    });
  });
  app2.get("/api/credits/:visitorId/history", async (req, res) => {
    try {
      const { visitorId } = req.params;
      const transactions = await db.select().from(creditTransactions).where(eq(creditTransactions.visitorId, visitorId)).orderBy(desc(creditTransactions.createdAt)).limit(50);
      res.json(transactions);
    } catch (error) {
      console.error("Error fetching credit history:", error);
      res.status(500).json({ error: "Failed to fetch history" });
    }
  });
  app2.post("/api/generate-video", async (req, res) => {
    try {
      const { prompt, visitorId, duration = 8, aspectRatio = "16:9" } = req.body;
      if (!process.env.GOOGLE_API_KEY) {
        return res.status(500).json({ error: "Google API key not configured" });
      }
      const [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      const tier = SUBSCRIPTION_TIERS.find((t) => t.name === user.subscriptionTier);
      if (!tier?.hasVideoAccess) {
        return res.status(403).json({ error: "Video generation requires Creator subscription ($49.99/mo)" });
      }
      const videoModel = VIDEO_MODELS.find((m) => m.modelId === "google/veo-3.1");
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
              generateAudio: true
            }
          })
        }
      );
      if (!response.ok) {
        const error = await response.text();
        console.error("Veo API error:", error);
        return res.status(500).json({ error: "Video generation failed" });
      }
      const data = await response.json();
      const newCredits = currentCredits - videoModel.creditsPerUse;
      await db.update(userCredits).set({ credits: newCredits.toString(), updatedAt: /* @__PURE__ */ new Date() }).where(eq(userCredits.visitorId, visitorId));
      await db.insert(creditTransactions).values({
        visitorId,
        amount: (-videoModel.creditsPerUse).toString(),
        action: "video",
        model: "google/veo-3.1",
        description: `Generated video: ${prompt.slice(0, 50)}...`
      });
      res.json({
        success: true,
        operationName: data.name,
        creditsUsed: videoModel.creditsPerUse,
        creditsRemaining: newCredits
      });
    } catch (error) {
      console.error("Video generation error:", error);
      res.status(500).json({ error: "Failed to generate video" });
    }
  });
  app2.get("/api/video-status/:operationName", async (req, res) => {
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
        const videoData = data.response?.generatedVideos?.[0];
        res.json({
          done: true,
          videoUrl: videoData?.video?.uri,
          videoBytes: videoData?.video?.videoBytes
        });
      } else {
        res.json({ done: false, status: "processing" });
      }
    } catch (error) {
      console.error("Video status check error:", error);
      res.status(500).json({ error: "Failed to check video status" });
    }
  });
  app2.get("/api/stripe/publishable-key", async (req, res) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error) {
      console.error("Error fetching publishable key:", error);
      res.status(500).json({ error: "Failed to fetch publishable key" });
    }
  });
  app2.get("/api/stripe/products", async (req, res) => {
    try {
      const products = await stripeService.listProductsWithPrices();
      const productsMap = /* @__PURE__ */ new Map();
      for (const row of products) {
        const rowData = row;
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
            active: rowData.price_active
          });
        }
      }
      res.json({ data: Array.from(productsMap.values()) });
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ error: "Failed to fetch products" });
    }
  });
  app2.post("/api/stripe/create-checkout-session", async (req, res) => {
    try {
      const { priceId, visitorId, email } = req.body;
      if (!priceId || !visitorId) {
        return res.status(400).json({ error: "priceId and visitorId are required" });
      }
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free"
        }).returning();
      }
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripeService.createCustomer(email || `${visitorId}@axyl.app`, visitorId);
        customerId = customer.id;
        await db.update(userCredits).set({ stripeCustomerId: customerId }).where(eq(userCredits.visitorId, visitorId));
      }
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const baseUrl = `${protocol}://${host}`;
      const session = await stripeService.createCheckoutSession(
        customerId,
        priceId,
        `${baseUrl}/settings?success=true`,
        `${baseUrl}/settings?canceled=true`
      );
      res.json({ url: session.url });
    } catch (error) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: "Failed to create checkout session" });
    }
  });
  app2.post("/api/stripe/create-portal-session", async (req, res) => {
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
  app2.get("/api/stripe/subscription/:visitorId", async (req, res) => {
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
  app2.post("/api/stripe/buy-credits", async (req, res) => {
    try {
      const { priceId, visitorId, email } = req.body;
      if (!priceId || !visitorId) {
        return res.status(400).json({ error: "priceId and visitorId are required" });
      }
      let [user] = await db.select().from(userCredits).where(eq(userCredits.visitorId, visitorId));
      if (!user) {
        [user] = await db.insert(userCredits).values({
          visitorId,
          credits: "50",
          subscriptionTier: "free"
        }).returning();
      }
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripeService.createCustomer(email || `${visitorId}@axyl.app`, visitorId);
        customerId = customer.id;
        await db.update(userCredits).set({ stripeCustomerId: customerId }).where(eq(userCredits.visitorId, visitorId));
      }
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const baseUrl = `${protocol}://${host}`;
      const session = await stripeService.createCheckoutSession(
        customerId,
        priceId,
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
  const httpServer = createServer(app2);
  return httpServer;
}

// server/index.ts
import { runMigrations } from "stripe-replit-sync";

// server/webhookHandlers.ts
var WebhookHandlers = class {
  static async processWebhook(payload, signature) {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. Received type: " + typeof payload + ". This usually means express.json() parsed the body before reaching this handler. FIX: Ensure webhook route is registered BEFORE app.use(express.json())."
      );
    }
    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);
  }
};

// server/index.ts
import * as fs2 from "fs";
import * as path2 from "path";
var app = express();
var log = console.log;
function setupCors(app2) {
  app2.use((req, res, next) => {
    const origins = /* @__PURE__ */ new Set();
    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }
    const origin = req.header("origin");
    const isLocalhost = origin?.startsWith("http://localhost:") || origin?.startsWith("http://127.0.0.1:");
    const isReplitDomain = origin?.includes(".replit.dev") || origin?.includes(".replit.app");
    if (origin && (origins.has(origin) || isLocalhost || isReplitDomain)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS"
      );
      res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.header("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });
}
function setupBodyParsing(app2) {
  app2.use(
    express.json({
      limit: "500mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(express.urlencoded({ extended: false }));
}
function setupRequestLogging(app2) {
  app2.use((req, res, next) => {
    const start = Date.now();
    const path3 = req.path;
    let capturedJsonResponse = void 0;
    const originalResJson = res.json;
    res.json = function(bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };
    res.on("finish", () => {
      if (!path3.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${path3} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    });
    next();
  });
}
function getAppName() {
  try {
    const appJsonPath = path2.resolve(process.cwd(), "app.json");
    const appJsonContent = fs2.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}
function serveExpoManifest(platform, res) {
  const manifestPath = path2.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json"
  );
  if (!fs2.existsSync(manifestPath)) {
    return res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
  }
  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");
  const manifest = fs2.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}
function serveLandingPage({
  req,
  res,
  landingPageTemplate,
  appName
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;
  log(`baseUrl`, baseUrl);
  log(`expsUrl`, expsUrl);
  const html = landingPageTemplate.replace(/BASE_URL_PLACEHOLDER/g, baseUrl).replace(/EXPS_URL_PLACEHOLDER/g, expsUrl).replace(/APP_NAME_PLACEHOLDER/g, appName);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}
function configureExpoAndLanding(app2) {
  const templatePath = path2.resolve(
    process.cwd(),
    "server",
    "templates",
    "landing-page.html"
  );
  const landingPageTemplate = fs2.readFileSync(templatePath, "utf-8");
  const appName = getAppName();
  log("Serving static Expo files with dynamic manifest routing");
  app2.use((req, res, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    if (req.path !== "/" && req.path !== "/manifest") {
      return next();
    }
    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }
    if (req.path === "/") {
      return serveLandingPage({
        req,
        res,
        landingPageTemplate,
        appName
      });
    }
    next();
  });
  app2.use("/assets", express.static(path2.resolve(process.cwd(), "assets")));
  app2.use("/uploads", express.static(path2.resolve(process.cwd(), "uploads")));
  app2.use(express.static(path2.resolve(process.cwd(), "static-build")));
  log("Expo routing: Checking expo-platform header on / and /manifest");
}
function setupErrorHandler(app2) {
  app2.use((err, _req, res, next) => {
    const error = err;
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) {
      return next(err);
    }
    return res.status(status).json({ message });
  });
}
async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    log("DATABASE_URL not set, skipping Stripe initialization");
    return;
  }
  try {
    log("Initializing Stripe schema...");
    await runMigrations({ databaseUrl, schema: "stripe" });
    log("Stripe schema ready");
    const stripeSync2 = await getStripeSync();
    log("Setting up managed webhook...");
    const webhookBaseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    try {
      const result = await stripeSync2.findOrCreateManagedWebhook(
        `${webhookBaseUrl}/api/stripe/webhook`
      );
      if (result?.webhook?.url) {
        log(`Webhook configured: ${result.webhook.url}`);
      } else {
        log("Webhook setup returned no URL - webhook may already exist");
      }
    } catch (webhookError) {
      log("Webhook setup skipped (may already exist):", webhookError);
    }
    log("Syncing Stripe data...");
    stripeSync2.syncBackfill().then(() => log("Stripe data synced")).catch((err) => log("Error syncing Stripe data:", err.message));
  } catch (error) {
    log("Failed to initialize Stripe:", error);
  }
}
(async () => {
  setupCors(app);
  await initStripe();
  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      const signature = req.headers["stripe-signature"];
      if (!signature) {
        return res.status(400).json({ error: "Missing stripe-signature" });
      }
      try {
        const sig = Array.isArray(signature) ? signature[0] : signature;
        await WebhookHandlers.processWebhook(req.body, sig);
        res.status(200).json({ received: true });
      } catch (error) {
        log("Webhook error:", error.message);
        res.status(400).json({ error: "Webhook processing error" });
      }
    }
  );
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureExpoAndLanding(app);
  const server = await registerRoutes(app);
  setupErrorHandler(app);
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true
    },
    () => {
      log(`express server serving on port ${port}`);
    }
  );
})();
