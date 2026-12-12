import { useEffect, useRef, useState, type RefObject } from "react";
import type { AgentRole, Health, PublicWorld, ServiceId, WorkshopRoom } from "@shared/types";
import { CREW } from "../bots";
import { errorPercent, healthColor, money } from "../format";

const VIEW = { w: 1400, h: 400 };

const NODES: Array<{ id: ServiceId; room: WorkshopRoom; x: number; y: number; w: number; h: number }> = [
  { id: "gift-registry", room: "registry", x: 36, y: 148, w: 260, h: 104 },
  { id: "factory", room: "factory", x: 520, y: 16, w: 290, h: 104 },
  { id: "warehouse", room: "warehouse", x: 520, y: 280, w: 290, h: 104 },
  { id: "delivery", room: "delivery", x: 1080, y: 148, w: 284, h: 104 },
];

const ANCHOR: Record<WorkshopRoom, { x: number; y: number }> = {
  hearth: { x: 665 / VIEW.w, y: 200 / VIEW.h },
  factory: { x: 760 / VIEW.w, y: 86 / VIEW.h },
  registry: { x: 246 / VIEW.w, y: 214 / VIEW.h },
  warehouse: { x: 760 / VIEW.w, y: 346 / VIEW.h },
  delivery: { x: 1290 / VIEW.w, y: 214 / VIEW.h },
};

const HEARTH_OFFSET: Record<AgentRole, { x: number; y: number }> = {
  chief: { x: -52, y: -40 },
  engineering: { x: 52, y: -40 },
  logistics: { x: -52, y: 44 },
  security: { x: 52, y: 44 },
};

const ROOM_NUDGE: Record<AgentRole, { x: number; y: number }> = {
  chief: { x: -14, y: -12 },
  engineering: { x: 14, y: -10 },
  logistics: { x: -12, y: 12 },
  security: { x: 16, y: 10 },
};

const SHORT: Record<string, string> = {
  "aurora-primary": "Aurora Primary Sleigh Corridor",
  "polar-express": "Polar Express",
  "elf-courier": "Elf courier hop",
  "south-pacific": "South Pacific loop",
  "reindeer-reserve": "Reindeer Wing",
  "arctic-charter": "Arctic charter",
};

const ROLES: AgentRole[] = ["chief", "engineering", "logistics", "security"];

export function Topology({
  world,
  selected,
  onSelect,
}: {
  world: PublicWorld;
  selected: ServiceId;
  onSelect: (id: ServiceId) => void;
}) {
  const byId = Object.fromEntries(world.services.map((service) => [service.id, service])) as Record<ServiceId, (typeof world.services)[number]>;
  const service = byId[selected];
  const logs = world.logs.filter((entry) => entry.service === selected).slice(-4);
  const stalled = world.routes.some((route) => route.status === "stalled");
  const motion = useMotion();
  const held = useHeldRooms(world);
  const map = useMapBox();
  const verified = Boolean(world.crisisBefore && world.verification.allPassed);

  return (
    <section className="panel hero-floor">
      <div className="panel-head">
        <h2>Workshop</h2>
        <span className="quiet">{verified ? "Sleigh cleared for takeoff" : "Select a room"}</span>
      </div>
      <div className="map-wrap" ref={map.ref}>
        {verified && (
          <div className="sleigh-wrap">
            <svg className="sleigh" viewBox="0 0 88 28" aria-hidden="true">
              <path d="M6 18h58l8-8h8" fill="none" stroke="#d4a64a" strokeWidth="2" />
              <path d="M14 18c0 4 4 6 8 6s8-2 8-6M38 18c0 4 4 6 8 6s8-2 8-6" fill="none" stroke="#d4a64a" strokeWidth="2" />
              <path d="M20 18 V10 h22 l6 8" fill="none" stroke="#f3ede2" strokeWidth="1.5" />
            </svg>
            <span className="sleigh-label">Sleigh cleared for takeoff</span>
          </div>
        )}
        <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="map-svg" role="img" aria-label="Workshop topology">
          {CORRIDORS.map((corridor) => {
            const tone = corridorTone(byId[corridor.from].health, byId[corridor.to].health, Boolean(corridor.stalls && stalled));
            return (
              <g key={corridor.id}>
                <path id={corridor.id} d={corridor.d} fill="none" stroke={tone.stroke} strokeWidth="1.5" strokeDasharray={tone.dash} />
                {motion && tone.pulse && (
                  <circle r="4" fill="#d4a64a">
                    <animateMotion dur="3.8s" repeatCount="indefinite">
                      <mpath href={`#${corridor.id}`} />
                    </animateMotion>
                  </circle>
                )}
              </g>
            );
          })}
          <rect x="590" y="176" width="150" height="48" rx="8" fill="#131f1a" stroke="#d4a64a" />
          <text x="665" y="196" textAnchor="middle" fill="#d4a64a" fontFamily="IBM Plex Sans, sans-serif" fontSize="14">
            Dispatch hearth
          </text>
          <text x="665" y="214" textAnchor="middle" fill="#aeb8a8" fontFamily="IBM Plex Sans, sans-serif" fontSize="12">
            Sleigh pad
          </text>
          {NODES.map((node) => {
            const state = byId[node.id];
            const active = selected === node.id;
            const color = healthColor(state.health);
            const working = workingHere(world, held, node.room);
            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelect(node.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") onSelect(node.id);
                }}
                style={{ cursor: "pointer" }}
              >
                <rect
                  className={state.health === "healthy" ? "room-healthy" : working ? "room-working" : ""}
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx="8"
                  fill={active ? "#1a2a23" : "#131f1a"}
                  stroke={state.health === "healthy" ? "#3ba56c" : working ? "#d4a64a" : "rgba(212,166,74,0.45)"}
                  strokeWidth={working ? 2 : 1}
                />
                <rect x={node.x + 14} y={node.y + 20} width="8" height="8" fill={color} />
                <text x={node.x + 30} y={node.y + 28} fill="#f3ede2" fontFamily="IBM Plex Sans, sans-serif" fontSize="15">
                  {state.name.replace("North Pole ", "").replace("Sleigh ", "")}
                </text>
                <text x={node.x + 14} y={node.y + 56} fill={color} fontFamily="IBM Plex Mono, monospace" fontSize="13">
                  {state.health}
                </text>
                <text x={node.x + 14} y={node.y + 76} fill="#7f8c80" fontFamily="IBM Plex Mono, monospace" fontSize="12">
                  {state.latencyMs >= 30000 ? "timeout" : `${state.latencyMs} ms`} · {errorPercent(state.errorRate)} errors
                </text>
              </g>
            );
          })}
        </svg>
        {CREW.map((bot, index) => {
          const agent = world.mission.agents[bot.role];
          const room = held[bot.role];
          const spot = placeBot(room, bot.role, map.size);
          const showBubble = agent.statusText !== "Standing by";
          return (
            <div key={bot.role} className={`floor-bot ring-${bot.role}`} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
              <div className="bob" style={{ animationDelay: `${index * 0.35}s` }}>
                {showBubble && <span className={room === "hearth" ? "bubble" : "bubble side"}>{agent.statusText}</span>}
                <img src={bot.src} alt={bot.name} width={46} height={46} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="detail">
        <div>
          <div className="quiet">{service.name}</div>
          <p style={{ margin: "8px 0 0" }}>{service.statusDetail}</p>
          <p className="quiet" style={{ margin: "8px 0 0" }}>
            Depends on {service.dependencies.length ? service.dependencies.join(", ") : "nothing"} · {service.throughputPerMin} per min
          </p>
          <ul className="log-list">
            {logs.map((entry) => (
              <li key={entry.id} className="nums" style={{ color: entry.level === "error" ? "#c94038" : entry.level === "warn" ? "#d9902f" : "#7f8c80" }}>
                {entry.level} · {entry.message}
              </li>
            ))}
            {logs.length === 0 && <li>No log lines yet</li>}
          </ul>
        </div>
        <div>
          <div className="quiet">Routes</div>
          <ul className="log-list">
            {world.routes.map((route) => (
              <li key={route.id} className="nums">
                <span style={{ color: route.status === "stalled" ? "#c94038" : "#f3ede2" }}>{SHORT[route.id] ?? route.name}</span>
                <span className="quiet">
                  {" "}
                  · {route.status} · {money(route.cost)}
                  {route.highCost ? " · needs approval" : ""} · {route.remaining.toLocaleString("en-US")} free
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const CORRIDORS: Array<{ id: string; d: string; from: ServiceId; to: ServiceId; stalls?: boolean }> = [
  { id: "lane-registry-factory", d: "M296 176 H520 V68", from: "gift-registry", to: "factory" },
  { id: "lane-factory-warehouse", d: "M665 120 V280", from: "factory", to: "warehouse" },
  { id: "lane-warehouse-fleet", d: "M810 332 H980 V200 H1080", from: "warehouse", to: "delivery", stalls: true },
  { id: "lane-hearth-fleet", d: "M740 200 H1080", from: "delivery", to: "delivery" },
];

function corridorTone(from: Health, to: Health, stalled: boolean): { stroke: string; dash?: string; pulse: boolean } {
  if (stalled || from === "offline" || to === "offline") return { stroke: "#c94038", dash: "6 5", pulse: false };
  if (from === "degraded" || to === "degraded") return { stroke: "#d9902f", dash: "6 5", pulse: false };
  return { stroke: "#3ba56c", pulse: true };
}

function workingHere(world: PublicWorld, held: Record<AgentRole, WorkshopRoom>, room: WorkshopRoom): boolean {
  return ROLES.some((role) => {
    const text = world.mission.agents[role].statusText;
    return held[role] === room && text !== "Standing by" && text !== "All green ✓";
  });
}

function placeBot(room: WorkshopRoom, role: AgentRole, size: { w: number; h: number }): { x: number; y: number } {
  const scale = Math.min(size.w / VIEW.w, size.h / VIEW.h);
  const drawnW = VIEW.w * scale;
  const drawnH = VIEW.h * scale;
  const originX = (size.w - drawnW) / 2;
  const originY = (size.h - drawnH) / 2;
  const anchor = ANCHOR[room];
  const offset = room === "hearth" ? HEARTH_OFFSET[role] : ROOM_NUDGE[role];
  return {
    x: originX + anchor.x * drawnW + offset.x - 23,
    y: originY + anchor.y * drawnH + offset.y - 23,
  };
}

function useMapBox(): { ref: RefObject<HTMLDivElement | null>; size: { w: number; h: number } } {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 960, h: 380 });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const apply = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

function useHeldRooms(world: PublicWorld): Record<AgentRole, WorkshopRoom> {
  const live = {
    chief: world.mission.agents.chief.currentRoom,
    engineering: world.mission.agents.engineering.currentRoom,
    logistics: world.mission.agents.logistics.currentRoom,
    security: world.mission.agents.security.currentRoom,
  };
  const [shown, setShown] = useState<Record<AgentRole, WorkshopRoom>>(live);
  const shownRef = useRef(shown);
  const queues = useRef<Record<AgentRole, WorkshopRoom[]>>({ chief: [], engineering: [], logistics: [], security: [] });

  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  useEffect(() => {
    for (const role of ROLES) {
      const desired = live[role];
      const queue = queues.current[role];
      const tail = queue.length > 0 ? queue[queue.length - 1] : shownRef.current[role];
      if (desired !== tail) queue.push(desired);
    }
  }, [live.chief, live.engineering, live.logistics, live.security]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setShown((current) => {
        let changed = false;
        const next = { ...current };
        for (const role of ROLES) {
          const queue = queues.current[role];
          if (queue.length === 0) continue;
          const room = queue.shift();
          if (room && room !== next[role]) {
            next[role] = room;
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }, 1200);
    return () => window.clearInterval(id);
  }, []);

  return shown;
}

function useMotion(): boolean {
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setAllowed(!query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return allowed;
}
