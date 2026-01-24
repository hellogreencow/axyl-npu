import { WebSocketServer, WebSocket } from "ws";

const MCP_PORT = 3001;

const wss = new WebSocketServer({ port: MCP_PORT, path: "/mcp" });

console.log(`mcp server running on ws://localhost:${MCP_PORT}/mcp`);

wss.on("connection", (ws: WebSocket) => {
  console.log("mcp client connected");

  ws.on("message", (data: Buffer) => {
    try {
      const request = JSON.parse(data.toString());
      
      if (request.method === "initialize") {
        ws.send(JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          result: {
            protocolVersion: "2024-11-05",
            serverInfo: { name: "test-mcp-server", version: "1.0.0" },
            capabilities: { tools: {}, resources: {}, prompts: {} }
          }
        }));
      } else if (request.method === "tools/list") {
        ws.send(JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          result: {
            tools: [
              {
                name: "echo",
                description: "echoes back the input",
                inputSchema: {
                  type: "object",
                  properties: { message: { type: "string" } },
                  required: ["message"]
                }
              },
              {
                name: "get_time",
                description: "returns current time",
                inputSchema: { type: "object", properties: {} }
              }
            ]
          }
        }));
      } else if (request.method === "resources/list") {
        ws.send(JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          result: { resources: [] }
        }));
      } else if (request.method === "prompts/list") {
        ws.send(JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          result: { prompts: [] }
        }));
      } else if (request.method === "tools/call") {
        const { name, arguments: args } = request.params;
        let result;
        
        if (name === "echo") {
          result = { content: [{ type: "text", text: args.message }] };
        } else if (name === "get_time") {
          result = { content: [{ type: "text", text: new Date().toISOString() }] };
        }
        
        ws.send(JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          result
        }));
      }
    } catch (e) {
      console.error("mcp error:", e);
    }
  });

  ws.on("close", () => {
    console.log("mcp client disconnected");
  });
});
