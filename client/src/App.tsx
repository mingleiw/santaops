import { useEffect, useRef, useState } from "react";
import type { MissionClock, PublicWorld, ScenarioId, ServiceId } from "@shared/types";
import { Approvals } from "./components/Approvals";
import { Feeds } from "./components/Feeds";
import { Header } from "./components/Header";
import { KpiStrip } from "./components/KpiStrip";
import { MissionBar } from "./components/MissionBar";
import { VaultPanel } from "./components/VaultPanel";
import { Snow } from "./bots";
import { BudgetCheck, PlanCallout, RecoveryPayoff } from "./components/StagePanels";
import { Topology } from "./components/Topology";
import { playCue } from "./sound";

const DEFAULT_GOAL = "Fix everything before midnight. Stay under $5,000.";

export function App() {
  const [world, setWorld] = useState<PublicWorld | null>(null);
  const [selected, setSelected] = useState<ServiceId>("factory");
  const [goal, setGoal] = useState(DEFAULT_GOAL);
  const [banner, setBanner] = useState<string | null>(null);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [soundOn, setSoundOn] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const heard = useRef<PublicWorld | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let closed = false;
    let source: EventSource | null = null;
    let retry = 0;
    const apply = (next: PublicWorld) => {
      if (closed) return;
      setWorld((current) => {
        if (!current) return next;
        if (next.stateVersion < current.stateVersion) return current;
        return next;
      });
    };
    const connect = () => {
      source?.close();
      source = new EventSource("/api/events");
      source.onmessage = (message) => {
        try {
          const payload = JSON.parse(message.data) as { world?: PublicWorld };
          if (payload.world) apply(payload.world);
        } catch {
          // Ignore a partial frame. The next snapshot or poll will reconcile.
        }
      };
      source.onerror = () => {
        source?.close();
        if (closed) return;
        retry = window.setTimeout(connect, 1000);
      };
    };
    void fetch("/api/world", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: PublicWorld) => apply(data))
      .catch(() => setBanner("Cannot reach the SantaOps API."));
    connect();
    const poll = window.setInterval(() => {
      setWorld((current) => {
        const hot =
          current &&
          (current.mission.status === "running" ||
            current.mission.status === "awaiting_approval" ||
            current.incidents.some((incident) => incident.status === "open"));
        if (hot) {
          void fetch("/api/world", { cache: "no-store" })
            .then((response) => response.json())
            .then((data: PublicWorld) => apply(data))
            .catch(() => undefined);
        }
        return current;
      });
    }, 2000);
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearInterval(poll);
      source?.close();
    };
  }, []);

  useEffect(() => {
    if (!world) return;
    const previous = heard.current;
    if (soundOn && previous) {
      const crisis = previous.activeScenario !== world.activeScenario && world.severity === "P0";
      const pendingBefore = previous.approvals.filter((item) => item.status === "pending").length;
      const pendingNow = world.approvals.filter((item) => item.status === "pending").length;
      const verified = !previous.verification.allPassed && world.verification.allPassed && world.crisisBefore;
      if (crisis) playCue("crisis");
      else if (pendingNow > pendingBefore) playCue("approval");
      else if (verified) playCue("verified");
    }
    heard.current = world;
  }, [world, soundOn]);

  useEffect(() => {
    if (!world) return;
    const ranked = [...world.services].sort((a, b) => healthRank(a.health) - healthRank(b.health));
    const worst = ranked[0];
    if (worst && worst.health !== "healthy") setSelected(worst.id);
  }, [world?.activeScenario, world?.severity]);

  function acceptWorld(next: PublicWorld, force = false) {
    setWorld((current) => {
      if (!current || force) return next;
      if (next.stateVersion < current.stateVersion) return current;
      return next;
    });
  }

  async function inject(scenarioId: ScenarioId) {
    const response = await fetch("/api/disaster", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scenarioId }),
    });
    const data = (await response.json()) as { error?: string; world?: PublicWorld };
    if (!response.ok) setBanner(data.error ?? "Disaster rejected.");
    else setBanner(null);
    if (data.world) acceptWorld(data.world);
  }

  async function reset() {
    const response = await fetch("/api/reset", { method: "POST" });
    const data = (await response.json()) as { world: PublicWorld };
    acceptWorld(data.world, true);
    setBanner(null);
    setSelected("factory");
  }

  async function decide(id: string, decision: "approve" | "deny") {
    const response = await fetch(`/api/approvals/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-santaops-actor": "human-operator" },
      body: JSON.stringify({ decision, approver: "human-operator" }),
    });
    const data = (await response.json()) as { error?: string; world?: PublicWorld };
    if (!response.ok) setBanner(data.error ?? "Approval rejected.");
    else setBanner(null);
    if (data.world) acceptWorld(data.world);
  }

  async function dispatch() {
    setBanner(null);
    const response = await fetch("/api/mission", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ goal }),
    });
    const data = (await response.json()) as { error?: string; mission?: PublicWorld["mission"] };
    if (!response.ok) {
      setBanner(data.error ?? "Mission rejected.");
      return;
    }
    setWorld((current) => (current && data.mission ? { ...current, mission: data.mission } : current));
  }

  if (!world) {
    return (
      <main className="loading">
        <p>Linking the desk</p>
      </main>
    );
  }

  return (
    <div className="desk">
      <Snow />
      <Header
        world={world}
        clock={clock}
        soundOn={soundOn}
        mcpOpen={mcpOpen}
        onToggleSound={() => setSoundOn((value) => !value)}
        onToggleMcp={() => setMcpOpen((value) => !value)}
        onDisaster={(id) => void inject(id)}
        onReset={() => void reset()}
      />
      <KpiStrip world={world} timeLeft={formatTimeLeft(world.clock)} />
      {banner && <p className="banner">{banner}</p>}
      {world.budgetPlan && (
        <div className="solo">
          <BudgetCheck world={world} />
        </div>
      )}
      <Topology world={world} selected={selected} onSelect={setSelected} />
      <div className="solo">
        <VaultPanel world={world} />
      </div>
      <PlanCallout world={world} />
      <RecoveryPayoff world={world} />
      <div className="solo">
        <Approvals approvals={world.approvals} onDecide={(id, decision) => void decide(id, decision)} />
      </div>
      <main className="work feeds-only">
        <Feeds events={world.events} />
      </main>
      <MissionBar goal={goal} onGoal={setGoal} onDispatch={() => void dispatch()} status={world.mission.status} error={null} />
    </div>
  );
}

function formatTimeLeft(clock: MissionClock): string {
  let remaining = clock.remainingSeconds;
  if (clock.running) {
    const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(clock.asOf)) / 1000));
    remaining = Math.max(0, remaining - elapsed);
  }
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function healthRank(health: string): number {
  if (health === "offline") return 0;
  if (health === "degraded") return 1;
  return 2;
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
