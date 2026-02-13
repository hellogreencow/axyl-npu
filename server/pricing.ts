// Pricing configuration with 30% margin
// Formula: credits = apiCost / 0.7 (we keep 30%, pass through 70%)
//
// PAYMENT CHANNELS & MARGIN STRATEGY:
// ┌──────────────┬──────────┬──────────┬──────────────────────────────────┐
// │ Channel      │ Fee      │ We keep  │ Pricing formula                  │
// ├──────────────┼──────────┼──────────┼──────────────────────────────────┤
// │ Stripe/Web   │ ~3%      │ ~67%     │ Base price (directPrice)         │
// │ Crypto/ETH   │ 0%       │ 70%      │ Base price (directPrice)         │
// │ App Store    │ 30%      │ ~40%     │ directPrice / 0.70 (appStorePrice)│
// └──────────────┴──────────┴──────────┴──────────────────────────────────┘
//
// App Store pricing ensures we STILL keep our 30% margin on AI costs
// after Apple takes their 30% cut. The user sees a higher price on iOS.

export interface ModelPrice {
  modelId: string;
  modelName: string;
  category: "chat" | "image" | "video";
  apiCostPerUse: number; // What we pay (for images/video)
  creditsPerUse: number; // What user pays for images/video
  promptPricePerMillion?: number; // $/1M input tokens
  completionPricePerMillion?: number; // $/1M output tokens
  provider: string;
}

// Credit value: 1 credit = $0.01 user value
// With 30% margin: 1 credit costs us $0.007

export const CREDIT_VALUE = 0.01; // $0.01 per credit
export const MARGIN = 0.30; // 30% margin
export const COST_RATIO = 1 - MARGIN; // 0.70
export const APPLE_FEE = 0.30; // Apple's 30% App Store commission
export const APPLE_KEEP_RATIO = 1 - APPLE_FEE; // 0.70 — what we receive after Apple's cut

// Calculate credits needed for a given API cost (with 30% margin)
export function calculateCredits(apiCost: number): number {
  return Math.ceil((apiCost / CREDIT_VALUE) / COST_RATIO * 100) / 100;
}

// Calculate App Store price from direct price
// Formula: appStorePrice = directPrice / 0.70 (so after Apple takes 30%, we still get directPrice)
// Rounds UP to nearest $0.99 to match App Store pricing tiers
export function appStorePrice(directPrice: number): number {
  const raw = directPrice / APPLE_KEEP_RATIO;
  return Math.ceil(raw) - 0.01; // e.g. $14.27 → $14.99
}

// Dynamic pricing cache from OpenRouter - stores $/Mtok for all 300+ models
const dynamicPricingCache = new Map<string, { promptPricePerMillion: number; completionPricePerMillion: number; cachedAt: number }>();
const PRICING_CACHE_TTL = 60 * 60 * 1000; // 1 hour

// Update dynamic pricing cache from OpenRouter API response
export function updateDynamicPricing(modelId: string, promptPrice: number, completionPrice: number): void {
  dynamicPricingCache.set(modelId, {
    promptPricePerMillion: promptPrice,
    completionPricePerMillion: completionPrice,
    cachedAt: Date.now(),
  });
}

// Get pricing for a model - checks dynamic cache first, then static list
export function getModelPricing(modelId: string): { promptPrice: number; completionPrice: number } {
  // Check dynamic cache first (from OpenRouter API)
  const cachedPricing = dynamicPricingCache.get(modelId);
  if (cachedPricing && Date.now() - cachedPricing.cachedAt < PRICING_CACHE_TTL) {
    return {
      promptPrice: cachedPricing.promptPricePerMillion,
      completionPrice: cachedPricing.completionPricePerMillion,
    };
  }
  
  // Fall back to static pricing list
  const model = getModelPrice(modelId);
  if (model?.promptPricePerMillion && model?.completionPricePerMillion) {
    return {
      promptPrice: model.promptPricePerMillion,
      completionPrice: model.completionPricePerMillion,
    };
  }
  
  // Default to mid-tier pricing ($1/$3 per Mtok) for unknown models - safe fallback
  return { promptPrice: 1.0, completionPrice: 3.0 };
}

// Calculate credits from actual token usage with dynamic pricing support
export function calculateCreditsFromTokens(
  modelId: string,
  promptTokens: number,
  completionTokens: number,
  dynamicPricing?: { promptPrice: number; completionPrice: number }
): number {
  // Use provided dynamic pricing or look it up
  const pricing = dynamicPricing || getModelPricing(modelId);
  
  // Calculate actual API cost ($/Mtok * tokens / 1M)
  const promptCost = (promptTokens / 1_000_000) * pricing.promptPrice;
  const completionCost = (completionTokens / 1_000_000) * pricing.completionPrice;
  const totalApiCost = promptCost + completionCost;
  
  // Apply 30% margin and convert to credits (minimum 0.01 credit)
  return Math.max(0.01, calculateCredits(totalApiCost));
}

// Chat models - priced per 1M tokens (OpenRouter pricing)
export const CHAT_MODELS: ModelPrice[] = [
  // Free/cheap models
  { modelId: "meta-llama/llama-3.3-70b-instruct", modelName: "Llama 3.3 70B", category: "chat", apiCostPerUse: 0.001, creditsPerUse: 0.15, promptPricePerMillion: 0.4, completionPricePerMillion: 0.4, provider: "Meta" },
  { modelId: "google/gemini-2.0-flash-001", modelName: "Gemini 2.0 Flash", category: "chat", apiCostPerUse: 0.0005, creditsPerUse: 0.08, promptPricePerMillion: 0.1, completionPricePerMillion: 0.4, provider: "Google" },
  { modelId: "deepseek/deepseek-chat-v3-0324", modelName: "DeepSeek V3", category: "chat", apiCostPerUse: 0.0003, creditsPerUse: 0.05, promptPricePerMillion: 0.27, completionPricePerMillion: 1.1, provider: "DeepSeek" },
  
  // Mid-tier models
  { modelId: "anthropic/claude-3.5-sonnet", modelName: "Claude 3.5 Sonnet", category: "chat", apiCostPerUse: 0.006, creditsPerUse: 0.86, promptPricePerMillion: 3, completionPricePerMillion: 15, provider: "Anthropic" },
  { modelId: "anthropic/claude-sonnet-4", modelName: "Claude Sonnet 4", category: "chat", apiCostPerUse: 0.006, creditsPerUse: 0.86, promptPricePerMillion: 3, completionPricePerMillion: 15, provider: "Anthropic" },
  { modelId: "openai/gpt-4o", modelName: "GPT-4o", category: "chat", apiCostPerUse: 0.005, creditsPerUse: 0.72, promptPricePerMillion: 2.5, completionPricePerMillion: 10, provider: "OpenAI" },
  { modelId: "openai/gpt-4o-mini", modelName: "GPT-4o Mini", category: "chat", apiCostPerUse: 0.0003, creditsPerUse: 0.05, promptPricePerMillion: 0.15, completionPricePerMillion: 0.6, provider: "OpenAI" },
  
  // Premium models
  { modelId: "anthropic/claude-opus-4", modelName: "Claude Opus 4", category: "chat", apiCostPerUse: 0.03, creditsPerUse: 4.29, promptPricePerMillion: 15, completionPricePerMillion: 75, provider: "Anthropic" },
  { modelId: "openai/gpt-4-turbo", modelName: "GPT-4 Turbo", category: "chat", apiCostPerUse: 0.02, creditsPerUse: 2.86, promptPricePerMillion: 10, completionPricePerMillion: 30, provider: "OpenAI" },
  { modelId: "openai/o1", modelName: "o1 Reasoning", category: "chat", apiCostPerUse: 0.03, creditsPerUse: 4.29, promptPricePerMillion: 15, completionPricePerMillion: 60, provider: "OpenAI" },
  { modelId: "openai/o3-mini", modelName: "o3 Mini", category: "chat", apiCostPerUse: 0.02, creditsPerUse: 2.86, promptPricePerMillion: 1.1, completionPricePerMillion: 4.4, provider: "OpenAI" },
];

// Image models - priced per image
export const IMAGE_MODELS: ModelPrice[] = [
  // Budget options
  { modelId: "black-forest-labs/flux-schnell", modelName: "FLUX Schnell", category: "image", apiCostPerUse: 0.003, creditsPerUse: 0.43, provider: "Black Forest Labs" },
  { modelId: "bytedance/seedream-4.5", modelName: "Seedream 4.5", category: "image", apiCostPerUse: 0.04, creditsPerUse: 5.72, provider: "ByteDance" },
  
  // Mid-tier
  { modelId: "black-forest-labs/flux-2-flex", modelName: "FLUX 2 Flex", category: "image", apiCostPerUse: 0.03, creditsPerUse: 4.29, provider: "Black Forest Labs" },
  { modelId: "google/gemini-2.5-flash-preview-image", modelName: "Nano Banana (Gemini)", category: "image", apiCostPerUse: 0.02, creditsPerUse: 2.86, provider: "Google" },
  
  // Premium
  { modelId: "black-forest-labs/flux-2-max", modelName: "FLUX 2 Max", category: "image", apiCostPerUse: 0.07, creditsPerUse: 10, provider: "Black Forest Labs" },
  { modelId: "openai/gpt-5-image", modelName: "GPT-5 Image", category: "image", apiCostPerUse: 0.08, creditsPerUse: 11.43, provider: "OpenAI" },
  { modelId: "google/gemini-3-pro-image", modelName: "Nano Banana Pro", category: "image", apiCostPerUse: 0.06, creditsPerUse: 8.58, provider: "Google" },
  { modelId: "x-ai/grok-2-image", modelName: "Grok Aurora", category: "image", apiCostPerUse: 0.07, creditsPerUse: 10, provider: "xAI" },
];

// Video models - priced per second of video (via Google API)
// Veo 3.1 Fast (with audio): $0.15/sec * 8 sec = $1.20
// Veo 3.1 Standard (with audio): $0.40/sec * 8 sec = $3.20
export const VIDEO_MODELS: ModelPrice[] = [
  { modelId: "google/veo-3.1-fast", modelName: "Veo 3.1 Fast", category: "video", apiCostPerUse: 1.20, creditsPerUse: 172, provider: "Google" },
  { modelId: "google/veo-3.1", modelName: "Veo 3.1", category: "video", apiCostPerUse: 3.20, creditsPerUse: 458, provider: "Google" },
  { modelId: "bytedance/seedance-1.0-pro", modelName: "Seedance 1.0 Pro", category: "video", apiCostPerUse: 0.50, creditsPerUse: 72, provider: "ByteDance" },
  { modelId: "bytedance/seedance-1.0-lite", modelName: "Seedance 1.0 Lite", category: "video", apiCostPerUse: 0.20, creditsPerUse: 29, provider: "ByteDance" },
  { modelId: "x-ai/grok-imagine-video", modelName: "Grok Imagine", category: "video", apiCostPerUse: 1.50, creditsPerUse: 215, provider: "xAI" },
];

// Subscription tiers
// directPrice = what user pays via Stripe/crypto (our 30% margin on AI costs)
// appStorePrice = directPrice / 0.70 rounded to App Store tier (covers Apple's 30% + our 30%)
export const SUBSCRIPTION_TIERS = [
  {
    name: "free",
    displayName: "Free",
    priceMonthly: 0,
    appStorePriceMonthly: 0,
    creditsMonthly: 50,
    features: ["50 credits/month", "Access to all chat models", "Basic image generation", "Web search"],
    hasVideoAccess: false,
  },
  {
    name: "pro",
    displayName: "Pro",
    priceMonthly: 9.99,
    appStorePriceMonthly: 14.99, // $9.99 / 0.70 = $14.27 → $14.99 (Apple gets $4.50, we keep $10.49)
    creditsMonthly: 1000,
    features: ["1,000 credits/month", "All chat models", "All image models", "Priority support", "Memory system"],
    hasVideoAccess: false,
  },
  {
    name: "power",
    displayName: "Power",
    priceMonthly: 19.99,
    appStorePriceMonthly: 29.99, // $19.99 / 0.70 = $28.56 → $29.99 (Apple gets $9.00, we keep $20.99)
    creditsMonthly: 3000,
    features: ["3,000 credits/month", "Everything in Pro", "MCP server support", "Unlimited conversations"],
    hasVideoAccess: false,
  },
  {
    name: "creator",
    displayName: "Creator",
    priceMonthly: 49.99,
    appStorePriceMonthly: 74.99, // $49.99 / 0.70 = $71.41 → $74.99 (Apple gets $22.50, we keep $52.49)
    creditsMonthly: 10000,
    features: ["10,000 credits/month", "Everything in Power", "Video generation (Veo 3.1)", "Commercial use license"],
    hasVideoAccess: true,
  },
  {
    name: "unlimited",
    displayName: "Unlimited",
    priceMonthly: 0,
    appStorePriceMonthly: 0,
    creditsMonthly: 999999,
    features: ["Unlimited credits", "All features", "Video generation", "Commercial use license"],
    hasVideoAccess: true,
  },
];

// Credit top-up packs (directPrice = Stripe/crypto, appStorePrice = iOS in-app purchase)
export const CREDIT_PACKS = [
  { credits: 100, price: 1.99, appStorePrice: 2.99, label: "100 Credits" },     // $1.99/0.70=$2.84→$2.99
  { credits: 500, price: 7.99, appStorePrice: 11.99, label: "500 Credits" },    // $7.99/0.70=$11.41→$11.99
  { credits: 1000, price: 12.99, appStorePrice: 19.99, label: "1,000 Credits" }, // $12.99/0.70=$18.56→$19.99
  { credits: 5000, price: 49.99, appStorePrice: 74.99, label: "5,000 Credits" }, // $49.99/0.70=$71.41→$74.99
];

// Get model pricing by ID
export function getModelPrice(modelId: string): ModelPrice | undefined {
  return [...CHAT_MODELS, ...IMAGE_MODELS, ...VIDEO_MODELS].find(m => m.modelId === modelId);
}

// Get all models by category
export function getModelsByCategory(category: "chat" | "image" | "video"): ModelPrice[] {
  switch (category) {
    case "chat": return CHAT_MODELS;
    case "image": return IMAGE_MODELS;
    case "video": return VIDEO_MODELS;
  }
}
