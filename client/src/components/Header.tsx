import { DISASTERS, type PublicWorld, type ScenarioId } from "@shared/types";

interface HeaderProps {
  world: PublicWorld;
  clock: string;
  soundOn: boolean;
  mcpOpen: boolean;
  onToggleSound: () => void;
  onToggleMcp: () => void;
  onDisaster: (id: ScenarioId) => void;
  onReset: () => void;
}

export function Header({ world, clock, soundOn, mcpOpen, onToggleSound, onToggleMcp, onDisaster, onReset }: HeaderProps) {
  const open = world.incidents.find((incident) => incident.status === "open");
  const verified = Boolean(world.crisisBefore && world.verification.allPassed);
  const label = verified ? "Verified" : open ? world.severity : world.severity === "RECOVERED" ? "Recovered" : "All clear";
  const tone = verified || world.severity === "ALL CLEAR" || world.severity === "RECOVERED" ? "good" : world.severity === "P0" ? "bad" : "";

  return (
    <header>
      <div className="mast">
        <div className="brand">
          <span className={`stamp ${open ? "stamp-open" : verified ? "stamp-verified" : ""}`} aria-hidden="true" />
          <div>
            <div className="word">SantaOps</div>
            <div className="quiet">North Pole dispatch · Simulated workshop</div>
          </div>
        </div>
        <div className="incident">
          <span className="quiet">Incident</span>
          <strong className={tone}>{label}</strong>
          <span className="quiet">{open?.title ?? (verified ? "Recovery complete" : "No open incident")}</span>
        </div>
        <div className="mast-actions">
          <button type="button" className={`btn ${mcpOpen ? "btn-active" : ""}`} onClick={onToggleMcp}>
            MCP /mcp · live · {world.mcp.callCount}
          </button>
          <button type="button" className="btn" onClick={onToggleSound}>
            Sound {soundOn ? "on" : "off"}
          </button>
          <span className="quiet nums">{clock}</span>
          <button type="button" className="btn" onClick={onReset}>
            Reset world
          </button>
        </div>
      </div>
      {mcpOpen && (
        <p className="quiet nums" style={{ margin: 0, padding: "8px 24px 0" }}>
          {world.mcp.endpoint} · {world.mcp.toolCount} tools · {world.mcp.model}
        </p>
      )}
      <div className="crisis-row">
        <span className="quiet">Inject a crisis</span>
        {DISASTERS.map((disaster) => {
          const active = world.activeScenario === disaster.id && world.severity === "P0";
          return (
            <button key={disaster.id} type="button" className={`btn ${active ? "btn-active" : ""}`} onClick={() => onDisaster(disaster.id)}>
              {disaster.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
