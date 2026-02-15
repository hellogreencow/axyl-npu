import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "./query-client";

const PLUGINS_KEY = "@jarvis_plugins";

export interface ToolParameter {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "object";
  description: string;
  required: boolean;
  default?: unknown;
}

export interface Tool {
  name: string;
  description: string;
  parameters: ToolParameter[];
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  version: string;
  author?: string;
  enabled: boolean;
  tools: Tool[];
  source: "builtin" | "imported";
}

interface PluginRegistry {
  plugins: Omit<Plugin, "tools">[];
  lastUpdated: number;
}

const builtinPlugins: Plugin[] = [
  {
    id: "datetime",
    name: "Date & Time",
    description: "Get current date, time, and perform date calculations",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "get_current_time",
        description: "Get the current date and time",
        parameters: [
          {
            name: "timezone",
            type: "string",
            description: "Timezone (e.g., 'America/New_York')",
            required: false,
            default: "local",
          },
        ],
        execute: async (args) => {
          const now = new Date();
          return {
            date: now.toLocaleDateString(),
            time: now.toLocaleTimeString(),
            timestamp: now.toISOString(),
            timezone: args.timezone || "local",
          };
        },
      },
    ],
  },
  {
    id: "calculator",
    name: "Calculator",
    description: "Perform mathematical calculations",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "calculate",
        description: "Evaluate a mathematical expression",
        parameters: [
          {
            name: "expression",
            type: "string",
            description: "Mathematical expression (e.g., '2 + 2 * 3')",
            required: true,
          },
        ],
        execute: async (args) => {
          const expr = String(args.expression);
          const sanitized = expr.replace(/[^0-9+\-*/.() ]/g, "");
          try {
            const result = Function(`"use strict"; return (${sanitized})`)();
            return { expression: expr, result };
          } catch (e) {
            return { expression: expr, error: "Invalid expression" };
          }
        },
      },
    ],
  },
  {
    id: "notes",
    name: "Notes",
    description: "Save and retrieve personal notes",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "save_note",
        description: "Save a note for later",
        parameters: [
          {
            name: "title",
            type: "string",
            description: "Note title",
            required: true,
          },
          {
            name: "content",
            type: "string",
            description: "Note content",
            required: true,
          },
        ],
        execute: async (args) => {
          const notesJson = await AsyncStorage.getItem("@jarvis_notes") || "[]";
          const notes = JSON.parse(notesJson);
          const note = {
            id: Date.now().toString(36),
            title: args.title,
            content: args.content,
            createdAt: new Date().toISOString(),
          };
          notes.push(note);
          await AsyncStorage.setItem("@jarvis_notes", JSON.stringify(notes));
          return { success: true, note };
        },
      },
      {
        name: "get_notes",
        description: "Retrieve saved notes",
        parameters: [
          {
            name: "search",
            type: "string",
            description: "Search term (optional)",
            required: false,
          },
        ],
        execute: async (args) => {
          const notesJson = await AsyncStorage.getItem("@jarvis_notes") || "[]";
          let notes = JSON.parse(notesJson);
          if (args.search) {
            const term = String(args.search).toLowerCase();
            notes = notes.filter((n: any) => 
              n.title.toLowerCase().includes(term) || 
              n.content.toLowerCase().includes(term)
            );
          }
          return { notes, count: notes.length };
        },
      },
    ],
  },
  {
    id: "reminders",
    name: "Reminders",
    description: "Set and manage reminders",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "set_reminder",
        description: "Set a reminder for a specific time",
        parameters: [
          {
            name: "message",
            type: "string",
            description: "Reminder message",
            required: true,
          },
          {
            name: "time",
            type: "string",
            description: "When to remind (ISO format or relative like 'in 5 minutes')",
            required: true,
          },
        ],
        execute: async (args) => {
          const remindersJson = await AsyncStorage.getItem("@jarvis_reminders") || "[]";
          const reminders = JSON.parse(remindersJson);
          const reminder = {
            id: Date.now().toString(36),
            message: args.message,
            time: args.time,
            createdAt: new Date().toISOString(),
            completed: false,
          };
          reminders.push(reminder);
          await AsyncStorage.setItem("@jarvis_reminders", JSON.stringify(reminders));
          return { success: true, reminder };
        },
      },
      {
        name: "get_reminders",
        description: "Get all reminders",
        parameters: [],
        execute: async () => {
          const remindersJson = await AsyncStorage.getItem("@jarvis_reminders") || "[]";
          const reminders = JSON.parse(remindersJson);
          return { reminders, count: reminders.length };
        },
      },
    ],
  },
  {
    id: "web",
    name: "Web",
    description: "Online web search (requires network)",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "web_search",
        description: "Search the web for up-to-date information (requires network)",
        parameters: [
          { name: "query", type: "string", description: "Search query", required: true },
          { name: "maxResults", type: "number", description: "Max results (1-10)", required: false, default: 5 },
        ],
        execute: async (args) => {
          const query = String(args.query || "").trim();
          const maxResults = Number(args.maxResults ?? 5);
          if (!query) return { error: "Missing query" };
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8000);
          try {
            const res = await fetch(new URL("/api/web-search", getApiUrl()).toString(), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query, maxResults: Math.max(1, Math.min(10, maxResults)) }),
              signal: controller.signal,
            });
            clearTimeout(timer);
            if (!res.ok) {
              const text = (await res.text()) || res.statusText;
              return { error: `${res.status}: ${text}` };
            }
            return res.json();
          } catch (e: any) {
            clearTimeout(timer);
            if (e?.name === "AbortError") {
              return { error: "Web search timed out. Server may be unreachable." };
            }
            return { error: `Web search failed: ${e?.message || String(e)}` };
          }
        },
      },
    ],
  },
  {
    id: "images",
    name: "Images",
    description: "Generate images (requires network + server key)",
    version: "1.0.0",
    enabled: true,
    source: "builtin",
    tools: [
      {
        name: "generate_image",
        description: "Generate an image from a prompt (requires network)",
        parameters: [
          { name: "prompt", type: "string", description: "Image prompt", required: true },
          { name: "model", type: "string", description: "Image model id (optional)", required: false },
        ],
        execute: async (args) => {
          const prompt = String(args.prompt || "").trim();
          const model = args.model ? String(args.model) : undefined;
          if (!prompt) return { error: "Missing prompt" };
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          try {
            const res = await fetch(new URL("/api/generate-image", getApiUrl()).toString(), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ prompt, model }),
              signal: controller.signal,
            });
            clearTimeout(timer);
            if (!res.ok) {
              const text = (await res.text()) || res.statusText;
              return { error: `${res.status}: ${text}` };
            }
            return res.json();
          } catch (e: any) {
            clearTimeout(timer);
            if (e?.name === "AbortError") {
              return { error: "Image generation timed out. Server may be unreachable." };
            }
            return { error: `Image generation failed: ${e?.message || String(e)}` };
          }
        },
      },
    ],
  },
  // Video generation removed for Qualcomm bounty build (stability-first).
  // Keep image + web search; local models are the focus.
];

const loadedPlugins: Map<string, Plugin> = new Map();

export async function initializePlugins(): Promise<void> {
  for (const plugin of builtinPlugins) {
    loadedPlugins.set(plugin.id, plugin);
  }
  
  try {
    const registryJson = await AsyncStorage.getItem(PLUGINS_KEY);
    if (registryJson) {
      const registry: PluginRegistry = JSON.parse(registryJson);
      for (const pluginMeta of registry.plugins) {
        if (pluginMeta.source === "imported") {
          const builtin = builtinPlugins.find(p => p.id === pluginMeta.id);
          if (builtin) {
            loadedPlugins.set(pluginMeta.id, { ...builtin, enabled: pluginMeta.enabled });
          }
        }
      }
    }
  } catch (e) {
    console.error("Failed to load plugin registry:", e);
  }
}

export function getAllPlugins(): Plugin[] {
  return Array.from(loadedPlugins.values());
}

export function getEnabledPlugins(): Plugin[] {
  return Array.from(loadedPlugins.values()).filter(p => p.enabled);
}

export function getAllTools(): Tool[] {
  const tools: Tool[] = [];
  for (const plugin of getEnabledPlugins()) {
    tools.push(...plugin.tools);
  }
  return tools;
}

export function getTool(name: string): Tool | undefined {
  for (const plugin of getEnabledPlugins()) {
    const tool = plugin.tools.find(t => t.name === name);
    if (tool) return tool;
  }
  return undefined;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ success: boolean; result?: unknown; error?: string }> {
  const tool = getTool(name);
  if (!tool) {
    return { success: false, error: `Tool '${name}' not found` };
  }
  
  try {
    const result = await tool.execute(args);
    return { success: true, result };
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

export async function enablePlugin(id: string): Promise<void> {
  const plugin = loadedPlugins.get(id);
  if (plugin) {
    plugin.enabled = true;
    await savePluginRegistry();
  }
}

export async function disablePlugin(id: string): Promise<void> {
  const plugin = loadedPlugins.get(id);
  if (plugin) {
    plugin.enabled = false;
    await savePluginRegistry();
  }
}

export async function importPlugin(pluginJson: string): Promise<Plugin> {
  const pluginData = JSON.parse(pluginJson);
  
  if (!pluginData.id || !pluginData.name || !pluginData.tools) {
    throw new Error("Invalid plugin format");
  }
  
  const tools: Tool[] = pluginData.tools.map((t: any) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters || [],
    execute: async (args: Record<string, unknown>) => {
      console.log(`Executing imported tool: ${t.name}`, args);
      return { status: "executed", tool: t.name, args };
    },
  }));
  
  const plugin: Plugin = {
    id: pluginData.id,
    name: pluginData.name,
    description: pluginData.description || "",
    version: pluginData.version || "1.0.0",
    author: pluginData.author,
    enabled: true,
    source: "imported",
    tools,
  };
  
  loadedPlugins.set(plugin.id, plugin);
  await savePluginRegistry();
  
  return plugin;
}

async function savePluginRegistry(): Promise<void> {
  const plugins = Array.from(loadedPlugins.values()).map(p => ({
    id: p.id,
    name: p.name,
    description: p.description,
    version: p.version,
    author: p.author,
    enabled: p.enabled,
    source: p.source,
  }));
  
  const registry: PluginRegistry = {
    plugins,
    lastUpdated: Date.now(),
  };
  
  await AsyncStorage.setItem(PLUGINS_KEY, JSON.stringify(registry));
}

export function getToolsForAI(): Array<{
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required: string[];
    };
  };
}> {
  const tools = getAllTools();
  
  return tools.map(tool => ({
    type: "function" as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: "object",
        properties: tool.parameters.reduce((acc, param) => {
          acc[param.name] = {
            type: param.type,
            description: param.description,
          };
          return acc;
        }, {} as Record<string, unknown>),
        required: tool.parameters.filter(p => p.required).map(p => p.name),
      },
    },
  }));
}
