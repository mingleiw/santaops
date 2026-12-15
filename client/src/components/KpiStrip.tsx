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
        <span className="hint">{world.severity === "P0" ? "Recovering" : "Score"}</span>
      </div>
      <div className="figure">
        <span className="k">Gifts</span>
        <strong className="nums">{gifts(world.pendingGifts)}</strong>
        <span className={`hint ${world.blockedGifts > 0 ? "bad" : ""}`}>{world.blockedGifts > 0 ? `${gifts(world.blockedGifts)} blocked` : "All clear"}</span>
      </div>
      <div className="figure">
        <span className="k">Time left</span>
        <strong className="nums">{timeLeft}</strong>
        <span className="hint">{world.clock.running ? "Running" : world.crisisBefore ? "Held" : "Standby"}</span>
      </div>
      <div className="figure">
        <span className="k">Budget left</span>
        <strong className="nums">{money(world.budget.remaining)}</strong>
        <span className="hint">{money(world.budget.spent)} spent</span>
      </div>
      <div className="figure">
        <span className="k">Leaked</span>
        <strong className={`nums ${leaked ? "bad" : "good"}`}>{world.secretsLeaked}</strong>
        <span className="hint">{leaked ? "Leak!" : "1Password"}</span>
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
              <span className={`nums ${live ? "" : "quiet"}`} style={{ display: "block", marginTop: 4, fontSize: 15, fontWeight: 500 }}>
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
