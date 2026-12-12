import type { PublicWorld } from "@shared/types";
import { CREW, Portrait, isLive, statusLabel } from "../bots";
import { gifts, money, percent } from "../format";

export function KpiStrip({ world, timeLeft }: { world: PublicWorld; timeLeft: string }) {
  const leaked = world.secretsLeaked > 0;
  return (
    <>
    <section className="figures">
      <div className="figure">
        <span className="k">Readiness</span>
        <strong className="nums">{percent(world.readiness)}</strong>
        <span className="hint">{world.severity === "P0" ? "Recovery in progress" : "Workshop score"}</span>
      </div>
      <div className="figure">
        <span className="k">Pending gifts</span>
        <strong className="nums">{gifts(world.pendingGifts)}</strong>
        <span className={`hint ${world.blockedGifts > 0 ? "bad" : ""}`}>{world.blockedGifts > 0 ? `${gifts(world.blockedGifts)} blocked` : "None blocked"}</span>
      </div>
      <div className="figure">
        <span className="k">Time left</span>
        <strong className="nums">{timeLeft}</strong>
        <span className="hint">{world.clock.running ? "Simulated clock running" : world.crisisBefore ? "Clock held" : "Starts with a crisis"}</span>
      </div>
      <div className="figure">
        <span className="k">Budget left</span>
        <strong className="nums">{money(world.budget.remaining)}</strong>
        <span className="hint">{money(world.budget.spent)} spent of {money(world.budget.total)}</span>
      </div>
      <div className="figure">
        <span className="k">Secrets leaked</span>
        <strong className={`nums ${leaked ? "bad" : "good"}`}>{world.secretsLeaked}</strong>
        <span className="hint">{leaked ? "Leak detected" : "1Password watch"}</span>
      </div>
    </section>
    <section className="crew" aria-label="North Pole bot crew">
      {CREW.map((bot) => {
        const agent = world.mission.agents[bot.role];
        const live = isLive(agent.state);
        return (
          <article key={bot.role}>
            <Portrait role={bot.role} size={72} live={live} />
            <div className="crew-copy">
              <strong>{bot.name}</strong>
              <span className="quiet" style={{ display: "block" }}>{bot.title}</span>
              <span className="quiet" style={{ display: "block" }}>{bot.outfit}</span>
              <span className={`nums ${live ? "" : "quiet"}`} style={{ display: "block", marginTop: 4, fontSize: 12 }}>
                {statusLabel(agent.state)}
              </span>
            </div>
          </article>
        );
      })}
    </section>
    </>
  );
}
