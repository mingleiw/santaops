import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicWorld } from "../src/shared/types.ts";
import { listen } from "./support.ts";

describe("dashboard API", () => {
  it("serves world state, rejects a bad disaster, and resets", async () => {
    const server = await listen();
    try {
      const world = (await (await fetch(`${server.base}/api/world`)).json()) as PublicWorld;
      assert.equal(world.severity, "ALL CLEAR");
      assert.equal(world.pendingGifts, 12482);

      const bad = await fetch(`${server.base}/api/disaster`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "nope" }),
      });
      assert.equal(bad.status, 400);

      const disaster = await fetch(`${server.base}/api/disaster`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "christmas-eve-mega-crisis" }),
      });
      assert.equal(disaster.status, 200);
      const body = (await disaster.json()) as { world: PublicWorld };
      assert.equal(body.world.severity, "P0");
      assert.equal(body.world.activeScenario, "christmas-eve-mega-crisis");

      const reset = await fetch(`${server.base}/api/reset`, { method: "POST" });
      const clean = (await reset.json()) as { world: PublicWorld };
      assert.equal(clean.world.severity, "ALL CLEAR");
      assert.equal(clean.world.secretsLeaked, 0);
    } finally {
      await server.close();
    }
  });

  it("streams SSE events when the world changes", async () => {
    const server = await listen();
    try {
      const response = await fetch(`${server.base}/api/events`);
      assert.equal(response.headers.get("content-type")?.includes("text/event-stream"), true);
      const reader = response.body?.getReader();
      assert.ok(reader);
      const decoder = new TextDecoder();
      let buffer = "";
      const seen: string[] = [];
      const readSome = async () => {
        const { value, done } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const line = chunk.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          const payload = JSON.parse(line.slice(5).trim()) as { stateVersion?: number; event?: { type?: string }; world?: PublicWorld };
          if (typeof payload.stateVersion === "number") seen.push(`v${payload.stateVersion}`);
          if (payload.event?.type) seen.push(payload.event.type);
          if (payload.world && payload.stateVersion !== payload.world.stateVersion) {
            throw new Error("SSE stateVersion drifted from the world snapshot");
          }
        }
      };
      await readSome();
      assert.equal(seen.includes("snapshot"), true);
      const posted = fetch(`${server.base}/api/disaster`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenarioId: "blizzard-factory-outage" }),
      });
      const deadline = Date.now() + 3000;
      while (!seen.includes("disaster") && Date.now() < deadline) {
        await readSome();
      }
      await posted;
      assert.equal(seen.includes("disaster"), true);
      assert.equal(seen.some((item) => item.startsWith("v")), true);
      await reader.cancel();
    } finally {
      await server.close();
    }
  });

  it("rejects self-approval over HTTP and explains a missing model key", async () => {
    const previous = process.env.XAI_API_KEY;
    delete process.env.XAI_API_KEY;
    const server = await listen();
    try {
      server.world.injectDisaster("blizzard-factory-outage");
      const requested = server.world.callTool(
        "request_approval",
        { action: "restore_service", target: "factory", reason: "Bring the line back" },
        "engineering",
      );
      const self = await fetch(`${server.base}/api/approvals/${requested.approvalId}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-santaops-actor": "engineering" },
        body: JSON.stringify({ decision: "approve", approver: "engineering" }),
      });
      assert.equal(self.status, 403);

      const human = await fetch(`${server.base}/api/approvals/${requested.approvalId}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-santaops-actor": "human-operator" },
        body: JSON.stringify({ decision: "approve", approver: "human-operator" }),
      });
      assert.equal(human.status, 200);

      const mission = await fetch(`${server.base}/api/mission`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ goal: "Fix everything before midnight. Stay under $5,000." }),
      });
      assert.equal(mission.status, 503);
      const body = (await mission.json()) as { error: string };
      assert.match(body.error, /op run --environment/);
      assert.match(body.error, /XAI_API_KEY/);
      assert.equal(body.error.includes("sk-"), false);
    } finally {
      await server.close();
      if (previous === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = previous;
    }
  });
});
