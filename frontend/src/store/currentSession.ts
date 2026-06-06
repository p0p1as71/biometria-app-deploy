// Module-level singleton store for in-flight session data
import type { TankData } from "./types";

type Listener = () => void;

class CurrentSessionStore {
  tanks: TankData[] = [];
  imageBase64: string | null = null;
  capturedAt: string | null = null;
  sheetDate: string | null = null;
  private listeners = new Set<Listener>();

  set(tanks: TankData[], imageBase64: string | null, sheetDate: string | null = null) {
    this.tanks = tanks;
    this.imageBase64 = imageBase64;
    this.capturedAt = new Date().toISOString();
    this.sheetDate = sheetDate;
    this.listeners.forEach((l) => l());
  }

  clear() {
    this.tanks = [];
    this.imageBase64 = null;
    this.capturedAt = null;
    this.sheetDate = null;
    this.listeners.forEach((l) => l());
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const currentSession = new CurrentSessionStore();
