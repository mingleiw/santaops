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
  const fx = useRoomEffects(world);
  const anyBroken = NODES.some((node) => byId[node.id].health !== "healthy");

  return (
    <section className="panel hero-floor">
      <div className="panel-head">
        <h2>Workshop</h2>
        <span className="quiet">{verified ? "Sleigh cleared for takeoff" : "Select a room"}</span>
      </div>
      <div className={`map-wrap${fx.shaking ? " floor-shaking" : ""}${fx.strobe ? " floor-strobe" : ""}${anyBroken ? " floor-hazard" : ""}`} ref={map.ref}>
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
          <defs>
            <radialGradient id="fx-core">
              <stop offset="0" stopColor="#fff3d0" />
              <stop offset="0.35" stopColor="#ff9a2e" />
              <stop offset="1" stopColor="#e4361f" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fx-hearth">
              <stop offset="0" stopColor="#ffb347" stopOpacity="0.55" />
              <stop offset="0.6" stopColor="#d4a64a" stopOpacity="0.14" />
              <stop offset="1" stopColor="#d4a64a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fx-halo">
              <stop offset="0" stopColor="#3ba56c" stopOpacity="0.5" />
              <stop offset="1" stopColor="#3ba56c" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse className="hearth-glow" cx="665" cy="200" rx="150" ry="62" fill="url(#fx-hearth)" />
          {CORRIDORS.map((corridor) => {
            const tone = corridorTone(byId[corridor.from].health, byId[corridor.to].health, Boolean(corridor.stalls && stalled));
            return (
              <g key={corridor.id}>
                <path id={corridor.id} d={corridor.d} fill="none" stroke={tone.stroke} strokeWidth="1.5" strokeDasharray={tone.dash} />
                {motion && tone.pulse && <path className="lane-flow" d={corridor.d} fill="none" stroke="#d4a64a" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 15" />}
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
          <g className="hearth-fire" aria-hidden="true">
            <path className="flame f1" d="M648 176 q-5 -10 1 -18 q1 7 6 9 q2 -5 -1 -10 q10 7 6 19z" fill="#ff9a2e" />
            <path className="flame f2" d="M672 176 q-4 -8 1 -15 q1 6 5 8 q1 -4 0 -8 q8 6 5 15z" fill="#ffd27a" />
          </g>
          <text x="665" y="196" textAnchor="middle" fill="#d4a64a" fontFamily="IBM Plex Sans, sans-serif" fontSize="18" fontWeight="600">
            Dispatch hearth
          </text>
          <text x="665" y="214" textAnchor="middle" fill="#aeb8a8" fontFamily="IBM Plex Sans, sans-serif" fontSize="15">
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
                <text x={node.x + 30} y={node.y + 28} fill="#f3ede2" fontFamily="IBM Plex Sans, sans-serif" fontSize="19" fontWeight="600">
                  {state.name.replace("North Pole ", "").replace("Sleigh ", "")}
                </text>
                <text x={node.x + 14} y={node.y + 56} fill={color} fontFamily="IBM Plex Mono, monospace" fontSize="17" fontWeight="500">
                  {state.health}
                </text>
                <text x={node.x + 14} y={node.y + 76} fill="#7f8c80" fontFamily="IBM Plex Mono, monospace" fontSize="15">
                  {state.latencyMs >= 30000 ? "timeout" : `${state.latencyMs} ms`} · {errorPercent(state.errorRate)} errors
                </text>
                {state.health !== "healthy" && (
                  <g className={`hazard ${state.health}`} aria-hidden="true" pointerEvents="none">
                    <rect className="hazard-glow" x={node.x} y={node.y} width={node.w} height={node.h} rx="8" fill="rgba(201,64,56,0.10)" stroke="#e4361f" strokeWidth="2" />
                    <circle className="beacon-halo" cx={node.x + node.w - 22} cy={node.y + 22} r="7" fill="#e4361f" />
                    <circle className="beacon" cx={node.x + node.w - 22} cy={node.y + 22} r="5" fill="#ff3b2f" />
                    <g transform={`translate(${node.x + node.w - 64} ${node.y + node.h - 6})`}>
                      <path className="flame f1" d="M0 0 q-6 -12 1 -22 q1 8 7 11 q2 -6 -1 -12 q12 8 7 23z" fill="#e4361f" />
                      <path className="flame f2" d="M20 0 q-5 -10 1 -18 q1 7 6 9 q2 -5 -1 -9 q10 7 6 18z" fill="#ff9a2e" />
                      <path className="flame f3" d="M38 0 q-5 -9 1 -16 q1 6 5 8 q1 -4 0 -8 q9 6 5 16z" fill="#ffd27a" />
                    </g>
                  </g>
                )}
              </g>
            );
          })}
          <g className="fx-layer" pointerEvents="none" aria-hidden="true">
            {fx.effects.map((effect) => {
              const node = NODES.find((n) => n.id === effect.id);
              if (!node) return null;
              const cx = node.x + node.w / 2;
              const cy = node.y + node.h / 2;
              return effect.kind === "blast" ? <Blast key={effect.key} cx={cx} cy={cy} /> : <Celebrate key={effect.key} cx={cx} cy={cy} />;
            })}
          </g>
          {motion && (
            <g className="floor-snow" pointerEvents="none" aria-hidden="true">
              {SNOW.map((flake, index) => (
                <circle
                  key={index}
                  className="flake"
                  cx={flake.x}
                  cy={-6}
                  r={flake.r}
                  fill="#f3ede2"
                  style={{ animationDuration: `${flake.dur}s`, animationDelay: `-${flake.delay}s`, ["--drift" as string]: `${flake.drift}px` }}
                />
              ))}
            </g>
          )}
        </svg>
        {CREW.map((bot, index) => {
          const agent = world.mission.agents[bot.role];
          const room = held[bot.role];
          const spot = placeBot(room, bot.role, map.size);
          const showBubble = agent.statusText !== "Standing by";
          // Side bubbles sit to the left of the elf; flip them to the right when there isn't room on the left.
          const bubbleWidth = agent.statusText.length * 8.2 + 24;
          const flipSide = room !== "hearth" && spot.x - 6 - bubbleWidth < 4;
          return (
            <div key={bot.role} className={`floor-bot ring-${bot.role}`} style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
              <div className="bob" style={{ animationDelay: `${index * 0.35}s` }}>
                {showBubble && <span className={room === "hearth" ? "bubble" : flipSide ? "bubble side side-right" : "bubble side"}>{agent.statusText}</span>}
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

const SNOW = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 53 + (i % 5) * 31) % VIEW.w,
  r: 1.2 + (i % 4) * 0.5,
  dur: 14 + ((i * 7) % 12),
  delay: (i * 3.3) % 20,
  drift: ((i % 7) - 3) * 14,
}));

const SPARK_COUNT = 12;

function Blast({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle className="fx-core" r="70" fill="url(#fx-core)" />
      <circle className="fx-ring r1" r="64" fill="none" stroke="#ff7a2e" strokeWidth="5" />
      <circle className="fx-ring r2" r="64" fill="none" stroke="#ffd27a" strokeWidth="3" />
      {Array.from({ length: SPARK_COUNT }, (_, i) => {
        const angle = (i / SPARK_COUNT) * Math.PI * 2 + (i % 3) * 0.11;
        const dist = 90 + (i % 4) * 22;
        return (
          <circle
            key={i}
            className="fx-spark"
            r={2.5 + (i % 3)}
            fill={i % 2 ? "#ffd27a" : "#ff6a2e"}
            style={{ ["--dx" as string]: `${Math.cos(angle) * dist}px`, ["--dy" as string]: `${Math.sin(angle) * dist * 0.7}px` }}
          />
        );
      })}
      {[-46, -16, 16, 46].map((dx, i) => (
        <circle key={dx} className="fx-smoke" cx={dx} cy={10} r={14 + (i % 2) * 5} fill="#1b1f1c" style={{ animationDelay: `${0.12 + i * 0.09}s` }} />
      ))}
    </g>
  );
}

function Celebrate({ cx, cy }: { cx: number; cy: number }) {
  const count = 14;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle className="fx-halo" r="80" fill="url(#fx-halo)" />
      <circle className="fx-ring ok" r="70" fill="none" stroke="#3ba56c" strokeWidth="4" />
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + 0.2;
        const dist = 70 + (i % 3) * 24;
        return (
          <path
            key={i}
            className="fx-sparkle"
            d="M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6Z"
            fill={i % 2 ? "#d4a64a" : "#4fe08f"}
            style={{ ["--dx" as string]: `${Math.cos(angle) * dist}px`, ["--dy" as string]: `${Math.sin(angle) * dist * 0.7}px` }}
          />
        );
      })}
    </g>
  );
}

type RoomEffect = { key: number; id: ServiceId; kind: "blast" | "celebrate" };

function useRoomEffects(world: PublicWorld): { effects: RoomEffect[]; shaking: boolean; strobe: boolean } {
  const [effects, setEffects] = useState<RoomEffect[]>([]);
  const [shaking, setShaking] = useState(false);
  const [strobe, setStrobe] = useState(false);
  const prev = useRef<{ health: Partial<Record<ServiceId, Health>>; scenario: string | null; version: number } | null>(null);
  const counter = useRef(0);
  const healthSig = NODES.map((node) => world.services.find((service) => service.id === node.id)?.health ?? "healthy").join(",");

  useEffect(() => {
    const health: Partial<Record<ServiceId, Health>> = {};
    for (const node of NODES) health[node.id] = world.services.find((service) => service.id === node.id)?.health ?? "healthy";
    const before = prev.current;
    prev.current = { health, scenario: world.activeScenario ?? null, version: world.stateVersion };
    if (!before) return;
    const injected = world.activeScenario !== null && world.activeScenario !== before.scenario;
    const fresh: RoomEffect[] = [];
    let blasted = false;
    for (const node of NODES) {
      const was = before.health[node.id] ?? "healthy";
      const now = health[node.id] ?? "healthy";
      const worse = (was === "healthy" && now !== "healthy") || (was === "degraded" && now === "offline") || (injected && now !== "healthy" && world.stateVersion !== before.version);
      if (worse) {
        fresh.push({ key: ++counter.current, id: node.id, kind: "blast" });
        blasted = true;
      } else if (was !== "healthy" && now === "healthy") {
        fresh.push({ key: ++counter.current, id: node.id, kind: "celebrate" });
      }
    }
    if (fresh.length === 0) return;
    setEffects((current) => [...current, ...fresh]);
    const keys = new Set(fresh.map((effect) => effect.key));
    const hasBlast = blasted;
    const timers: number[] = [];
    timers.push(window.setTimeout(() => setEffects((current) => current.filter((effect) => !keys.has(effect.key))), 1500));
    if (hasBlast) {
      setShaking(true);
      setStrobe(true);
      timers.push(window.setTimeout(() => setShaking(false), 380));
      timers.push(window.setTimeout(() => setStrobe(false), 1200));
    }
    return () => {
      /* timers intentionally left running so effects always clear */
      void timers;
    };
  }, [healthSig, world.activeScenario, world.stateVersion]);

  return { effects, shaking, strobe };
}
