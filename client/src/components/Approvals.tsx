import type { ApprovalPhase, ApprovalView } from "@shared/types";
import { Portrait, actorRole } from "../bots";
import { money } from "../format";

const FLOW: ApprovalPhase[] = ["requested", "approved", "executed", "verified"];

export function Approvals({
  approvals,
  onDecide,
}: {
  approvals: ApprovalView[];
  onDecide: (id: string, decision: "approve" | "deny") => void;
}) {
  const pending = approvals.filter((approval) => approval.status === "pending");
  const recent = approvals.filter((approval) => approval.status !== "pending").slice(-3).reverse();
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Human approval</h2>
        <span className="quiet nums">{pending.length} waiting</span>
      </div>
      {pending.length === 0 && <p className="quiet">The gate is armed. Restores, revokes, and reroutes of $800 or more wait here.</p>}
      {pending.map((approval) => (
        <article key={approval.id} className="approval with-face">
          {actorRole(approval.requestedBy) && <Portrait role={actorRole(approval.requestedBy)!} size={64} live />}
          <div className="approval-top" style={{ flex: 1 }}>
            <div>
              <div className="nums quiet">
                {approval.action.replaceAll("_", " ")} · {approval.id}
              </div>
              <div style={{ marginTop: 4, fontSize: 18 }}>{approval.target}</div>
              <p style={{ margin: "8px 0 0" }}>{approval.reason}</p>
              <p className="quiet" style={{ margin: "8px 0 0" }}>
                Requested by {approval.requestedBy} at {stamp(approval.createdAt)} · {approval.estimatedCost > 0 ? `estimate ${money(approval.estimatedCost)}` : "no charge"}
              </p>
              <Lifecycle approval={approval} />
            </div>
            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={() => onDecide(approval.id, "approve")}>
                Approve
              </button>
              <button type="button" className="btn btn-deny" onClick={() => onDecide(approval.id, "deny")}>
                Deny
              </button>
            </div>
          </div>
        </article>
      ))}
      {recent.map((approval) => (
        <article key={approval.id} className="approval">
          <div className="nums quiet">
            {approval.id} · {approval.action.replaceAll("_", " ")} · {approval.target}
          </div>
          <Lifecycle approval={approval} />
        </article>
      ))}
    </section>
  );
}

function Lifecycle({ approval }: { approval: ApprovalView }) {
  const rejected = approval.phase === "rejected";
  const steps = rejected ? (["requested", "rejected"] as const) : FLOW;
  return (
    <p className="life nums">
      {steps
        .map((step) => {
          const reached = rejected ? true : FLOW.indexOf(step) <= FLOW.indexOf(approval.phase);
          if (!reached) return null;
          const time = stamp(when(approval, step));
          const who = (step === "approved" || step === "rejected") && approval.approver ? ` by ${approval.approver}` : "";
          return `${step}${time ? ` ${time}` : ""}${who}`;
        })
        .filter(Boolean)
        .join(" → ")}
    </p>
  );
}

function when(approval: ApprovalView, step: string): string | undefined {
  if (step === "requested") return approval.createdAt;
  if (step === "approved" || step === "rejected") return approval.decidedAt;
  if (step === "executed") return approval.executedAt;
  if (step === "verified") return approval.verifiedAt;
  return undefined;
}

function stamp(value: string | undefined): string {
  if (!value) return "";
  return `${value.slice(11, 19)}Z`;
}
