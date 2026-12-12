import type { PublicWorld } from "@shared/types";

export function VaultPanel({ world }: { world: PublicWorld }) {
  const vault = world.onePasswordVault;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>1Password vault and guard</h2>
        <span className="quiet nums">{vault.plaintextSecretsExposed} plaintext in LLM context</span>
      </div>
      <p className="quiet" style={{ margin: "0 0 8px" }}>{vault.vaultName}</p>
      <ul className="lease-grid">
        {vault.leases.map((lease) => (
          <li key={lease.leaseId} className="nums">
            <span style={{ color: leaseColor(lease.status) }}>{lease.status}</span>
            {" · "}
            {lease.itemRef}
            {lease.status === "rotated" ? ` · ${lease.remainingSeconds}s` : ""}
          </li>
        ))}
      </ul>
      {vault.intercepts.map((intercept) => (
        <p key={intercept.id} className="nums" style={{ margin: "12px 0 0", fontSize: 12, lineHeight: "16px" }}>
          <span style={{ color: intercept.actionTaken.includes("Rotated") ? "#3ba56c" : "#c94038" }}>{intercept.actionTaken}</span>
          <span className="quiet"> · {intercept.source} · {intercept.blockedPayload}</span>
        </p>
      ))}
    </section>
  );
}

function leaseColor(status: string): string {
  if (status === "compromised") return "#c94038";
  if (status === "rotated" || status === "active") return "#3ba56c";
  if (status === "revoked") return "#d9902f";
  return "#aeb8a8";
}
