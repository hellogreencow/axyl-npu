import { Platform } from "react-native";
import { 
  isAppleFoundationModelsAvailable, 
  chatWithAppleFoundationModels,
  getAppleFoundationModelsAvailability 
} from "./appleFoundationModels";
import { 
  llamaService, 
  LlamaServiceStatus 
} from "./llamaService";
import {
  extractAndStoreMemories,
  getRelevantContext,
  getAllMemories,
  addMemory,
} from "./memoryStore";
import { 
  executeTool, 
  getToolsForAI,
  getAllTools,
  initializePlugins 
} from "./pluginSystem";
import { getApiUrl } from "./query-client";

// Small local models are unreliable at tool calling and follow-ups like "try again".
// Keep a tiny bit of deterministic state so UX stays consistent.
let lastImagePrompt: string | null = null;

function formatSearchResults(result: any, query: string): string {
  if (!result) return "No search results found.";

  const results: any[] = result.results || result.data || [];
  if (!Array.isArray(results) || results.length === 0) {
    return `I searched for "${query}" but didn't find any results.`;
  }

  let text = `Here's what I found for "${query}":\n\n`;
  for (let i = 0; i < Math.min(results.length, 5); i++) {
    const r = results[i];
    const title = r.title || "Untitled";
    const snippet = r.snippet || r.description || "";
    const url = r.url || r.link || "";
    text += `**${i + 1}. ${title}**\n`;
    if (snippet) text += `${snippet}\n`;
    if (url) text += `[${url}](${url})\n`;
    text += "\n";
  }
  return text.trim();
}

async function fetchServerMemories(userId: string, context: string, timeoutMs?: number): Promise<string> {
  try {
    const params = new URLSearchParams({ userId, context: context.slice(0, 200) });
    const url = new URL(`/api/memories/relevant?${params}`, getApiUrl()).toString();
    const controller = timeoutMs ? new AbortController() : null;
    const timer = timeoutMs
      ? setTimeout(() => controller?.abort(), timeoutMs)
      : null;
    const response = await fetch(url, { signal: controller?.signal });
    if (timer) clearTimeout(timer);
    if (!response.ok) return "";
    const memories = await response.json();
    if (!Array.isArray(memories) || memories.length === 0) return "";
    return `\nThings I remember about you:\n${memories.map((m: any) => `- ${m.content}`).join('\n')}`;
  } catch {
    return "";
  }
}

export type AIProvider = "apple" | "local" | "cloud";

export interface AIMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface GenerationOptions {
  provider?: AIProvider;
  model?: string;
  systemPrompt?: string;
  useMemory?: boolean;
  useTools?: boolean;
  maxTokens?: number;
  temperature?: number;
  userId?: string;
}

export interface GenerationResult {
  text: string;
  provider: AIProvider;
  model: string;
  toolCalls?: ToolCall[];
  memoryUsed?: string[];
}

let initialized = false;

export async function initializeAI(): Promise<void> {
  if (initialized) return;
  
  await initializePlugins();
  
  initialized = true;
}

export async function getAvailableProviders(): Promise<{
  provider: AIProvider;
  name: string;
  available: boolean;
  models: string[];
  reason?: string;
}[]> {
  const providers: {
    provider: AIProvider;
    name: string;
    available: boolean;
    models: string[];
    reason?: string;
  }[] = [];
  
  if (Platform.OS === "ios") {
    const appleAvailability = await getAppleFoundationModelsAvailability();
    providers.push({
      provider: "apple",
      name: "Apple Foundation Models",
      available: appleAvailability.isAvailable,
      models: appleAvailability.isAvailable ? ["apple-foundation-model"] : [],
      reason: appleAvailability.reason,
    });
  }
  
  const localStatus = llamaService.getStatus();
  providers.push({
    provider: "local",
    name: "Local GGUF Models",
    available: localStatus.isLoaded,
    models: localStatus.currentModel ? [localStatus.currentModel] : [],
    reason: localStatus.isLoaded ? undefined : "No model loaded",
  });
  
  providers.push({
    provider: "cloud",
    name: "Cloud Models (OpenRouter)",
    available: true,
    models: ["meta-llama/llama-3.3-70b-instruct", "anthropic/claude-3.5-sonnet", "openai/gpt-4o"],
  });
  
  return providers;
}

export async function getBestProvider(): Promise<AIProvider> {
  if (Platform.OS === "ios") {
    const appleAvailable = await isAppleFoundationModelsAvailable();
    if (appleAvailable) return "apple";
  }
  
  const localStatus = llamaService.getStatus();
  if (localStatus.isLoaded) return "local";
  
  return "cloud";
}

export async function generateResponse(
  messages: AIMessage[],
  options: GenerationOptions = {}
): Promise<GenerationResult> {
  await initializeAI();
  
  const provider = options.provider || await getBestProvider();
  let systemPrompt = options.systemPrompt || getDefaultSystemPrompt();
  
  function shouldInjectMemory(userText: string): boolean {
    const t = (userText || "").trim();
    if (!t) return false;
    // Stability-first: only inject memory when the user is explicitly asking for it
    // or when it's clearly about personal preferences/identity.
    return /(remember|memory|about me|what do you know|my name|i am |i'm |i like|i love|i hate|i prefer|my birthday|i live in|my favorite|my favourite)/i.test(
      t
    );
  }

  if (options.useMemory !== false) {
    const lastUserMessage = messages.filter(m => m.role === "user").pop();
    if (lastUserMessage) {
      const allowMemory = shouldInjectMemory(lastUserMessage.content);
      // Prefer server-side memories when available. In local mode, use a short timeout
      // so the app still works offline.
      if (allowMemory && options.userId) {
        const timeoutMs = provider === "local" ? 700 : undefined;
        const serverContext = await fetchServerMemories(options.userId, lastUserMessage.content, timeoutMs);
        if (serverContext) {
          systemPrompt = `${systemPrompt}\n${serverContext}`;
        }
      }

      // Always include on-device memories too (cheap and offline).
      if (allowMemory) {
        const context = await getRelevantContext(lastUserMessage.content);
        if (context) {
          systemPrompt = `${systemPrompt}\n\n${context}`;
        }
      }
    }
  }
  
  let result: GenerationResult;
  
  switch (provider) {
    case "apple":
      result = await generateWithApple(messages, systemPrompt, options);
      break;
    case "local":
      result = await generateWithLocal(messages, systemPrompt, options);
      break;
    case "cloud":
    default:
      result = await generateWithCloud(messages, systemPrompt, options);
      break;
  }
  
  if (options.useMemory !== false && messages.length > 0) {
    const lastUserMessage = messages.filter(m => m.role === "user").pop();
    if (lastUserMessage) {
      await extractAndStoreMemories(lastUserMessage.content, result.text);
    }
  }
  
  return result;
}

async function generateWithApple(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const appleAvailable = await isAppleFoundationModelsAvailable();
  if (!appleAvailable) {
    throw new Error("Apple Intelligence requires iOS 26+ with Apple Intelligence enabled on your device.");
  }

  const formattedMessages = messages.map(m => ({
    role: m.role as "user" | "assistant" | "system",
    content: m.content,
  }));
  
  const response = await chatWithAppleFoundationModels(formattedMessages, systemPrompt);
  
  return {
    text: response.text,
    provider: "apple",
    model: "apple-foundation-model",
  };
}

async function generateWithLocal(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const localStatus = llamaService.getStatus();
  if (!localStatus.isLoaded) {
    throw new Error("No local model loaded. Download a model first or use a cloud model.");
  }

  const lastUserText = messages.filter((m) => m.role === "user").pop()?.content?.trim() || "";

  const isGreeting =
    lastUserText.length > 0 &&
    lastUserText.length <= 24 &&
    /^(hi|hey|hello|yo|sup|good (morning|afternoon|evening))[\s!.?]*$/i.test(lastUserText);

  // Deterministic fast paths for small models (avoid rambling / prompt echo).
  if (isGreeting) {
    return {
      text: "Hey. What do you want to do: chat, web search, or generate an image?",
      provider: "local",
      model: localStatus.currentModel || "local-model",
    };
  }

  if (/(\bwhat\b.*\bmodel\b|\bwat\b.*\bmodel\b|\bwhich\b.*\bmodel\b)/i.test(lastUserText)) {
    const backend = localStatus.backend ? ` (${localStatus.backend})` : "";
    return {
      text: `I'm running ${localStatus.currentModel || "a local model"} on-device${backend}.`,
      provider: "local",
      model: localStatus.currentModel || "local-model",
    };
  }

  if (
    /(\bwho\b.*\bare\b.*\byou\b|\bwhat\b.*\bare\b.*\byou\b|\bwhat\b.*\bcan\b.*\byou\b.*\bdo\b|\bhelp\b|\bcapabilit(y|ies)\b|\bfeatures\b)/i.test(
      lastUserText
    )
  ) {
    const backend = localStatus.backend ? ` (${localStatus.backend})` : "";
    return {
      text: `I'm Axyl. I'm running ${localStatus.currentModel || "a local model"} on-device${backend}. I can chat offline and use tools like calculator/time/notes/reminders; if you're online I can also do web search and generate images.`,
      provider: "local",
      model: localStatus.currentModel || "local-model",
    };
  }

  if (
    /(what do (you|u) (know|k)( about| abt) me|what (do|would) (you|u) (know|k)|what.*remember.*me|my memory|what.*stored.*me|do you remember me)/i.test(
      lastUserText
    )
  ) {
    const localMem = await getAllMemories();
    const localTop = localMem
      .slice()
      .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0) || (b.timestamp ?? 0) - (a.timestamp ?? 0))
      .slice(0, 8)
      .map((m) => `- ${m.content}`);

    let serverTop: string[] = [];
    if (options.userId) {
      const serverCtx = await fetchServerMemories(options.userId, lastUserText, 900);
      if (serverCtx) {
        serverTop = serverCtx
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.startsWith("- "))
          .slice(0, 8);
      }
    }

    if (localTop.length === 0 && serverTop.length === 0) {
      return {
        text: `I don't have anything saved about you yet. Say "remember: ..." (example: "remember: my name is Oli").`,
        provider: "local",
        model: localStatus.currentModel || "local-model",
      };
    }

    const parts: string[] = [];
    if (serverTop.length) parts.push(`From your account memory:\n${serverTop.join("\n")}`);
    if (localTop.length) parts.push(`From this device:\n${localTop.join("\n")}`);
    return {
      text: parts.join("\n\n"),
      provider: "local",
      model: localStatus.currentModel || "local-model",
    };
  }

  // Explicit "remember" command: store it deterministically so we don't depend on small-model extraction.
  const rememberMatch = lastUserText.match(/^\s*(remember|save this|note):?\s+(.+)$/i);
  if (rememberMatch && rememberMatch[2]) {
    await addMemory(rememberMatch[2], "fact", 0.9);
    return {
      text: "Saved.",
      provider: "local",
      model: localStatus.currentModel || "local-model",
    };
  }

  const lastAssistantText = messages.filter((m) => m.role === "assistant").pop()?.content?.trim() || "";

  // Deterministic tool routing: small local models often fail to emit tool calls.
  // If the user is explicitly asking for web search or image generation (or says "use the tool"),
  // run it directly and return a short, clean response.
  if (options.useTools !== false) {
    const wantsRetry =
      /\b(try again|again|another one|one more|regenerate|redo|rerun)\b/i.test(lastUserText) &&
      /\bimage\b/i.test(lastAssistantText) &&
      !!lastImagePrompt;

    const wantsImage =
      /\b(make|generate|create|draw|render)\b.*\b(image|picture|photo|icon|logo)\b/i.test(lastUserText) ||
      /\bimage of\b/i.test(lastUserText) ||
      (/\buse (the )?tool\b/i.test(lastUserText) && /\bgenerate_image\b/i.test(lastAssistantText));
    const wantsSearch =
      /\b(search|look up|google|find|look.?up)\b/i.test(lastUserText) ||
      /\b(current|latest|today'?s?|live|real[- ]?time|right now)\b.*\b(price|stock|weather|score|news|value|rate)\b/i.test(lastUserText) ||
      /\b(price|cost|value|worth)\s+(of|for)\b/i.test(lastUserText) ||
      /\b(what|how much)\b.*\b(cost|price|worth|trading)\b/i.test(lastUserText) ||
      /\b(btc|bitcoin|ethereum|eth|crypto|doge|stock|nasdaq|s&p|dow)\b.*\b(price|worth|value|today|now)\b/i.test(lastUserText) ||
      /\b(weather|forecast)\s+(in|for|at|today|tomorrow|this week)\b/i.test(lastUserText) ||
      /\b(latest|recent|breaking)\s+(news|headlines|updates)\b/i.test(lastUserText) ||
      (/\buse (the )?tool\b/i.test(lastUserText) && /\bweb_search\b/i.test(lastAssistantText));

    // Video generation intentionally disabled in this build.

    if (wantsImage || wantsRetry) {
      const prompt = wantsRetry ? String(lastImagePrompt) : lastUserText;
      lastImagePrompt = prompt;

      const exec = await executeTool("generate_image", { prompt });
      if (!exec.success) {
        return {
          text: `Image generation failed: ${exec.error || "unknown error"}`,
          provider: "local",
          model: localStatus.currentModel || "local-model",
        };
      }

      const result = exec.result as any;
      const url =
        (result && (result.url || result.imageUrl || result.image_url)) ||
        (result && Array.isArray(result.images) && result.images[0] && (result.images[0].url || result.images[0].imageUrl)) ||
        (result && result.output && (result.output.url || result.output.imageUrl)) ||
        (result && result.data && (result.data.url || result.data.imageUrl));

      if (!url) {
        const payload = JSON.stringify(result);
        const clipped = payload.length > 1000 ? payload.slice(0, 1000) + "..." : payload;
        return {
          text: `Done. Image generated. (No URL returned)\n${clipped}`,
          provider: "local",
          model: localStatus.currentModel || "local-model",
          toolCalls: [{ id: `${Date.now().toString(36)}_img`, name: "generate_image", arguments: { prompt } }],
        };
      }
      return {
        text: `Done.\n\n![image](${String(url)})`,
        provider: "local",
        model: localStatus.currentModel || "local-model",
        toolCalls: [{ id: `${Date.now().toString(36)}_img`, name: "generate_image", arguments: { prompt } }],
      };
    }

    if (wantsSearch) {
      try {
        const exec = await executeTool("web_search", { query: lastUserText, maxResults: 5 });
        if (!exec.success) {
          return {
            text: `I tried to search the web but it didn't work (${exec.error || "server unreachable"}). I'm running locally on your device, so web features need a server connection.\n\nTry asking something I can answer offline.`,
            provider: "local",
            model: localStatus.currentModel || "local-model",
          };
        }

        const formatted = formatSearchResults(exec.result, lastUserText);
        return {
          text: formatted,
          provider: "local",
          model: localStatus.currentModel || "local-model",
          toolCalls: [{ id: `${Date.now().toString(36)}_web`, name: "web_search", arguments: { query: lastUserText, maxResults: 5 } }],
        };
      } catch {
        return {
          text: "I'm running as a local on-device model and can't reach the web right now. Try asking something I can answer offline.",
          provider: "local",
          model: localStatus.currentModel || "local-model",
        };
      }
    }
  }

  function pickLocalTools(all: ReturnType<typeof getAllTools>): ReturnType<typeof getAllTools> {
    // Small local models get overwhelmed by long tool lists. Pick a few likely-relevant tools.
    const lastUser = messages.filter((m) => m.role === "user").pop()?.content?.toLowerCase() || "";
    if (!lastUser) return all.slice(0, 6);

    const scored = all.map((t) => {
      const hay = `${t.name} ${t.description}`.toLowerCase();
      let score = 0;
      if (hay.includes("remind") && /remind|reminder|tomorrow|in \\d+|minutes|hours|check-?in/.test(lastUser)) score += 5;
      if (hay.includes("note") && /note|remember|save|store/.test(lastUser)) score += 5;
      if (hay.includes("calculate") && /calc|calculate|\\d+\\s*[+*\\/\\-]/.test(lastUser)) score += 4;
      if (t.name.includes("web_search") && /web|search|latest|news|today|price|weather/.test(lastUser)) score += 4;
      if (t.name.includes("generate_image") && /image|icon|logo|generate.*image|draw/.test(lastUser)) score += 4;
      // Generic tie-breakers
      if (t.name === "get_current_time") score += 1;
      return { t, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const picked = scored.filter((s) => s.score > 0).slice(0, 6).map((s) => s.t);
    // Always keep 1-2 safe utilities if we picked nothing.
    if (picked.length === 0) {
      const fallback = all.filter((t) => ["calculate", "get_current_time"].includes(t.name)).slice(0, 2);
      return fallback.length ? fallback : all.slice(0, 4);
    }
    return picked;
  }

  const enabledTools = options.useTools === false ? [] : pickLocalTools(getAllTools());
  const toolSystem =
    enabledTools.length === 0
      ? systemPrompt
      : `${systemPrompt}\n\nTools available:\n${enabledTools
          .map((t) => {
            const params = (t.parameters || [])
              .map((p) => `${p.name}${p.required ? "" : "?"}:${p.type}`)
              .join(", ");
            return `- ${t.name}(${params}) - ${t.description}`;
          })
          .join("\n")}\n\nTool use format (VERY IMPORTANT):\n- If you need a tool, respond with ONLY one tool call in one of these formats:\n1) <toolcall>{\"name\":\"TOOL_NAME\",\"arguments\":{...}}</toolcall>\n2) Fenced toolcall JSON (no backslashes):\n   [BEGIN_TOOLCALL]\n   {\"name\":\"TOOL_NAME\",\"arguments\":{...}}\n   [END_TOOLCALL]\n- Otherwise, respond normally.\n- Never output JavaScript snippets like set_reminder(...).`;

  const strictness = `\n\nRules:\n- Answer directly.\n- Do NOT include role labels like \"User:\" or \"Assistant:\".\n- Do NOT repeat the conversation transcript.\n- Never say \"As an AI language model\".\n- Do NOT output <toolcall>, [BEGIN_TOOLCALL], or [END_TOOLCALL] unless you are making a tool call.\n- If you used a tool, incorporate the result into the answer.\n`;

  const baseMessages = messages.map((m) => ({
    role: m.role as "user" | "assistant" | "system" | "tool",
    content: m.content,
  }));

  const maxTokens = options.maxTokens ?? 320; // small models ramble; keep short unless asked
  const temperature = options.temperature ?? 0.7;

  function sanitizeAssistantText(text: string): string {
    let out = (text || "").trim();

    // Remove toolcall blocks anywhere in the output. Some small models emit
    // orphan markers like "[END_TOOLCALL]" or echo the toolcall JSON.
    out = out.replace(/<toolcall>\s*[\s\S]*?\s*<\/toolcall>/gi, "").trim();
    out = out.replace(/\[BEGIN_TOOLCALL\]\s*[\s\S]*?\s*\[END_TOOLCALL\]/gi, "").trim();
    out = out.replace(/\[BEGIN_TOOLCALL\]|\[END_TOOLCALL\]/gi, "").trim();

    // If the model echoes special markers, cut them off early.
    const cutMarkers = [
      "<|system|>",
      "<|user|>",
      "<|assistant|>",
      "<|tool|>",
      "im_start|>",
      "im_end|>",
      "[BEGIN_TOOLCALL]",
      "[END_TOOLCALL]",
      "\nUser:",
      "\nSystem:",
      "\nAssistant:",
      "\nTool:",
      "\n### User:",
      "\n### System:",
      "\n### Assistant:",
      "\n### Tool:",
    ];
    let cutAt = -1;
    for (const m of cutMarkers) {
      const idx = out.indexOf(m);
      if (idx > 0) {
        cutAt = cutAt === -1 ? idx : Math.min(cutAt, idx);
      }
    }
    if (cutAt > 0) out = out.slice(0, cutAt).trim();

    // Strip orphan toolcall markers if the model hallucinated them.
    out = out.replace(/^\s*\[BEGIN_TOOLCALL\]\s*/gim, "").trim();
    out = out.replace(/^\s*\[END_TOOLCALL\]\s*/gim, "").trim();

    // If the model echoes a transcript, keep only the final assistant segment.
    const assistantTag = /(?:^|\n)Assistant:\s*/g;
    let lastIdx = -1;
    for (const m of out.matchAll(assistantTag)) {
      if (typeof m.index === "number") lastIdx = m.index;
    }
    if (lastIdx >= 0) {
      out = out.slice(lastIdx).replace(assistantTag, "").trim();
    }

    // Also handle our internal headings.
    const heading = /###\s*Assistant:\s*/gi;
    const parts = out.split(heading).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) out = parts[parts.length - 1];

    // Strip any trailing role prompt starters.
    out = out.replace(/\n(?:###\s*)?(User|System|Tool|Assistant):\s*$/i, "").trim();

    // If the model still emits the classic refusal, rewrite it into something useful.
    out = out.replace(
      /(^|\n)\s*i'?m\s+sorry[, ]+but\s+as\s+an\s+ai\s+language\s+model[, ]*/i,
      "$1"
    ).trim();
    return out;
  }

  function extractToolCalls(text: string): { toolCalls: ToolCall[]; remaining: string } {
    const toolCalls: ToolCall[] = [];
    const tagRe = /<toolcall>\s*([\s\S]*?)\s*<\/toolcall>/gi;
    const fenceRe = /\[BEGIN_TOOLCALL\]\s*([\s\S]*?)\s*\[END_TOOLCALL\]/gi;
    let match: RegExpExecArray | null;
    let remaining = text;
    while ((match = tagRe.exec(text))) {
      const raw = match[1]?.trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.name === "string") {
          toolCalls.push({
            id: `${Date.now().toString(36)}_${toolCalls.length}`,
            name: parsed.name,
            arguments: (parsed.arguments && typeof parsed.arguments === "object") ? parsed.arguments : {},
          });
        }
      } catch {
        // ignore parse errors
      }
      remaining = remaining.replace(match[0], "").trim();
    }

    while ((match = fenceRe.exec(text))) {
      const raw = match[1]?.trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.name === "string") {
          toolCalls.push({
            id: `${Date.now().toString(36)}_${toolCalls.length}`,
            name: parsed.name,
            arguments: (parsed.arguments && typeof parsed.arguments === "object") ? parsed.arguments : {},
          });
        }
      } catch {
        // ignore
      }
      remaining = remaining.replace(match[0], "").trim();
    }
    return { toolCalls, remaining };
  }

  let toolMessages: AIMessage[] = [];
  let lastText = "";
  let collectedCalls: ToolCall[] = [];

  try {
    for (let iter = 0; iter < 2; iter++) {
      const responseText = await llamaService.generate({
        messages: [
          { role: "system", content: toolSystem + strictness },
          ...baseMessages,
          ...toolMessages.map((m) => ({ role: m.role as any, content: m.content })),
        ],
        maxTokens,
        temperature,
      });

      const { toolCalls, remaining } = extractToolCalls(responseText);
      if (toolCalls.length === 0) {
        lastText = sanitizeAssistantText(remaining || responseText);
        break;
      }

      collectedCalls = collectedCalls.concat(toolCalls);
      const toRun = toolCalls.slice(0, 2);

      let shortCircuit = false;
      for (const call of toRun) {
        try {
          const exec = await executeTool(call.name, call.arguments);

          if (call.name === "web_search") {
            if (exec.success) {
              const userQ = messages.filter((m) => m.role === "user").pop()?.content || "";
              lastText = formatSearchResults(exec.result, userQ);
            } else {
              lastText = `Web search failed: ${exec.error || "unknown error"}. I'm running on-device and the server may be unreachable.`;
            }
            shortCircuit = true;
            break;
          }

          if (call.name === "generate_image") {
            const r = exec.result as any;
            const url = r?.url || r?.imageUrl || r?.image_url || (r?.images?.[0]?.url) || (r?.output?.url) || (r?.data?.url);
            lastText = exec.success && url ? `Here's the image:\n\n![image](${String(url)})` : `Image generation failed: ${exec.error || "unknown error"}`;
            shortCircuit = true;
            break;
          }

          const payload = exec.success ? exec.result : { error: exec.error || "Tool failed" };
          const clipped = JSON.stringify(payload).slice(0, 600);
          toolMessages.push({
            role: "tool",
            content: `${call.name} result: ${clipped}`,
            toolCallId: call.id,
          });
        } catch (toolErr) {
          toolMessages.push({
            role: "tool",
            content: `${call.name} error: ${String(toolErr).slice(0, 200)}`,
            toolCallId: call.id,
          });
        }
      }

      if (shortCircuit) break;

      toolMessages.push({
        role: "user",
        content: "Now answer the user using the tool results above. Do not emit <toolcall>.",
      });
    }
  } catch (loopErr) {
    if (!lastText) {
      lastText = "Sorry, I encountered an issue processing that request. I'm running locally on your device. Try rephrasing your question.";
    }
  }

  return {
    text: lastText || "I wasn't able to generate a response. Please try again.",
    provider: "local",
    model: localStatus.currentModel || "local-model",
    toolCalls: collectedCalls.length > 0 ? collectedCalls : undefined,
  };
}

async function generateWithCloud(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const model = options.model || "meta-llama/llama-3.3-70b-instruct";
  
  const allMessages = [
    { role: "system" as const, content: systemPrompt },
    ...messages.map(m => ({ role: m.role, content: m.content })),
  ];
  
  const tools = options.useTools !== false ? getToolsForAI() : [];
  
  const response = await fetch(new URL("/api/chat", getApiUrl()).toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: allMessages,
      tools: tools.length > 0 ? tools : undefined,
    }),
  });
  
  if (!response.ok) {
    let errorDetail = "";
    try {
      const errorData = await response.json();
      errorDetail = errorData.error || errorData.message || "";
    } catch {}
    
    if (response.status === 402) {
      throw new Error("insufficient credits");
    }
    throw new Error(errorDetail || `Model request failed (${response.status}). Try a different model or send again.`);
  }
  
  const data = await response.json();
  
  if (data.toolCalls && data.toolCalls.length > 0) {
    const toolResults: AIMessage[] = [];
    
    for (const toolCall of data.toolCalls) {
      const execResult = await executeTool(toolCall.name, toolCall.arguments);
      
      toolResults.push({
        role: "tool",
        content: JSON.stringify(execResult.result),
        toolCallId: toolCall.id,
      });
    }
    
    return generateWithCloud(
      [...messages, { role: "assistant", content: "", toolCalls: data.toolCalls }, ...toolResults],
      systemPrompt,
      { ...options, useTools: false }
    );
  }
  
  return {
    text: data.content,
    provider: "cloud",
    model,
  };
}

function getDefaultSystemPrompt(): string {
  return `You are Axyl, a helpful and intelligent AI assistant. You are running on the user's device and can operate offline when using local models. You have access to various tools and can remember important information about the user.

Key capabilities:
- Conversational AI with memory of past interactions
- Access to AI tools for image generation and web search
- Respects user privacy by processing data locally when possible

Be helpful, concise, and friendly. When you learn something important about the user, remember it for future conversations.`;
}

export type { LlamaServiceStatus } from "./llamaService";
