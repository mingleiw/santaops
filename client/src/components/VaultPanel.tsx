import type { LeaseView, PublicWorld, WorldEvent } from "@shared/types";
import { ShieldIcon } from "./Header";

const SECURITY_EVENT = /1password|inject|exfiltrat|secret guard|rotate|revoke/i;

export function VaultPanel({ world }: { world: PublicWorld }) {
  const vault = world.onePasswordVault;
  const exposed = vault.plaintextSecretsExposed + world.secretsLeaked;
  const activeLeases = vault.leases.filter((lease) => lease.status === "active" || lease.status === "rotated");
  const blocked = vault.intercepts.length;
  const fixed = vault.intercepts.filter((intercept) => intercept.actionTaken.includes("Rotated")).length;
  const rotatedLeases = vault.leases.filter((lease) => lease.status === "rotated").length;
  const compromised = vault.leases.filter((lease) => lease.status === "compromised").length;
  const openSecurity = world.incidents.filter((incident) => incident.status === "open" && /credential|mega/.test(incident.scenarioId)).length;
  const approvedFixes = world.approvals.filter((approval) => approval.action === "revoke_credential" && approval.status === "approved").length;
  const latest = latestSecurityEvent(world.events);
  const hot = blocked > 0 || compromised > 0 || fixed > 0;

  return (
    <section className={`op-spot ${compromised > 0 ? "op-alert" : fixed > 0 ? "op-fixed" : ""}`}>
      <div className="op-head">
        <span className="op-badge"><ShieldIcon size={34} /></span>
        <div className="op-title">
          <h2>1Password Security</h2>
          <span className="op-sub nums">{vault.vaultName}</span>
        </div>
        <div className="op-stats">
          <span className={`op-chip ${exposed === 0 ? "op-chip-good" : "op-chip-bad"}`}>
            {exposed === 0 ? "✓ Zero plaintext secrets" : `⚠ ${exposed} plaintext exposed`}
          </span>
          <span className="op-chip op-chip-blue">{activeLeases.length} scoped lease{activeLeases.length === 1 ? "" : "s"}</span>
          <span className={`op-chip ${blocked > 0 ? "op-chip-glow" : "op-chip-blue"}`}>{blocked} threat{blocked === 1 ? "" : "s"} blocked</span>
          <span className={`op-chip ${fixed > 0 ? "op-chip-glow-green" : "op-chip-blue"}`}>{fixed} fixed &amp; rotated</span>
        </div>
      </div>

      <ul className="op-leases">
        {vault.leases.length === 0 && <li className="op-lease op-lease-idle nums">No active leases</li>}
        {vault.leases.map((lease) => (
          <li key={lease.leaseId} className={`op-lease op-lease-${lease.status} nums`}>
            <span className="op-lease-ref">{shortRef(lease.itemRef)}</span>
            <span className="op-lease-scope">{lease.grantedTo}</span>
            <span className="op-lease-status">{leaseLabel(lease)}</span>
          </li>
        ))}
      </ul>

      {vault.intercepts.map((intercept) => {
        const rotated = intercept.actionTaken.includes("Rotated");
        return (
          <div key={intercept.id} className={`op-intercept ${rotated ? "op-intercept-fixed" : ""}`}>
            <span className={`op-tag ${rotated ? "op-tag-green" : "op-tag-glow"}`}>{rotated ? "Fixed & Rotated" : "1Password Guard"}</span>
            <span className="op-intercept-text">Prompt injection from {intercept.source} stopped · {rotated ? "revoked + rotated" : "redacted before the LLM"}</span>
          </div>
        );
      })}

      {(hot || approvedFixes > 0 || openSecurity > 0) && (
        <div className="op-foot nums">
          {approvedFixes > 0 && <span>{approvedFixes} human-approved revoke{approvedFixes === 1 ? "" : "s"}</span>}
          {rotatedLeases > 0 && <span>{rotatedLeases} rotated lease{rotatedLeases === 1 ? "" : "s"}</span>}
          {openSecurity > 0 && <span className="op-open">security incident open</span>}
          {latest && <span className="op-latest">{trim(latest.summary, 110)}</span>}
        </div>
      )}
    </section>
  );
}

function latestSecurityEvent(events: WorldEvent[]): WorldEvent | undefined {
  return [...events].reverse().find((event) => event.type !== "tool" && SECURITY_EVENT.test(event.summary));
}

function leaseLabel(lease: LeaseView): string {
  if (lease.status === "active") return `live · ${lease.ttlSeconds}s TTL`;
  if (lease.status === "rotated") return `rotated · ${lease.remainingSeconds}s`;
  if (lease.status === "compromised") return "compromised";
  return "revoked";
}

function shortRef(ref: string): string {
  return ref.replace(/^op:\/\//, "");
}

function trim(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
