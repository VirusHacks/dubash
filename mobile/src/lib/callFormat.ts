/** Display helpers for call history (shared by Home and Calls). */
import type { IconName } from "../components/Icon";
import type { Recent } from "./recents";

export function when(at: number): string {
  const d = new Date(at);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days === 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function recentSubtitle(r: Recent): string {
  const kind = r.video ? "Video" : "Voice";
  const what = {
    answered: r.direction === "out" ? "Outgoing" : "Incoming",
    declined: r.direction === "out" ? "Declined" : "Missed",
    "no-answer": "No answer",
    cancelled: "Cancelled",
  }[r.outcome];
  const mins = r.durationMs ? ` · ${Math.max(1, Math.round(r.durationMs / 60000))} min` : "";
  return `${what} ${kind.toLowerCase()} call${mins}`;
}

/** Missed = someone rang you and you didn't pick up. */
export function isMissed(r: Recent): boolean {
  return r.outcome !== "answered" && r.direction === "in";
}

export function recentIcon(r: Recent): IconName {
  if (isMissed(r)) return "phoneMissed";
  return r.direction === "in" ? "phoneIncoming" : "phoneOutgoing";
}

export function greetingFor(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
