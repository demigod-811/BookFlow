// Central place for the numbers the whole app agrees on.

export const VENUE_TIMEZONE = process.env.VENUE_TIMEZONE || "Asia/Kolkata";

// Rooms are bookable in one hour slots between these hours (24h clock).
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 20; // last slot starts at 19:00

// How many days ahead (including today) people can book.
export const BOOKING_HORIZON_DAYS = 14;

export const MAX_CAPACITY = 20;

// Drafts are held for a few minutes, after that the user has to search again.
export const DRAFT_TTL_MINUTES = 15;

export const SESSION_COOKIE = "bf_session";
export const ADMIN_COOKIE = "bf_admin";
export const AUTH_COOKIE = "bf_auth";
export const AUTH_SESSION_DAYS = 30;

export const EQUIPMENT = [
  "projector",
  "whiteboard",
  "video-call",
  "sound-system",
  "standing-desks",
  "step-free",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  projector: "Projector",
  whiteboard: "Whiteboard",
  "video-call": "Video-call kit",
  "sound-system": "Sound system",
  "standing-desks": "Standing desks",
  "step-free": "Step-free access",
};

export const LAYOUTS = ["boardroom", "classroom", "u-shape", "open-plan", "pod"] as const;
export type Layout = (typeof LAYOUTS)[number];

export const LAYOUT_LABELS: Record<Layout, string> = {
  boardroom: "Boardroom table",
  classroom: "Classroom rows",
  "u-shape": "U-shape",
  "open-plan": "Open plan",
  pod: "Small pod",
};
