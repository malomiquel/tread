import assert from "node:assert/strict";
import { test } from "node:test";
import { readTransfer } from "@tread/core/transfer";
import { accountTransfer, outingToRun, settingsToTransfer, type OutingRow } from "./accountTransfer.ts";

const outing = (startedAt: number, extra: Partial<OutingRow> = {}): OutingRow => ({
  startedAt: new Date(startedAt), endedAt: new Date(startedAt + 1_800_000), activity: "run", name: "Footing",
  distanceM: 5000, durationS: 1800, avgPaceSKm: 360, elevationGainM: 12, fastestKmS: 340, cadenceSpm: 170,
  exertion: 3, sessionId: null, shoeRef: 2, tags: ["matin"], note: null, blocks: [], laps: [],
  weather: null, heart: null,
  track: { points: [{ lat: 48.1, lng: 1.5, t: startedAt }, { lat: 48.2, lng: 1.6, t: startedAt + 1000 }] },
  ...extra,
});

test("an outing comes back as the run the phone stored", () => {
  const run = outingToRun(outing(1_700_000_000_000));
  assert.equal(run.startedAt, 1_700_000_000_000);
  assert.equal(run.endedAt, 1_700_001_800_000);
  assert.equal(run.shoeId, 2);
  assert.equal(run.points.length, 2);
  assert.equal(run.routeId, undefined, "the phone's route id is not known to the server");
});

test("a run without a track, or with an exertion out of range, still reads", () => {
  const run = outingToRun(outing(1, { track: null, exertion: 9 }));
  assert.deepEqual(run.points, []);
  assert.equal(run.exertion, null);
});

test("the phone's worked-out units stay on the server", () => {
  assert.deepEqual(settingsToTransfer({ voice: "true", phoneUnits: "metric", broken: 3 }), { voice: "true" });
  assert.deepEqual(settingsToTransfer(null), {});
});

test("the first page carries everything, the others runs alone", () => {
  const first = accountTransfer({
    runs: [outing(1)],
    rest: {
      routes: [{ name: "Boucle", createdAt: new Date(5), waypoints: [], legs: [], place: null, race: null }],
      shoes: [{ ref: 2, name: "Pegasus", addedAt: new Date(3), startM: 0, limitM: 800_000, retired: false, isDefault: true }],
      workouts: [],
      plan: null,
      settings: { weeklyGoalKm: "30" },
    },
  }, 10);
  assert.equal(first.routes.length, 1);
  assert.equal(first.shoes?.[0].id, 2);
  assert.deepEqual(first.settings, { weeklyGoalKm: "30" });

  const later = accountTransfer({ runs: [outing(2)], rest: null }, 10);
  assert.deepEqual(later.routes, []);
  assert.equal(later.plan, null);
  assert.deepEqual(later.settings, {});
});

test("what is built is a file the phone accepts", () => {
  const transfer = accountTransfer({ runs: [outing(1)], rest: null }, 10);
  assert.ok(readTransfer(JSON.stringify(transfer)), "the phone's reader refuses it");
});
