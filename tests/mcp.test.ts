import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { listen } from "./support.ts";

const TOOLS = [
  "get_world_status",
  "get_service_health",
  "query_logs",
  "request_approval",
  "restore_service",
  "get_pending_orders",
  "check_inventory",
  "reroute_delivery",
  "audit_credentials",
  "revoke_credential",
];

describe("streamable HTTP MCP", () => {
  it("lists tools and calls them against the live server", async () => {
    const server = await listen();
    const client = new Client({ name: "santaops-test", version: "1.0.0" });
    try {
      const transport = new StreamableHTTPClientTransport(new URL(`${server.base}/mcp`));
      await client.connect(transport);
      const listed = await client.listTools();
      for (const name of TOOLS) {
        assert.equal(listed.tools.some((tool) => tool.name === name), true, name);
      }

      const status = await client.callTool({ name: "get_world_status", arguments: {} });
      const statusText = textOf(status);
      assert.equal(status.isError, false);
      assert.match(statusText, /"readiness":100/);

      await fetch(`${server.base}/api/disaster`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "blizzard-factory-outage" }),
      });
      const health = await client.callTool({ name: "get_service_health", arguments: { service: "factory" } });
      assert.match(textOf(health), /"health":"offline"/);

      const denied = await client.callTool({
        name: "restore_service",
        arguments: { service: "factory", approvalId: "appr-0000" },
      });
      assert.equal(denied.isError, true);
      assert.match(textOf(denied), /Unknown approvalId/);

      const missingSession = await fetch(`${server.base}/mcp`);
      assert.equal(missingSession.status, 400);
      const missingDelete = await fetch(`${server.base}/mcp`, { method: "DELETE" });
      assert.equal(missingDelete.status, 400);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("requires the bearer token only when SANTAOPS_MCP_TOKEN is set", async () => {
    const previous = process.env.SANTAOPS_MCP_TOKEN;
    process.env.SANTAOPS_MCP_TOKEN = "test-mcp-token-not-a-real-secret";
    const server = await listen();
    const client = new Client({ name: "santaops-auth-test", version: "1.0.0" });
    try {
      const denied = await fetch(`${server.base}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
      });
      assert.equal(denied.status, 401);
      const transport = new StreamableHTTPClientTransport(new URL(`${server.base}/mcp`), {
        requestInit: { headers: { Authorization: "Bearer test-mcp-token-not-a-real-secret" } },
      });
      await client.connect(transport);
      const listed = await client.listTools();
      assert.ok(listed.tools.length >= 10);
    } finally {
      await client.close();
      await server.close();
      if (previous === undefined) delete process.env.SANTAOPS_MCP_TOKEN;
      else process.env.SANTAOPS_MCP_TOKEN = previous;
    }
  });
});

function textOf(result: { content?: unknown }): string {
  const content = Array.isArray(result.content) ? result.content : [];
  const block = content.find((item) => item && typeof item === "object" && "text" in item) as { text?: string } | undefined;
  return block?.text ?? "";
}
