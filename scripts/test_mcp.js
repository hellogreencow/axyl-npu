const WebSocket = require('ws');

async function testMCPServer(name, url) {
  console.log(`testing mcp server: ${name} (${url})...`);
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const timeout = setTimeout(() => {
      console.log(`❌ ${name}: connection timed out`);
      ws.close();
      resolve(false);
    }, 3000);

    ws.on('open', () => {
      console.log(`✅ ${name}: connected!`);
      const initRequest = {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "test-client", version: "1.0.0" }
        }
      };
      ws.send(JSON.stringify(initRequest));
    });

    ws.on('message', (data) => {
      try {
        const response = JSON.parse(data.toString());
        if (response.id === 1) {
          console.log(`✅ ${name}: received initialization response`);
          clearTimeout(timeout);
          ws.close();
          resolve(true);
        }
      } catch (e) {
        console.log(`❌ ${name}: invalid json`);
      }
    });

    ws.on('error', (err) => {
      console.log(`❌ ${name}: connection failed - ${err.message}`);
      clearTimeout(timeout);
      resolve(false);
    });
  });
}

const serversToTest = [
  { name: "filesystem", url: "ws://localhost:3001/mcp" },
  { name: "github", url: "ws://localhost:3002/mcp" },
  { name: "brave-search", url: "ws://localhost:3003/mcp" }
];

async function runTests() {
  console.log("starting mcp tests...");
  for (const server of serversToTest) {
    await testMCPServer(server.name, server.url);
  }
}

runTests();
