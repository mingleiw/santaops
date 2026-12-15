import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ActivityBadge, WorldEvent } from "@shared/types";
import { Portrait, actorRole } from "../bots";
import { roleLabel } from "../format";

const BEAT: Record<ActivityBadge, string> = {
  PROPOSAL: "Proposal",
  "NEW EVIDENCE": "New evidence",
  "PLAN CHANGED": "Plan changed",
  "PARALLEL ACTION": "Parallel action",
  VERIFIED: "Verified",
};

export function Feeds({ events }: { events: WorldEvent[] }) {
  const [open, setOpen] = useState(false);
  const activity = events.filter((event) => event.type !== "tool" || event.badge);
  const tools = events.filter((event) => event.type === "tool");
  const latest = activity.slice(-2).reverse();
  return (
    <div className="stack">
      <button type="button" className="log-bar" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="log-title">Live Activity Log ({events.length} event{events.length === 1 ? "" : "s"}) {open ? "▾" : "▸"}</span>
        {!open && (
          <span className="log-preview">
            {latest.length === 0 && <span className="quiet">Waiting for activity</span>}
            {latest.map((event) => (
              <span key={event.seq} className="log-line">
                <span className="nums quiet">{event.ts.slice(11, 19)}Z</span> {event.actor ? roleLabel(event.actor) + " · " : ""}{event.summary}
              </span>
            ))}
          </span>
        )}
      </button>
      {open && (
        <>
          <Feed title="Activity" events={activity} empty="Agents report here after a crisis or a mission." render={(event) => <ActivityRow event={event} />} />
          <Feed title="Tool calls" events={tools} empty="Tool calls land here in order." render={(event) => <ToolRow event={event} />} />
        </>
      )}
    </div>
  );
}

function Feed({
  title,
  events,
  empty,
  render,
}: {
  title: string;
  events: WorldEvent[];
  empty: string;
  render: (event: WorldEvent) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [events.length, events.at(-1)?.seq]);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      <div ref={ref} className="feed">
        {events.length === 0 && <p className="quiet">{empty}</p>}
        {events.map((event) => (
          <div key={event.seq}>{render(event)}</div>
        ))}
      </div>
    </section>
  );
}

function ActivityRow({ event }: { event: WorldEvent }) {
  const plan = event.badge === "PLAN CHANGED";
  const role = actorRole(event.actor);
  return (
    <article className="row with-face" style={plan ? { borderLeft: "2px solid #d4a64a", paddingLeft: 12 } : undefined}>
      {role && <Portrait role={role} size={40} />}
      <div style={{ minWidth: 0, flex: 1 }}>
      <div className="row-top nums">
        <span>
          #{String(event.seq).padStart(4, "0")} · {event.actor ? roleLabel(event.actor) : event.type}
          {event.badge ? <span className={plan ? "beat-plan" : "beat"}> · {BEAT[event.badge]}</span> : null}
        </span>
        <span>{event.ts.slice(11, 19)}Z</span>
      </div>
      <p style={{ margin: "4px 0 0" }}>{event.summary}</p>
      </div>
    </article>
  );
}

function ToolRow({ event }: { event: WorldEvent }) {
  const failed = event.ok === false;
  const args = event.args ? JSON.stringify(event.args) : "";
  const result =
    event.result && typeof event.result === "object" && "error" in event.result
      ? String((event.result as { error?: string }).error)
      : compact(event.result);
  const role = actorRole(event.actor);
  return (
    <article className="row with-face">
      {role && <Portrait role={role} size={36} />}
      <div style={{ minWidth: 0, flex: 1 }}>
      <div className="row-top nums">
        <span>
          #{String(event.seq).padStart(4, "0")} · {event.actor ? roleLabel(event.actor) : "tool"} · {event.tool}
          {event.badge ? <span className="beat"> · {BEAT[event.badge]}</span> : null}
        </span>
      </div>
      {args && args !== "{}" && <p className="quiet nums" style={{ margin: "4px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{args}</p>}
      <p className="nums" style={{ margin: "4px 0 0", color: failed ? "#c94038" : "#aeb8a8" }}>{failed ? result : result || "ok"}</p>
      </div>
    </article>
  );
}

function compact(value: unknown): string {
  if (!value) return "";
  const text = JSON.stringify(value);
  return text.length > 180 ? `${text.slice(0, 180)}…` : text;
}
