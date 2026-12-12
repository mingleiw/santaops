import type { AgentRole, AgentRunState } from "@shared/types";

export const CREW: Array<{
  role: AgentRole;
  name: string;
  title: string;
  outfit: string;
  src: string;
}> = [
  {
    role: "chief",
    name: "Chief",
    title: "Chief of Staff",
    outfit: "Crimson coat",
    src: "/avatars/chief-bot.jpg",
  },
  {
    role: "engineering",
    name: "Engineering",
    title: "Engineering elf",
    outfit: "Fair Isle",
    src: "/avatars/engineering-bot.jpg",
  },
  {
    role: "logistics",
    name: "Logistics",
    title: "Logistics elf",
    outfit: "Reindeer wing",
    src: "/avatars/logistics-bot.jpg",
  },
  {
    role: "security",
    name: "Security",
    title: "Security elf",
    outfit: "Holly watch",
    src: "/avatars/security-bot.jpg",
  },
];

export function actorRole(actor?: string): AgentRole | null {
  if (!actor) return null;
  const key = actor.toLowerCase();
  if (key.includes("chief")) return "chief";
  if (key.includes("engineer")) return "engineering";
  if (key.includes("logistic")) return "logistics";
  if (key.includes("security")) return "security";
  return null;
}

export function statusLabel(state: AgentRunState | string): string {
  if (state === "thinking" || state === "calling_tool") return "investigating";
  if (state === "awaiting_approval") return "awaiting approval";
  return state.replaceAll("_", " ");
}

export function isLive(state: string): boolean {
  return state === "thinking" || state === "calling_tool" || state === "awaiting_approval";
}

const FLAKES = [
  { left: "6%", delay: "0s", duration: "18s", size: 2 },
  { left: "14%", delay: "4s", duration: "22s", size: 3 },
  { left: "27%", delay: "1s", duration: "16s", size: 2 },
  { left: "41%", delay: "7s", duration: "24s", size: 3 },
  { left: "53%", delay: "2s", duration: "19s", size: 2 },
  { left: "66%", delay: "9s", duration: "21s", size: 3 },
  { left: "78%", delay: "3s", duration: "17s", size: 2 },
  { left: "88%", delay: "6s", duration: "23s", size: 2 },
  { left: "34%", delay: "11s", duration: "20s", size: 3 },
  { left: "72%", delay: "13s", duration: "18s", size: 2 },
];

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((flake) => (
        <span
          key={flake.left + flake.delay}
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            width: flake.size,
            height: flake.size,
          }}
        />
      ))}
    </div>
  );
}

export function Portrait({ role, size, live }: { role: AgentRole; size: number; live?: boolean }) {
  const bot = CREW.find((item) => item.role === role);
  if (!bot) return null;
  return (
    <img
      className={`portrait ${live ? "portrait-live" : ""}`}
      src={bot.src}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
    />
  );
}
