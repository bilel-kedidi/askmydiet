/** Seconds left until `endsAt`, measured on the server's clock (a phone clock can be wrong or changed by the user). */
export function secondsLeft(endsAt: string, offsetMs: number, now: number = Date.now()): number {
  return Math.max(0, Math.floor((Date.parse(endsAt) - (now + offsetMs)) / 1000));
}

/** `2d 03:14:09` while there are days left, `03:14:09` after that. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(s / 86400);
  const hms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return days > 0 ? `${days}d ${hms}` : hms;
}
