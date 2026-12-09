import type { SearchCriteria } from "../validation";

export type Slot = {
  slotId: string;
  roomId: number;
  roomSlug: string;
  roomName: string;
  location: string;
  date: string;
  startHour: number;
  capacity: number;
  layout: string;
  equipment: string[];
};

export type SearchResult = {
  criteria: SearchCriteria;
  total: number;
  slots: Slot[];
  // set when nothing matched, so the UI can say something more useful than "no results"
  hint?: string;
};

export type DraftStatus = "open" | "confirmed" | "stale" | "superseded" | "expired";

export type DraftView = {
  id: string;
  status: DraftStatus;
  slot: Slot;
  criteria: SearchCriteria;
  expiresAt: string;
  reservationId?: string;
};

export type ReservationView = {
  id: string;
  status: "confirmed" | "cancelled";
  roomName: string;
  roomSlug: string;
  location: string;
  date: string;
  startHour: number;
  bookerName: string;
  createdAt: string;
  upcoming: boolean;
};
