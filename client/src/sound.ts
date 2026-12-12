type Cue = "crisis" | "approval" | "verified";

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  const Ctx = window.AudioContext;
  if (!Ctx) return null;
  if (!context) context = new Ctx();
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(ctx: AudioContext, frequency: number, when: number, duration: number, type: OscillatorType, gain: number) {
  const oscillator = ctx.createOscillator();
  const amp = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(gain, when + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  oscillator.connect(amp);
  amp.connect(ctx.destination);
  oscillator.start(when);
  oscillator.stop(when + duration + 0.02);
}

export function playCue(cue: Cue): void {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (cue === "crisis") {
    tone(ctx, 392, now, 0.28, "triangle", 0.05);
    tone(ctx, 494, now + 0.12, 0.32, "triangle", 0.04);
    return;
  }
  if (cue === "approval") {
    tone(ctx, 659, now, 0.16, "sine", 0.04);
    tone(ctx, 784, now + 0.1, 0.2, "sine", 0.035);
    return;
  }
  tone(ctx, 523, now, 0.4, "triangle", 0.045);
  tone(ctx, 659, now + 0.08, 0.42, "triangle", 0.04);
  tone(ctx, 784, now + 0.16, 0.5, "sine", 0.035);
}
