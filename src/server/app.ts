import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import { DISASTERS, HUMAN_OPERATOR, type AgentRole, type AgentRunState, type WorkshopRoom } from "../shared/types.js";
import { missingKeyMessage, startMission } from "./mission.js";
import { mountMcp } from "./mcp.js";
import { createWorld, type World } from "./world.js";


// File wins whenever GROKBOT_WEBHOOK_SECRET_FILE is set, including when the
// file is missing or empty. The env var is only used when that file variable is unset.
function readWebhookSecret(): string {
  const secretFile = process.env.GROKBOT_WEBHOOK_SECRET_FILE?.trim();
  if (secretFile) {
    try {
      return fs.readFileSync(secretFile, "utf8").trim();
    } catch {
      return "";
    }
  }
  return process.env.GROKBOT_WEBHOOK_SECRET?.trim() ?? "";
}

export function notifyGrokBotWebhook(world: World, goal: string): void {
  const url = process.env.GROKBOT_WEBHOOK_URL?.trim();
  if (!url) return;
  const secret = readWebhookSecret();
  if (!secret) return;
  const snapshot = world.toPublic();
  const body = JSON.stringify({
    event: "santaops.mission.dispatched",
    ts: new Date().toISOString(),
    goal,
    readiness: snapshot.readiness,
    blockedGifts: snapshot.blockedGifts,
    budget: snapshot.budget,
    activeIncidents: snapshot.incidents.filter((i) => i.status === "open").map((i) => ({ id: i.id, title: i.title, severity: i.severity })),
    onePasswordVault: {
      vaultName: snapshot.onePasswordVault.vaultName,
      plaintextSecretsExposed: snapshot.onePasswordVault.plaintextSecretsExposed,
      interceptsBlocked: snapshot.onePasswordVault.intercepts.length,
    },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  void fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SantaOps-Signature": `t=${t},v1=${v1}`,
    },
    body,
  }).catch(() => {});
}

export interface AppOptions {
  enableClient?: boolean;
  world?: World;
}

export interface SantaApp {
  app: Express;
  world: World;
}

export function createApp(options: AppOptions = {}): SantaApp {
  const world = options.world ?? createWorld();
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  app.get("/api/world", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(world.toPublic());
  });

  app.get("/api/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform, no-store");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    const send = (event: { seq: number; type: string; ts: string; summary: string; stateVersion?: number }) => {
      if (res.writableEnded || res.destroyed) return;
      const snapshot = world.toPublic();
      res.write(`id: ${snapshot.stateVersion}\ndata: ${JSON.stringify({ stateVersion: snapshot.stateVersion, event, world: snapshot })}\n\n`);
    };
    const snapshot = world.toPublic();
    send({
      seq: snapshot.stateVersion,
      type: "snapshot",
      ts: new Date().toISOString(),
      summary: "Connected to the simulated workshop.",
      stateVersion: snapshot.stateVersion,
    });
    const unsubscribe = world.subscribe((event) => {
      try {
        send(event);
      } catch {
        unsubscribe();
      }
    });
    const ping = setInterval(() => {
      if (res.writableEnded || res.destroyed) return;
      res.write(": ping\n\n");
    }, 15000);
    res.on("close", () => {
      clearInterval(ping);
      unsubscribe();
    });
  });

  app.post("/api/disaster", (req, res) => {
    const scenarioId = typeof req.body?.scenarioId === "string" ? req.body.scenarioId : "";
    const result = world.injectDisaster(scenarioId);
    if (!result.ok) {
      res.status(400).json({ ...result, scenarios: DISASTERS.map((item) => item.id) });
      return;
    }
    res.json({ ok: true, incident: result.incident, world: world.toPublic() });
  });

  app.post("/api/reset", (_req, res) => {
    const snapshot = world.reset();
    res.json({ ok: true, world: snapshot });
  });

  app.get("/api/approvals", (_req, res) => {
    res.json({ approvals: world.toPublic().approvals });
  });

  app.post("/api/approvals/:id", (req, res) => {
    const actor = req.header("x-santaops-actor") || (typeof req.body?.approver === "string" ? req.body.approver : "");
    const result = world.decideApproval(req.params.id, req.body?.decision, actor);
    res.status(result.statusCode).json({ ...result, world: world.toPublic() });
  });

  app.get("/api/mission", (_req, res) => {
    res.json(world.toPublic().mission);
  });

  app.post("/api/spotlight", (req, res) => {
    const role = req.body?.role;
    const state = req.body?.state;
    const roles = ["chief", "engineering", "logistics", "security"];
    const states = ["idle", "thinking", "calling_tool", "awaiting_approval", "complete", "error"];
    const rooms = ["hearth", "factory", "registry", "warehouse", "delivery"];
    if (!roles.includes(role) || !states.includes(state)) {
      res.status(400).json({ ok: false, error: "Unknown role or state." });
      return;
    }
    const room = rooms.includes(req.body?.room) ? req.body.room : undefined;
    const statusText = typeof req.body?.statusText === "string" ? req.body.statusText : undefined;
    world.setAgent(
      role as AgentRole,
      state as AgentRunState,
      typeof req.body?.message === "string" ? req.body.message : undefined,
      room as WorkshopRoom | undefined,
      statusText,
    );
    res.json({ ok: true, world: world.toPublic() });
  });

  app.post("/api/mission", (req, res) => {
    if (!process.env.XAI_API_KEY) {
      res.status(503).json({ ok: false, error: missingKeyMessage() });
      return;
    }
    if (world.missionRunning()) {
      res.status(409).json({ ok: false, error: "A mission is already in progress." });
      return;
    }
    const goal =
      typeof req.body?.goal === "string" && req.body.goal.trim()
        ? req.body.goal.trim().slice(0, 500)
        : "Fix everything before midnight. Stay under $5,000.";
    startMission(world, goal);
    notifyGrokBotWebhook(world, goal);
    res.status(202).json({ ok: true, mission: world.toPublic().mission });
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ ok: false, error: "Not found" });
  });

  mountMcp(app, world);

  if (options.enableClient !== false && process.env.NODE_ENV === "production") {
    const clientDir = path.resolve(process.cwd(), "dist/client");
    app.use(express.static(clientDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (req.path.startsWith("/api") || req.path.startsWith("/mcp")) {
        next();
        return;
      }
      res.sendFile(path.join(clientDir, "index.html"), (error) => {
        if (error) next();
      });
    });
  }

  return { app, world };
}

export { HUMAN_OPERATOR };
