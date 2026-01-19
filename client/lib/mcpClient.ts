import AsyncStorage from "@react-native-async-storage/async-storage";

const MCP_SERVERS_KEY = "@jarvis_mcp_servers";

export interface MCPServer {
  id: string;
  name: string;
  url: string;
  description?: string;
  enabled: boolean;
  status: "connected" | "disconnected" | "error";
  lastConnected?: number;
  tools: MCPTool[];
  resources: MCPResource[];
  prompts: MCPPrompt[];
}

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface MCPPrompt {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

interface MCPRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

interface MCPResponse {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

let requestId = 0;
const connectedServers: Map<string, WebSocket> = new Map();
const serverStates: Map<string, MCPServer> = new Map();

function getNextId(): number {
  return ++requestId;
}

export async function getSavedServers(): Promise<MCPServer[]> {
  try {
    const json = await AsyncStorage.getItem(MCP_SERVERS_KEY);
    if (!json) return [];
    return JSON.parse(json);
  } catch (e) {
    console.error("Failed to load MCP servers:", e);
    return [];
  }
}

export async function saveServers(servers: MCPServer[]): Promise<void> {
  await AsyncStorage.setItem(MCP_SERVERS_KEY, JSON.stringify(servers));
}

export async function addMCPServer(
  name: string,
  url: string,
  description?: string
): Promise<MCPServer> {
  const servers = await getSavedServers();
  
  const server: MCPServer = {
    id: Date.now().toString(36) + Math.random().toString(36).substring(2),
    name,
    url,
    description,
    enabled: true,
    status: "disconnected",
    tools: [],
    resources: [],
    prompts: [],
  };
  
  servers.push(server);
  await saveServers(servers);
  serverStates.set(server.id, server);
  
  return server;
}

export async function removeMCPServer(id: string): Promise<void> {
  const servers = await getSavedServers();
  const filtered = servers.filter(s => s.id !== id);
  await saveServers(filtered);
  
  const ws = connectedServers.get(id);
  if (ws) {
    ws.close();
    connectedServers.delete(id);
  }
  serverStates.delete(id);
}

export async function connectToServer(serverId: string): Promise<MCPServer> {
  const servers = await getSavedServers();
  const serverConfig = servers.find(s => s.id === serverId);
  
  if (!serverConfig) {
    throw new Error(`Server ${serverId} not found`);
  }
  
  return new Promise((resolve, reject) => {
    try {
      const ws = new WebSocket(serverConfig.url);
      
      ws.onopen = async () => {
        connectedServers.set(serverId, ws);
        
        try {
          const initResult = await sendRequest(serverId, "initialize", {
            protocolVersion: "2024-11-05",
            capabilities: {
              roots: { listChanged: true },
              sampling: {},
            },
            clientInfo: {
              name: "Jarvis",
              version: "1.0.0",
            },
          });
          
          await sendNotification(serverId, "notifications/initialized", {});
          
          const [toolsResult, resourcesResult, promptsResult] = await Promise.all([
            sendRequest(serverId, "tools/list", {}).catch(() => ({ tools: [] })),
            sendRequest(serverId, "resources/list", {}).catch(() => ({ resources: [] })),
            sendRequest(serverId, "prompts/list", {}).catch(() => ({ prompts: [] })),
          ]);
          
          const server: MCPServer = {
            ...serverConfig,
            status: "connected",
            lastConnected: Date.now(),
            tools: (toolsResult as any).tools || [],
            resources: (resourcesResult as any).resources || [],
            prompts: (promptsResult as any).prompts || [],
          };
          
          serverStates.set(serverId, server);
          
          const allServers = await getSavedServers();
          const updatedServers = allServers.map(s => 
            s.id === serverId ? server : s
          );
          await saveServers(updatedServers);
          
          resolve(server);
        } catch (e) {
          ws.close();
          reject(e);
        }
      };
      
      ws.onerror = (error) => {
        const server: MCPServer = {
          ...serverConfig,
          status: "error",
          tools: [],
          resources: [],
          prompts: [],
        };
        serverStates.set(serverId, server);
        reject(new Error("WebSocket connection failed"));
      };
      
      ws.onclose = () => {
        connectedServers.delete(serverId);
        const current = serverStates.get(serverId);
        if (current) {
          current.status = "disconnected";
        }
      };
      
    } catch (e) {
      reject(e);
    }
  });
}

export async function disconnectFromServer(serverId: string): Promise<void> {
  const ws = connectedServers.get(serverId);
  if (ws) {
    ws.close();
    connectedServers.delete(serverId);
  }
  
  const server = serverStates.get(serverId);
  if (server) {
    server.status = "disconnected";
  }
}

function sendRequest(
  serverId: string,
  method: string,
  params: Record<string, unknown>
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const ws = connectedServers.get(serverId);
    if (!ws) {
      reject(new Error("Not connected to server"));
      return;
    }
    
    const id = getNextId();
    const request: MCPRequest = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };
    
    const timeout = setTimeout(() => {
      reject(new Error("Request timeout"));
    }, 30000);
    
    const handler = (event: MessageEvent) => {
      try {
        const response: MCPResponse = JSON.parse(event.data);
        if (response.id === id) {
          clearTimeout(timeout);
          ws.removeEventListener("message", handler);
          
          if (response.error) {
            reject(new Error(response.error.message));
          } else {
            resolve(response.result);
          }
        }
      } catch (e) {
      }
    };
    
    ws.addEventListener("message", handler);
    ws.send(JSON.stringify(request));
  });
}

function sendNotification(
  serverId: string,
  method: string,
  params: Record<string, unknown>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = connectedServers.get(serverId);
    if (!ws) {
      reject(new Error("Not connected to server"));
      return;
    }
    
    const notification = {
      jsonrpc: "2.0",
      method,
      params,
    };
    
    ws.send(JSON.stringify(notification));
    resolve();
  });
}

export async function callMCPTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  return sendRequest(serverId, "tools/call", {
    name: toolName,
    arguments: args,
  });
}

export async function readMCPResource(
  serverId: string,
  uri: string
): Promise<unknown> {
  return sendRequest(serverId, "resources/read", { uri });
}

export async function getMCPPrompt(
  serverId: string,
  promptName: string,
  args?: Record<string, unknown>
): Promise<unknown> {
  return sendRequest(serverId, "prompts/get", {
    name: promptName,
    arguments: args,
  });
}

export function getConnectedServers(): MCPServer[] {
  return Array.from(serverStates.values()).filter(s => s.status === "connected");
}

export function getAllMCPTools(): Array<{
  serverId: string;
  serverName: string;
  tool: MCPTool;
}> {
  const tools: Array<{
    serverId: string;
    serverName: string;
    tool: MCPTool;
  }> = [];
  
  for (const server of getConnectedServers()) {
    for (const tool of server.tools) {
      tools.push({
        serverId: server.id,
        serverName: server.name,
        tool,
      });
    }
  }
  
  return tools;
}

export async function initializeMCP(): Promise<void> {
  const servers = await getSavedServers();
  
  for (const server of servers) {
    serverStates.set(server.id, {
      ...server,
      status: "disconnected",
    });
    
    if (server.enabled) {
      try {
        await connectToServer(server.id);
      } catch (e) {
        console.log(`Failed to connect to MCP server ${server.name}:`, e);
      }
    }
  }
}

export const POPULAR_MCP_SERVERS = [
  {
    name: "Filesystem",
    description: "Read and write files on your device",
    url: "ws://localhost:3001/mcp",
  },
  {
    name: "GitHub",
    description: "Interact with GitHub repositories",
    url: "ws://localhost:3002/mcp",
  },
  {
    name: "Brave Search",
    description: "Search the web using Brave",
    url: "ws://localhost:3003/mcp",
  },
  {
    name: "Puppeteer",
    description: "Browser automation and web scraping",
    url: "ws://localhost:3004/mcp",
  },
  {
    name: "SQLite",
    description: "Query local SQLite databases",
    url: "ws://localhost:3005/mcp",
  },
  {
    name: "Memory",
    description: "Persistent knowledge graph memory",
    url: "ws://localhost:3006/mcp",
  },
];
