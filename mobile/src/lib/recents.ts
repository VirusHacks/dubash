/** Call history kept only on this phone (like FaceTime's Recents). */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { Peer } from "./api";

export type Outcome = "answered" | "declined" | "no-answer" | "cancelled";

export interface Recent {
  id: string;
  peer: Peer;
  video: boolean;
  direction: "out" | "in";
  outcome: Outcome;
  at: number;
  durationMs?: number;
}

const KEY = "dubash.recents";
const KEEP = 50;
let items: Recent[] = [];
let loaded = false;
const subs = new Set<() => void>();

function emit() {
  for (const fn of subs) fn();
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    items = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]");
  } catch {
    items = [];
  }
  emit();
}

export function addRecent(r: Recent) {
  items = [r, ...items.filter((x) => x.id !== r.id)].slice(0, KEEP);
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});
}

export function useRecents(): Recent[] {
  void load();
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => items,
  );
}

const OUTCOME_FROM_REASON: Record<string, Outcome> = {
  "Call declined": "declined",
  "No answer": "no-answer",
};

export function outcomeFor(connected: boolean, reason: string | undefined, direction: "out" | "in"): Outcome {
  if (connected) return "answered";
  if (reason && OUTCOME_FROM_REASON[reason]) return OUTCOME_FROM_REASON[reason];
  return direction === "out" ? "cancelled" : "declined";
}
