import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { Express, Request, Response } from "express";
import { TOOL_DESCRIPTIONS, TOOL_NAMES, toolSchemas, type ToolName } from "./catalog.js";
import type { World } from "./world.js";

function unauthorized(res: Response): void {
  res.status(401).json({
    jsonrpc: "2.0",
    error: { code: -32001, message: "Unauthorized" },
    id: null,
  });
}

function authorized(req: Request): boolean {
  const token = process.env.SANTAOPS_MCP_TOKEN;
  if (!token) return true;
  return req.header("authorization") === `Bearer ${token}`;
}

function buildServer(world: World): McpServer {
  const mcp = new McpServer({ name: "santaops", version: "1.0.0" });
  for (const name of TOOL_NAMES) {
    register(mcp, world, name);
  }
  return mcp;
}

function register(mcp: McpServer, world: World, name: ToolName): void {
  const description = TOOL_DESCRIPTIONS[name];
  const shape = toolSchemas[name].shape;
  mcp.registerTool(
    name,
    {
      description,
      inputSchema: shape,
    },
    async (args: unknown) => {
      const result = world.callTool(name, args ?? {}, "mcp-client");
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
        isError: result.ok === false,
      };
    },
  );
}

export function mountMcp(app: Express, world: World): void {
  const sessions = new Map<string, StreamableHTTPServerTransport>();

  app.post("/mcp", async (req, res) => {
    if (!authorized(req)) {
      unauthorized(res);
      return;
    }
    const sessionHeader = req.header("mcp-session-id");
    try {
      const existing = sessionHeader ? sessions.get(sessionHeader) : undefined;
      if (existing) {
        await existing.handleRequest(req, res, req.body);
        return;
      }
      if (!sessionHeader && isInitializeRequest(req.body)) {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sessionId) => {
            sessions.set(sessionId, transport);
          },
        });
        transport.onclose = () => {
          const sessionId = transport.sessionId;
          if (sessionId) sessions.delete(sessionId);
        };
        const mcp = buildServer(world);
        await mcp.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }
      if (sessionHeader) {
        res.status(404).json({
          jsonrpc: "2.0",
          error: { code: -32001, message: "Session not found" },
          id: null,
        });
        return;
      }
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Bad Request: No valid session ID provided" },
        id: null,
      });
    } catch {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  app.get("/mcp", async (req, res) => {
    if (!authorized(req)) {
      unauthorized(res);
      return;
    }
    const sessionHeader = req.header("mcp-session-id");
    if (!sessionHeader) {
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Missing session ID" },
        id: null,
      });
      return;
    }
    const transport = sessions.get(sessionHeader);
    if (!transport) {
      res.status(404).json({
        jsonrpc: "2.0",
        error: { code: -32001, message: "Session not found" },
        id: null,
      });
      return;
    }
    await transport.handleRequest(req, res);
  });

  app.delete("/mcp", async (req, res) => {
    if (!authorized(req)) {
      unauthorized(res);
      return;
    }
    const sessionHeader = req.header("mcp-session-id");
    if (!sessionHeader) {
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Missing session ID" },
        id: null,
      });
      return;
    }
    const transport = sessions.get(sessionHeader);
    if (!transport) {
      res.status(404).json({
        jsonrpc: "2.0",
        error: { code: -32001, message: "Session not found" },
        id: null,
      });
      return;
    }
    await transport.handleRequest(req, res);
  });
}
