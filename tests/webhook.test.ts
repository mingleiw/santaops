import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { notifyGrokBotWebhook } from "../src/server/app.ts";
import { createWorld } from "../src/server/world.ts";

const WEBHOOK_ENV = ["GROKBOT_WEBHOOK_URL", "GROKBOT_WEBHOOK_SECRET", "GROKBOT_WEBHOOK_SECRET_FILE"] as const;

function restoreEnv(previous: Record<string, string | undefined>): void {
  for (const key of WEBHOOK_ENV) {
    const value = previous[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function snapshotEnv(): Record<string, string | undefined> {
  return Object.fromEntries(WEBHOOK_ENV.map((key) => [key, process.env[key]]));
}

interface CapturedPost {
  url: string;
  method: string;
  body: string;
  signature: string | null;
  contentType: string | null;
}

async function capturePost(run: () => void): Promise<CapturedPost | undefined> {
  const original = globalThis.fetch;
  let captured: CapturedPost | undefined;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    captured = {
      url: String(input),
      method: init?.method ?? "",
      body: typeof init?.body === "string" ? init.body : "",
      signature: headers.get("X-SantaOps-Signature"),
      contentType: headers.get("Content-Type"),
    };
    return new Response("ok", { status: 204 });
  }) as typeof fetch;
  try {
    run();
    await Promise.resolve();
    return captured;
  } finally {
    globalThis.fetch = original;
  }
}

function assertSignature(secret: string, post: CapturedPost): void {
  assert.equal(post.url, "https://hooks.example/santaops");
  assert.equal(post.method, "POST");
  assert.equal(post.contentType, "application/json");
  const match = /^t=(\d+),v1=([0-9a-f]+)$/.exec(post.signature ?? "");
  assert.ok(match);
  const expected = crypto.createHmac("sha256", secret).update(`${match[1]}.${post.body}`).digest("hex");
  assert.equal(match[2], expected);
  const payload = JSON.parse(post.body) as { event: string; goal: string };
  assert.equal(payload.event, "santaops.mission.dispatched");
  assert.equal(payload.goal, "Keep the sleigh flying");
}

describe("mission dispatch webhook", () => {
  const previous = snapshotEnv();

  afterEach(() => {
    restoreEnv(previous);
  });

  it("signs with GROKBOT_WEBHOOK_SECRET when no secret file is configured", async () => {
    delete process.env.GROKBOT_WEBHOOK_SECRET_FILE;
    process.env.GROKBOT_WEBHOOK_URL = "https://hooks.example/santaops";
    process.env.GROKBOT_WEBHOOK_SECRET = "env-signing-secret";
    const post = await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying"));
    assert.ok(post);
    assertSignature("env-signing-secret", post);
  });

  it("keeps the file secret when GROKBOT_WEBHOOK_SECRET_FILE is set", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "santaops-webhook-"));
    const file = path.join(dir, "secret");
    fs.writeFileSync(file, "file-signing-secret\n");
    process.env.GROKBOT_WEBHOOK_URL = "https://hooks.example/santaops";
    process.env.GROKBOT_WEBHOOK_SECRET = "env-signing-secret";
    process.env.GROKBOT_WEBHOOK_SECRET_FILE = file;
    try {
      const post = await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying"));
      assert.ok(post);
      assertSignature("file-signing-secret", post);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not fall back to the env secret when the secret file cannot be read", async () => {
    process.env.GROKBOT_WEBHOOK_URL = "https://hooks.example/santaops";
    process.env.GROKBOT_WEBHOOK_SECRET = "env-signing-secret";
    process.env.GROKBOT_WEBHOOK_SECRET_FILE = path.join(os.tmpdir(), "santaops-missing-webhook-secret");
    const post = await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying"));
    assert.equal(post, undefined);
  });

  it("does not fall back to the env secret when the secret file is empty", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "santaops-webhook-"));
    const file = path.join(dir, "secret");
    fs.writeFileSync(file, " \n");
    process.env.GROKBOT_WEBHOOK_URL = "https://hooks.example/santaops";
    process.env.GROKBOT_WEBHOOK_SECRET = "env-signing-secret";
    process.env.GROKBOT_WEBHOOK_SECRET_FILE = file;
    try {
      const post = await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying"));
      assert.equal(post, undefined);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not send when the URL or the secret is missing", async () => {
    delete process.env.GROKBOT_WEBHOOK_SECRET_FILE;
    delete process.env.GROKBOT_WEBHOOK_SECRET;
    process.env.GROKBOT_WEBHOOK_URL = "https://hooks.example/santaops";
    assert.equal(await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying")), undefined);

    delete process.env.GROKBOT_WEBHOOK_URL;
    process.env.GROKBOT_WEBHOOK_SECRET = "env-signing-secret";
    assert.equal(await capturePost(() => notifyGrokBotWebhook(createWorld(), "Keep the sleigh flying")), undefined);
  });
});
