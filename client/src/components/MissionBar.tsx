import { Portrait } from "../bots";

export function MissionBar({
  goal,
  onGoal,
  onDispatch,
  status,
  error,
}: {
  goal: string;
  onGoal: (goal: string) => void;
  onDispatch: () => void;
  status: string;
  error: string | null;
}) {
  const running = status === "running" || status === "awaiting_approval";
  return (
    <footer className="mission">
      <Portrait role="chief" size={40} />
      <label htmlFor="mission">Santa's mission</label>
      <input id="mission" value={goal} onChange={(event) => onGoal(event.target.value)} />
      <button type="button" className="btn btn-primary" onClick={onDispatch} disabled={running}>
        {running ? (status === "awaiting_approval" ? "Awaiting approval" : "Agents working") : "Dispatch agents"}
      </button>
      {error && <p className="note" style={{ color: "#c94038" }}>{error}</p>}
      {status === "awaiting_approval" && !error && <p className="note">An elf is paused. Approve or deny above and the mission continues.</p>}
    </footer>
  );
}
