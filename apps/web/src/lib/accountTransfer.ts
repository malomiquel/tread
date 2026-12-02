import type { TrackPoint } from "@tread/core/geo";
import type { Exertion } from "@tread/core/plan";
import {
  TRANSFER_FORMAT, TRANSFER_VERSION, type Transfer, type TransferPlan, type TransferRoute, type TransferRun,
  type TransferSession, type TransferShoe,
} from "@tread/core/transfer";

/**
 * An account read back as the file "Switch phones" writes, so a phone can
 * restore it with the code it already has for that file.
 *
 * Pure: it takes rows as the database returns them and shapes them, so it can
 * be tested without one. Reading the rows is `restore.ts`'s.
 */

/** The setting the server keeps the phone's units under; never sent back. */
export const PHONE_UNITS_KEY = "phoneUnits";

/** Runs per page: tracks are heavy, and a response may not pass 4.5 MB. */
export const RUNS_PER_PAGE = 20;

export interface OutingRow {
  startedAt: Date;
  endedAt: Date | null;
  activity: string;
  name: string | null;
  distanceM: number;
  durationS: number;
  avgPaceSKm: number | null;
  elevationGainM: number | null;
  fastestKmS: number | null;
  cadenceSpm: number | null;
  exertion: number | null;
  sessionId: string | null;
  shoeRef: number | null;
  tags: string[];
  note: string | null;
  blocks: unknown;
  laps: unknown;
  weather: unknown;
  heart: unknown;
  track: { points: unknown } | null;
}

export interface RouteRow {
  name: string;
  createdAt: Date;
  waypoints: unknown;
  legs: unknown;
  place: string | null;
  race: unknown;
}

export interface ShoeRow {
  ref: number;
  name: string;
  addedAt: Date;
  startM: number;
  limitM: number;
  retired: boolean;
  isDefault: boolean;
}

export interface WorkoutRow {
  ref: number;
  name: string;
  createdAt: Date;
  groups: unknown;
}

const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/**
 * One outing as the phone stores a run. The route it followed is not linked:
 * the server knows a route by when it was drawn, not by the phone's own id
 * the run names it by.
 */
export function outingToRun(row: OutingRow): TransferRun {
  const exertion = row.exertion !== null && row.exertion >= 1 && row.exertion <= 5 ? (row.exertion as Exertion) : null;
  return {
    startedAt: row.startedAt.getTime(),
    endedAt: row.endedAt ? row.endedAt.getTime() : null,
    distanceM: row.distanceM,
    durationS: row.durationS,
    avgPaceSKm: row.avgPaceSKm,
    name: row.name,
    elevationGainM: row.elevationGainM,
    fastestKmS: row.fastestKmS,
    cadenceSpm: row.cadenceSpm,
    exertion,
    sessionId: row.sessionId,
    blocks: list(row.blocks),
    laps: list(row.laps),
    weather: (row.weather ?? null) as TransferRun["weather"],
    heart: (row.heart ?? null) as TransferRun["heart"],
    shoeId: row.shoeRef,
    activity: row.activity,
    tags: row.tags,
    note: row.note,
    points: list<TrackPoint>(row.track?.points),
  };
}

export function routeToTransfer(row: RouteRow): TransferRoute {
  return {
    name: row.name,
    createdAt: row.createdAt.getTime(),
    waypoints: list(row.waypoints),
    legs: list(row.legs),
    place: row.place,
    ...(row.race ? { race: row.race as TransferRoute["race"] } : {}),
  };
}

export function shoeToTransfer(row: ShoeRow): TransferShoe {
  return {
    id: row.ref, name: row.name, addedAt: row.addedAt.getTime(), startM: row.startM, limitM: row.limitM,
    retired: row.retired, isDefault: row.isDefault,
  };
}

export function workoutToTransfer(row: WorkoutRow): TransferSession {
  return { id: row.ref, name: row.name, createdAt: row.createdAt.getTime(), groups: list(row.groups) };
}

/** The settings as the phone stored them, without what only the server keeps. */
export function settingsToTransfer(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key !== PHONE_UNITS_KEY && typeof item === "string") out[key] = item;
  }
  return out;
}

export interface AccountPage {
  runs: OutingRow[];
  /** Only on the first page: everything that is not a run. */
  rest: {
    routes: RouteRow[];
    shoes: ShoeRow[];
    workouts: WorkoutRow[];
    plan: unknown;
    settings: unknown;
  } | null;
}

/**
 * One page of the account. The first carries the routes, shoes, sessions,
 * plan and settings with its runs; the others carry runs alone, with no plan
 * and no settings, which the phone's restore reads as nothing to change.
 */
export function accountTransfer(page: AccountPage, now = Date.now()): Transfer {
  return {
    format: TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    exportedAt: now,
    runs: page.runs.map(outingToRun),
    routes: page.rest ? page.rest.routes.map(routeToTransfer) : [],
    plan: page.rest?.plan ? (page.rest.plan as TransferPlan) : null,
    sessions: page.rest ? page.rest.workouts.map(workoutToTransfer) : [],
    shoes: page.rest ? page.rest.shoes.map(shoeToTransfer) : [],
    settings: page.rest ? settingsToTransfer(page.rest.settings) : {},
  };
}
