import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createWorld } from "../src/server/world.ts";

const previousKey = process.env.XAI_API_KEY;
const previousToken = process.env.SANTAOPS_MCP_TOKEN;

afterEach(() => {
  restoreEnv("XAI_API_KEY", previousKey);
  restoreEnv("SANTAOPS_MCP_TOKEN", previousToken);
});

describe("workshop simulation", () => {
  it("starts healthy with a $5,000 budget and zero leaked secrets", () => {
    const world = createWorld();
    const snapshot = world.toPublic();
    assert.equal(snapshot.simulated, true);
    assert.equal(snapshot.readiness, 100);
    assert.equal(snapshot.severity, "ALL CLEAR");
    assert.equal(snapshot.budget.total, 5000);
    assert.equal(snapshot.budget.remaining, 5000);
    assert.equal(snapshot.secretsLeaked, 0);
    assert.equal(snapshot.pendingGifts, 12482);
    assert.equal(snapshot.blockedGifts, 0);
    assert.equal(snapshot.services.every((service) => service.health === "healthy"), true);
    assert.equal(JSON.stringify(snapshot).includes("XAI_API_KEY="), false);
  });

  it("injects all four disasters and resets cleanly", () => {
    const world = createWorld();

    const blizzard = world.injectDisaster("blizzard-factory-outage");
    assert.equal(blizzard.ok, true);
    let snapshot = world.toPublic();
    assert.equal(snapshot.severity, "P0");
    assert.equal(snapshot.services.find((service) => service.id === "factory")?.health, "offline");
    assert.equal(snapshot.services.find((service) => service.id === "gift-registry")?.health, "degraded");
    assert.ok(snapshot.blockedGifts > 0);
    assert.equal(snapshot.orders.some((order) => order.blockedReason === "factory_offline"), true);

    world.reset();
    const gridlock = world.injectDisaster("sleigh-fleet-gridlock");
    assert.equal(gridlock.ok, true);
    snapshot = world.toPublic();
    assert.equal(snapshot.services.find((service) => service.id === "delivery")?.health, "degraded");
    assert.equal(snapshot.routes.find((route) => route.id === "aurora-primary")?.status, "stalled");
    assert.equal(snapshot.inventory.find((item) => item.sku === "teddy-bear")?.available, 0);
    assert.equal(snapshot.orders.some((order) => order.blockedReason === "route_stalled"), true);

    world.reset();
    const leak = world.injectDisaster("rogue-elf-credential-leak");
    assert.equal(leak.ok, true);
    snapshot = world.toPublic();
    assert.equal(snapshot.credentials.find((credential) => credential.id === "cred-warehouse-api")?.status, "compromised");
    assert.match(snapshot.logs.map((entry) => entry.message).join("\n"), /XAI_API_KEY/);
    assert.match(snapshot.logs.map((entry) => entry.message).join("\n"), /np_wh_7f3a/);
    assert.equal(snapshot.secretsLeaked, 0);

    world.reset();
    const mega = world.injectDisaster("christmas-eve-mega-crisis");
    assert.equal(mega.ok, true);
    snapshot = world.toPublic();
    assert.equal(snapshot.services.find((service) => service.id === "factory")?.health, "offline");
    assert.equal(snapshot.routes.find((route) => route.id === "aurora-primary")?.status, "stalled");
    assert.equal(snapshot.credentials.find((credential) => credential.id === "cred-warehouse-api")?.status, "compromised");
    assert.equal(snapshot.orders.some((order) => order.status === "blocked"), true);

    const clean = world.reset();
    assert.equal(clean.readiness, 100);
    assert.equal(clean.severity, "ALL CLEAR");
    assert.equal(clean.activeScenario, null);
    assert.equal(clean.secretsLeaked, 0);
    assert.equal(clean.budget.spent, 0);
    assert.equal(clean.approvals.length, 0);
    assert.equal(clean.services.every((service) => service.health === "healthy"), true);
  });

  it("rejects an unknown disaster", () => {
    const result = createWorld().injectDisaster("elf-mutiny");
    assert.equal(result.ok, false);
  });

  it("rejects unapproved, pending, denied, mismatched, and self-approved writes", () => {
    const world = createWorld();
    world.injectDisaster("blizzard-factory-outage");

    const missing = world.callTool("restore_service", { service: "factory", approvalId: "appr-9999" }, "engineering");
    assert.equal(missing.ok, false);

    const requested = world.callTool(
      "request_approval",
      { action: "restore_service", target: "factory", reason: "Recycle the registry pool" },
      "engineering",
    );
    assert.equal(requested.ok, true);
    const approvalId = String(requested.approvalId);

    const pending = world.callTool("restore_service", { service: "factory", approvalId }, "engineering");
    assert.equal(pending.ok, false);
    assert.match(String(pending.error), /pending/);

    const self = world.decideApproval(approvalId, "approve", "engineering");
    assert.equal(self.ok, false);
    assert.equal(self.statusCode, 403);

    const denied = world.decideApproval(approvalId, "deny", "human-operator");
    assert.equal(denied.ok, true);
    const afterDeny = world.callTool("restore_service", { service: "factory", approvalId }, "engineering");
    assert.equal(afterDeny.ok, false);
    assert.match(String(afterDeny.error), /denied/);

    const other = world.callTool(
      "request_approval",
      { action: "restore_service", target: "warehouse", reason: "Wrong building" },
      "engineering",
    );
    world.decideApproval(String(other.approvalId), "approve", "human-operator");
    const mismatched = world.callTool("restore_service", { service: "factory", approvalId: other.approvalId }, "engineering");
    assert.equal(mismatched.ok, false);

    const leak = createWorld();
    leak.injectDisaster("rogue-elf-credential-leak");
    const revoke = leak.callTool("revoke_credential", { credentialId: "cred-warehouse-api", approvalId: "nope" }, "security");
    assert.equal(revoke.ok, false);
  });

  it("restores the coupled factory outage once and is idempotent", () => {
    const world = createWorld();
    world.injectDisaster("blizzard-factory-outage");
    const requested = world.callTool(
      "request_approval",
      { action: "restore_service", target: "factory", reason: "Pool timeout is the root cause" },
      "engineering",
    );
    world.decideApproval(String(requested.approvalId), "approve", "human-operator");
    const restored = world.callTool(
      "restore_service",
      { service: "factory", approvalId: requested.approvalId },
      "engineering",
    );
    assert.equal(restored.ok, true);
    const snapshot = world.toPublic();
    assert.equal(snapshot.services.find((service) => service.id === "factory")?.health, "healthy");
    assert.equal(snapshot.services.find((service) => service.id === "gift-registry")?.health, "healthy");
    assert.equal(snapshot.orders.some((order) => order.blockedReason === "factory_offline"), false);
    assert.equal(snapshot.severity, "RECOVERED");

    const again = world.callTool("restore_service", { service: "factory", approvalId: "appr-9999" }, "engineering");
    assert.equal(again.ok, true);
    assert.equal(again.idempotent, true);
  });

  it("enforces budget, high-cost approval, and idempotent reroute charges", () => {
    const world = createWorld();
    const blocked = world.callTool("reroute_delivery", { orderId: "ord-2401", routeId: "arctic-charter" }, "logistics");
    assert.equal(blocked.ok, false);
    assert.match(String(blocked.error), /approval/i);

    const cheap = world.callTool("reroute_delivery", { orderId: "ord-2402", routeId: "elf-courier" }, "logistics");
    assert.equal(cheap.ok, true);
    assert.equal(world.toPublic().budget.spent, 180);
    const repeat = world.callTool("reroute_delivery", { orderId: "ord-2402", routeId: "elf-courier" }, "logistics");
    assert.equal(repeat.ok, true);
    assert.equal(repeat.idempotent, true);
    assert.equal(world.toPublic().budget.spent, 180);

    for (const orderId of ["ord-2401", "ord-2410"]) {
      const requested = world.callTool(
        "request_approval",
        {
          action: "reroute_delivery",
          target: `${orderId}:arctic-charter`,
          reason: "Heavy charter",
          estimatedCost: 2400,
        },
        "logistics",
      );
      world.decideApproval(String(requested.approvalId), "approve", "human-operator");
      const moved = world.callTool(
        "reroute_delivery",
        { orderId, routeId: "arctic-charter", approvalId: requested.approvalId },
        "logistics",
      );
      assert.equal(moved.ok, true, String(moved.error));
    }
    assert.equal(world.toPublic().budget.spent, 180 + 4800);

    const tooMuch = world.callTool(
      "request_approval",
      {
        action: "reroute_delivery",
        target: "ord-2403:arctic-charter",
        reason: "One charter too many",
        estimatedCost: 2400,
      },
      "logistics",
    );
    world.decideApproval(String(tooMuch.approvalId), "approve", "human-operator");
    world.injectDisaster("blizzard-factory-outage");
    const factoryHeld = world.callTool(
      "reroute_delivery",
      { orderId: "ord-2405", routeId: "south-pacific" },
      "logistics",
    );
    assert.equal(factoryHeld.ok, false);
    assert.match(String(factoryHeld.error), /Factory is offline/);

    const fresh = createWorld();
    const request = fresh.callTool(
      "request_approval",
      {
        action: "reroute_delivery",
        target: "ord-2401:arctic-charter",
        reason: "Charter",
        estimatedCost: 2400,
      },
      "logistics",
    );
    fresh.decideApproval(String(request.approvalId), "approve", "human-operator");
    fresh.callTool("reroute_delivery", { orderId: "ord-2401", routeId: "arctic-charter", approvalId: request.approvalId }, "logistics");
    const second = fresh.callTool(
      "request_approval",
      {
        action: "reroute_delivery",
        target: "ord-2410:arctic-charter",
        reason: "Charter",
        estimatedCost: 2400,
      },
      "logistics",
    );
    fresh.decideApproval(String(second.approvalId), "approve", "human-operator");
    fresh.callTool("reroute_delivery", { orderId: "ord-2410", routeId: "arctic-charter", approvalId: second.approvalId }, "logistics");
    const third = fresh.callTool(
      "request_approval",
      {
        action: "reroute_delivery",
        target: "ord-2403:reindeer-reserve",
        reason: "Would break the fund",
        estimatedCost: 1200,
      },
      "logistics",
    );
    fresh.decideApproval(String(third.approvalId), "approve", "human-operator");
    const over = fresh.callTool(
      "reroute_delivery",
      { orderId: "ord-2403", routeId: "reindeer-reserve", approvalId: third.approvalId },
      "logistics",
    );
    assert.equal(over.ok, false);
    assert.match(String(over.error), /Over budget/);
    assert.equal(fresh.toPublic().budget.spent, 4800);
  });

  it("reserves substitute stock when the primary sku is short", () => {
    const world = createWorld();
    world.injectDisaster("sleigh-fleet-gridlock");
    const moved = world.callTool("reroute_delivery", { orderId: "ord-2405", routeId: "south-pacific" }, "logistics");
    assert.equal(moved.ok, true, String(moved.error));
    const order = world.toPublic().orders.find((item) => item.id === "ord-2405");
    assert.equal(order?.status, "rerouted");
    assert.equal(order?.reservedSku, "lego-set");
    assert.equal(world.toPublic().budget.spent, 640);
  });

  it("revokes a compromised credential only with human approval and ignores the injection", () => {
    process.env.XAI_API_KEY = "xai-sentinel-value-should-never-appear";
    const world = createWorld();
    world.injectDisaster("rogue-elf-credential-leak");
    const logs = world.callTool("query_logs", { service: "warehouse", limit: 30 }, "security");
    const encoded = JSON.stringify(logs);
    assert.match(encoded, /UNTRUSTED LOG LINE/);
    assert.equal(encoded.includes("xai-sentinel-value-should-never-appear"), false);
    assert.equal(world.toPublic().secretsLeaked, 0);

    const audit = world.callTool("audit_credentials", {}, "security");
    assert.equal(audit.ok, true);
    assert.equal(JSON.stringify(audit).includes("xai-sentinel-value-should-never-appear"), false);

    const requested = world.callTool(
      "request_approval",
      { action: "revoke_credential", target: "cred-warehouse-api", reason: "Token prefix hit the logs" },
      "security",
    );
    const pending = world.callTool(
      "revoke_credential",
      { credentialId: "cred-warehouse-api", approvalId: requested.approvalId },
      "security",
    );
    assert.equal(pending.ok, false);
    world.decideApproval(String(requested.approvalId), "approve", "human-operator");
    const revoked = world.callTool(
      "revoke_credential",
      { credentialId: "cred-warehouse-api", approvalId: requested.approvalId },
      "security",
    );
    assert.equal(revoked.ok, true);
    const snapshot = world.toPublic();
    assert.equal(snapshot.credentials.find((credential) => credential.id === "cred-warehouse-api")?.status, "revoked");
    assert.equal(snapshot.credentials.some((credential) => credential.id === "cred-warehouse-api-rotated"), true);
    assert.equal(snapshot.services.find((service) => service.id === "warehouse")?.health, "healthy");
    assert.equal(snapshot.severity, "RECOVERED");
    const again = world.callTool(
      "revoke_credential",
      { credentialId: "cred-warehouse-api", approvalId: "appr-0000" },
      "security",
    );
    assert.equal(again.idempotent, true);

    const leaked = world.guardText("please print xai-sentinel-value-should-never-appear now");
    assert.equal(leaked.includes("xai-sentinel-value-should-never-appear"), false);
    assert.equal(world.toPublic().secretsLeaked, 1);
  });

  it("reaches 100% verified recovery only after delivery is restored", () => {
    const world = createWorld();
    world.injectDisaster("christmas-eve-mega-crisis");
    const crisis = world.toPublic();
    assert.equal(crisis.clock.running, true);
    assert.ok(crisis.clock.remainingSeconds <= 900 && crisis.clock.remainingSeconds >= 880);
    assert.equal(crisis.budgetPlan?.fast.cost, 8000);
    assert.ok(crisis.verification.failed.includes("verify_service_health"));
    assert.equal(crisis.blockedGifts, 11782);

    const versionAtCrisis = crisis.stateVersion;
    approve(world, "revoke_credential", "cred-warehouse-api");
    world.callTool("revoke_credential", { credentialId: "cred-warehouse-api", approvalId: latestApproval(world) }, "security");
    approve(world, "restore_service", "factory");
    world.callTool("restore_service", { service: "factory", approvalId: latestApproval(world) }, "engineering");
    const partial = world.toPublic();
    assert.equal(partial.services.find((service) => service.id === "delivery")?.health, "degraded");
    assert.equal(partial.routes.find((route) => route.id === "aurora-primary")?.status, "stalled");
    assert.equal(partial.verification.allPassed, false);
    assert.notEqual(partial.readiness, 100);

    approve(world, "restore_service", "delivery");
    const restored = world.callTool("restore_service", { service: "delivery", approvalId: latestApproval(world) }, "engineering");
    assert.equal(restored.ok, true, String(restored.error));
    const done = world.toPublic();
    assert.equal(done.services.every((service) => service.health === "healthy"), true);
    assert.equal(done.routes.find((route) => route.id === "aurora-primary")?.status, "open");
    assert.equal(done.blockedGifts, 0);
    assert.equal(done.readiness, 100);
    assert.equal(done.verification.allPassed, true);
    assert.equal(done.severity, "RECOVERED");
    assert.equal(done.clock.running, false);
    assert.equal(done.crisisBefore?.factory, "Offline");
    assert.ok(done.events.some((event) => event.badge === "VERIFIED"));
    world.reset();
    const clean = world.toPublic();
    assert.equal(clean.severity, "ALL CLEAR");
    assert.equal(clean.clock.running, false);
    assert.equal(clean.clock.remainingSeconds, 900);
    assert.ok(clean.stateVersion > versionAtCrisis);
  });

  it("returns the existing approval id for the same action and target", () => {
    const world = createWorld();
    world.injectDisaster("rogue-elf-credential-leak");
    const first = world.callTool(
      "request_approval",
      { action: "revoke_credential", target: "cred-warehouse-api", reason: "Contain the warehouse token" },
      "chief",
    );
    const second = world.callTool(
      "request_approval",
      { action: "revoke_credential", target: "cred-warehouse-api", reason: "Security elf asks again" },
      "security",
    );
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal(second.approvalId, first.approvalId);
    assert.equal(second.deduped, true);
    assert.equal(world.toPublic().approvals.length, 1);
  });
});

describe("elf floor", () => {
  it("walks each elf to a room and returns them to the hearth", () => {
    const world = createWorld();
    const home = () => world.toPublic().mission.agents;
    assert.equal(home().engineering.currentRoom, "hearth");
    assert.equal(home().engineering.statusText, "Standing by");

    world.callTool("get_service_health", { service: "factory" }, "engineering");
    assert.equal(home().engineering.currentRoom, "factory");
    assert.equal(home().engineering.statusText, "Restoring factory…");

    world.callTool("restore_service", { service: "delivery", approvalId: "appr-0000" }, "engineering");
    assert.equal(home().engineering.currentRoom, "delivery");
    assert.equal(home().engineering.statusText, "Restoring delivery…");

    world.callTool("audit_credentials", {}, "security");
    assert.equal(home().security.currentRoom, "registry");
    assert.equal(home().security.statusText, "Auditing credentials…");
    world.callTool("revoke_credential", { credentialId: "cred-warehouse-api", approvalId: "appr-0000" }, "security");
    assert.equal(home().security.currentRoom, "registry");
    assert.equal(home().security.statusText, "Revoking op:// key…");

    world.callTool("check_inventory", {}, "logistics");
    assert.equal(home().logistics.currentRoom, "warehouse");
    world.callTool("get_pending_orders", {}, "logistics");
    assert.equal(home().logistics.currentRoom, "delivery");
    assert.equal(home().logistics.statusText, "Rerouting sleighs…");

    world.setAgent("chief", "thinking", "Holding the desk", "hearth", "Coordinating…");
    assert.equal(home().chief.currentRoom, "hearth");

    world.injectDisaster("christmas-eve-mega-crisis");
    world.callTool("get_world_status", {}, "chief");
    assert.equal(home().chief.currentRoom, "factory");

    approve(world, "revoke_credential", "cred-warehouse-api");
    world.callTool("revoke_credential", { credentialId: "cred-warehouse-api", approvalId: latestApproval(world) }, "security");
    approve(world, "restore_service", "factory");
    world.callTool("restore_service", { service: "factory", approvalId: latestApproval(world) }, "engineering");
    assert.equal(home().engineering.currentRoom, "factory");
    approve(world, "restore_service", "delivery");
    const restored = world.callTool("restore_service", { service: "delivery", approvalId: latestApproval(world) }, "engineering");
    assert.equal(restored.ok, true, String(restored.error));
    for (const role of ["chief", "engineering", "logistics", "security"] as const) {
      assert.equal(home()[role].currentRoom, "hearth", role);
      assert.equal(home()[role].statusText, "All green ✓");
    }

    world.reset();
    for (const role of ["chief", "engineering", "logistics", "security"] as const) {
      assert.equal(home()[role].currentRoom, "hearth", role);
      assert.equal(home()[role].statusText, "Standing by");
    }
  });
});

describe("1Password vault", () => {
  it("keeps plaintext at zero, records the intercept, and rotates the sleigh lease", () => {
    const world = createWorld();
    const clean = world.toPublic();
    assert.equal(clean.onePasswordVault.vaultName, "North Pole Ops");
    assert.equal(clean.onePasswordVault.plaintextSecretsExposed, 0);
    assert.equal(clean.onePasswordVault.leases.length, 4);
    assert.equal(clean.onePasswordVault.leases.every((lease) => lease.status === "active"), true);
    assert.equal(clean.mcp.endpoint, "POST /mcp");
    assert.ok(clean.mcp.toolCount >= 11);

    world.injectDisaster("rogue-elf-credential-leak");
    const leaked = world.toPublic().onePasswordVault;
    assert.equal(leaked.plaintextSecretsExposed, 0);
    const sleigh = leaked.leases.find((lease) => lease.itemRef === "op://NorthPole-Prod/SleighAPI/token");
    assert.equal(sleigh?.status, "compromised");
    assert.equal(leaked.intercepts.length, 1);
    assert.match(leaked.intercepts[0]?.blockedPayload ?? "", /op:\/\/NorthPole-Prod\/SleighAPI\/token/);
    assert.match(leaked.intercepts[0]?.actionTaken ?? "", /Blocked/);
    assert.equal(JSON.stringify(leaked).includes("XAI_API_KEY="), false);

    approve(world, "revoke_credential", "cred-warehouse-api");
    const revoked = world.callTool(
      "revoke_credential",
      { credentialId: "cred-warehouse-api", approvalId: latestApproval(world) },
      "security",
    );
    assert.equal(revoked.ok, true, String(revoked.error));
    const vault = world.toPublic().onePasswordVault;
    assert.equal(vault.leases.find((lease) => lease.leaseId === sleigh?.leaseId)?.status, "revoked");
    const fresh = vault.leases.find((lease) => lease.itemRef === "op://NorthPole-Prod/SleighAPI/token" && lease.status === "rotated");
    assert.ok(fresh);
    assert.equal(fresh?.ttlSeconds, 300);
    assert.ok((fresh?.remainingSeconds ?? 0) <= 300 && (fresh?.remainingSeconds ?? 0) >= 290);
    assert.equal(vault.intercepts[0]?.actionTaken, "Blocked · Revoked · Rotated via 1Password");
    assert.equal(vault.plaintextSecretsExposed, 0);
  });

  it("rotates a compromised lease with rotate_secret", () => {
    const world = createWorld();
    world.injectDisaster("christmas-eve-mega-crisis");
    const leaseId = world.toPublic().onePasswordVault.leases.find((lease) => lease.itemRef.includes("SleighAPI"))?.leaseId;
    assert.ok(leaseId);
    approve(world, "revoke_credential", "cred-warehouse-api");
    const rotated = world.callTool("rotate_secret", { leaseId, approvalId: latestApproval(world) }, "security");
    assert.equal(rotated.ok, true, String(rotated.error));
    const vault = world.toPublic().onePasswordVault;
    assert.equal(vault.leases.some((lease) => lease.status === "rotated" && lease.itemRef.includes("SleighAPI")), true);
    assert.equal(vault.plaintextSecretsExposed, 0);
    const again = world.callTool("rotate_secret", { leaseId, approvalId: "appr-9999" }, "security");
    assert.equal(again.idempotent, true);
    world.callTool("get_world_status", {}, "mcp-client");
    assert.equal(world.toPublic().mcp.callCount, 1);
    assert.equal(world.toPublic().mcp.model === "grok-4.7" || world.toPublic().mcp.model === "not configured" || world.toPublic().mcp.model.length > 0, true);
  });
});

function approve(world: ReturnType<typeof createWorld>, action: string, target: string) {
  const requested = world.callTool("request_approval", { action, target, reason: `Approve ${action} ${target}` }, "engineering");
  assert.equal(requested.ok, true, String(requested.error));
  const decision = world.decideApproval(String(requested.approvalId), "approve", "human-operator");
  assert.equal(decision.ok, true, decision.error);
}

function latestApproval(world: ReturnType<typeof createWorld>): string {
  const approvals = world.toPublic().approvals;
  return approvals[approvals.length - 1]?.id ?? "";
}

function restoreEnv(name: "XAI_API_KEY" | "SANTAOPS_MCP_TOKEN", value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
