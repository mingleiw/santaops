import { useState } from "react";
import type { CrisisSnapshot, PublicWorld, VerificationCheck } from "@shared/types";
import { gifts, money } from "../format";

export function BudgetCheck({ world }: { world: PublicWorld }) {
  const plan = world.budgetPlan;
  const [why, setWhy] = useState(false);
  if (!plan) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Recovery plan</h2>
        <button type="button" className="linkish" style={{ margin: 0 }} onClick={() => setWhy((value) => !value)}>
          {why ? "Hide details ▾" : "Details ▸"}
        </button>
      </div>
      <div className="budget-grid">
        <article>
          <div className="quiet">Fast</div>
          <strong className="nums" style={{ color: "#c94038" }}>{money(plan.fast.cost)}</strong>
          {why && <p className="quiet" style={{ margin: "8px 0 0" }}>{plan.fast.verdict}</p>}
        </article>
        <article>
          <div className="quiet">Coordinated</div>
          <strong className="nums" style={{ color: "#3ba56c" }}>
            {money(plan.coordinated.low)}–{money(plan.coordinated.high)}
          </strong>
          {why && <p className="quiet" style={{ margin: "8px 0 0" }}>Contain, restore, reroute. {plan.coordinated.verdict}</p>}
        </article>
      </div>
    </section>
  );
}

export function PlanCallout({ world }: { world: PublicWorld }) {
  const changed = [...world.events].reverse().find((event) => event.badge === "PLAN CHANGED");
  const parallel = world.events.some((event) => event.badge === "PARALLEL ACTION");
  if (!changed || world.verification.allPassed) return null;
  return (
    <section className="callout callout-pill">
      <span className="pill-tag">Plan changed</span>
      <span className="pill-text" title={changed.summary}>{changed.summary}</span>
      <span className="pill-steps nums">Contain → Restore → Verify</span>
      {parallel && <span className="pill-steps nums">+ Logistics rerouting</span>}
    </section>
  );
}

export function RecoveryPayoff({ world }: { world: PublicWorld }) {
  const verified = Boolean(world.crisisBefore && world.verification.allPassed);
  const stopped = world.mission.status !== "idle" && world.mission.status !== "running" && world.mission.status !== "awaiting_approval";
  const failed = stopped && world.crisisBefore && !world.verification.allPassed;
  if (verified && world.crisisBefore) return <Verified world={world} before={world.crisisBefore} />;
  if (failed) return <Failed checks={world.verification.checks} />;
  return null;
}

function Verified({ world, before }: { world: PublicWorld; before: CrisisSnapshot }) {
  const [open, setOpen] = useState(false);
  const rescued = Math.max(0, before.blockedGifts - world.blockedGifts);
  const after = snapshotNow(world);
  const rows = [
    ["Factory", before.factory, after.factory],
    ["Warehouse", before.warehouse, after.warehouse],
    ["Fleet", before.fleet, after.fleet],
    ["Threat", before.threat, after.threat],
    ["Gifts rescued", `${gifts(before.blockedGifts)} blocked`, `${gifts(rescued)} rescued`],
    ["Budget left", money(before.budgetRemaining), money(world.budget.remaining)],
  ];
  return (
    <section className="payoff">
      <div className="stardust">
        <h2>Christmas Eve saved 🎄</h2>
      </div>
      <div className="pill-row nums">
        <span className="proof proof-op">1Password · {world.onePasswordVault.plaintextSecretsExposed} leaked</span>
        <span className="proof">Readiness {world.readiness}%</span>
        <span className="proof">{gifts(rescued)} gifts rescued</span>
        <span className="proof">Under $5,000</span>
        <span className="proof">Human gate ✓</span>
        <span className="proof">MCP live</span>
      </div>
      <button type="button" className="linkish" onClick={() => setOpen((value) => !value)}>
        {open ? "▾ Hide evidence" : "▸ Verification evidence"}
      </button>
      {open && (
        <>
          <table className="ledger nums">
            <thead>
              <tr>
                <th>Check</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, was, now]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{was}</td>
                  <td style={{ color: "#3ba56c" }}>{now}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Evidence checks={world.verification.checks} />
        </>
      )}
    </section>
  );
}

function Failed({ checks }: { checks: VerificationCheck[] }) {
  const failed = checks.filter((check) => !check.pass);
  return (
    <section className="fail">
      <h2>Incident still open</h2>
      <ul className="evidence">
        {failed.map((check) => (
          <li key={check.id} className="nums" style={{ color: "#c94038" }}>
            {check.id} failed. {check.detail}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Evidence({ checks }: { checks: VerificationCheck[] }) {
  return (
    <ul className="evidence nums">
      {checks.map((check) => (
        <li key={check.id} style={{ color: check.pass ? "#3ba56c" : "#c94038" }}>
          {check.pass ? "Pass" : "Fail"} {check.id}. {check.detail}
        </li>
      ))}
    </ul>
  );
}

function snapshotNow(world: PublicWorld): CrisisSnapshot {
  const factory = world.services.find((service) => service.id === "factory");
  const warehouse = world.services.find((service) => service.id === "warehouse");
  const delivery = world.services.find((service) => service.id === "delivery");
  return {
    factory: factory?.health === "healthy" ? "Operational" : factory?.health === "offline" ? "Offline" : "Degraded",
    warehouse: warehouse?.health === "healthy" ? "Cleared" : "Backlog",
    fleet: delivery?.health === "healthy" ? "100%" : "Degraded",
    threat: world.credentials.some((credential) => credential.status === "compromised") ? "Active" : "Contained",
    blockedGifts: world.blockedGifts,
    budgetRemaining: world.budget.remaining,
  };
}
