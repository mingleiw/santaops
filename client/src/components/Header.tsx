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
            <div className="quiet">Command Center</div>
          </div>
        </div>
        <div className="incident">
          <strong className={tone}>{label}</strong>
          {open && <span className="quiet incident-title">{open.title}</span>}
        </div>
        <div className="mast-actions">
          <span className={`op-pill ${world.secretsLeaked > 0 || world.onePasswordVault.plaintextSecretsExposed > 0 ? "op-pill-bad" : ""}`} title="1Password Secret Guard">
            <ShieldIcon size={18} /> 1Password · {world.secretsLeaked + world.onePasswordVault.plaintextSecretsExposed} leaked
          </span>
          <button type="button" className={`btn ${mcpOpen ? "btn-active" : ""}`} onClick={onToggleMcp}>
            MCP · {world.mcp.callCount}
          </button>
          <button type="button" className="btn" onClick={onToggleSound}>
            Sound {soundOn ? "on" : "off"}
          </button>
          <span className="quiet nums">{clock}</span>
          <button type="button" className="btn" onClick={onReset}>
            Reset
          </button>
        </div>
      </div>
      {mcpOpen && (
        <p className="quiet nums" style={{ margin: 0, padding: "8px 24px 0" }}>
          {world.mcp.endpoint} · {world.mcp.toolCount} tools · {world.mcp.model}
        </p>
      )}
      <div className="crisis-row">
        <span className="quiet">Crisis</span>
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

export function ShieldIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M12 1.8 3.5 5v6.3c0 5 3.6 9.2 8.5 10.9 4.9-1.7 8.5-5.9 8.5-10.9V5L12 1.8Z" fill="#1A8CFF" />
      <path d="M12 6.2v11.6M9.4 7.8h5.2" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
