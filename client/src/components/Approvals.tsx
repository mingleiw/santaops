import { useState } from "react";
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
  const [showHistory, setShowHistory] = useState(false);
  const pending = approvals.filter((approval) => approval.status === "pending");
  const history = approvals.filter((approval) => approval.status !== "pending").reverse();
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Human approval</h2>
        <span className={`op-count nums ${pending.length > 0 ? "op-count-hot" : ""}`}>{pending.length} waiting</span>
      </div>
      {pending.length === 0 && <p className="quiet">Gate armed · $800+ actions wait here</p>}
      {pending.map((approval) => (
        <article key={approval.id} className="approval with-face approval-hot">
          {actorRole(approval.requestedBy) && <Portrait role={actorRole(approval.requestedBy)!} size={64} live />}
          <div className="approval-top" style={{ flex: 1 }}>
            <div style={{ minWidth: 0 }}>
              <div className="approval-title">
                {approval.action.replaceAll("_", " ")} · {approval.target}
                <span className="cost-badge nums">{approval.estimatedCost > 0 ? money(approval.estimatedCost) : "no charge"}</span>
              </div>
              <p className="approval-reason" title={approval.reason}>{approval.reason}</p>
            </div>
            <div className="actions actions-big">
              <button type="button" className="btn btn-primary btn-xl" onClick={() => onDecide(approval.id, "approve")}>
                Approve
              </button>
              <button type="button" className="btn btn-deny btn-xl" onClick={() => onDecide(approval.id, "deny")}>
                Deny
              </button>
            </div>
          </div>
        </article>
      ))}
      {history.length > 0 && (
        <button type="button" className="linkish" onClick={() => setShowHistory((value) => !value)}>
          {showHistory ? "▾" : "▸"} Resolved ({history.length})
        </button>
      )}
      {showHistory &&
        history.map((approval) => (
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
