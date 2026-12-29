import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { getStore } from "@netlify/blobs";
import { BlobsServer } from "@netlify/blobs/server";
import { createSlotClaimer, DAILY_LIMIT, PLAYER_DAILY_LIMIT } from "../netlify/functions/roast/limits.mjs";

let server, directory, address;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "wyr-blobs-"));
  server = new BlobsServer({ directory, token: "local-test" });
  address = await server.start();
});
after(async () => {
  await server.stop();
  await rm(directory, { recursive: true, force: true });
});

const store = (name) =>
  getStore({ name, siteID: "test", token: "local-test", edgeURL: `http://localhost:${address.port}`, uncachedEdgeURL: `http://localhost:${address.port}`, consistency: "strong" });
const countTrue = (results) => results.filter(Boolean).length;

test("one player stops at their limit, then resets the next day", async () => {
  let day = "2026-01-01T12:00:00Z";
  const claim = createSlotClaimer(store("player"), { now: () => new Date(day), playerLimit: 6 });
  const results = [];
  for (let i = 0; i < 6 + 3; i += 1) results.push(await claim("a"));
  assert.equal(countTrue(results), 6);
  assert.equal(await claim("b"), true);
  day = "2026-01-02T00:00:00Z";
  assert.equal(await claim("a"), true);
});

// Netlify's local test server checks and writes in two steps, so simultaneous
// writes can both succeed there. Production writes are documented as atomic, so
// the rush tests use a small atomic store. `stale` hides existing slots from
// list(), because Netlify does not promise that list() is up to date.
function atomicStore({ stale = false } = {}) {
  const keys = new Set();
  const pause = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 3));
  return {
    async list({ prefix }) {
      await pause();
      return { blobs: stale ? [] : [...keys].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) };
    },
    async set(key, _value, { onlyIfNew }) {
      await pause();
      if (onlyIfNew && keys.has(key)) return { modified: false };
      keys.add(key);
      return { modified: true };
    },
  };
}

for (const stale of [false, true]) {
  test(`a rush of players cannot pass the site limit (stale counts: ${stale})`, async () => {
    const claim = createSlotClaimer(atomicStore({ stale }));
    const results = await Promise.all(Array.from({ length: DAILY_LIMIT + 50 }, (_, i) => claim(`p${i}`)));
    assert.equal(countTrue(results), DAILY_LIMIT);
    assert.equal(await claim("late"), false);
  });

  test(`one player rushing cannot pass their own limit (stale counts: ${stale})`, async () => {
    const claim = createSlotClaimer(atomicStore({ stale }));
    const results = await Promise.all(Array.from({ length: PLAYER_DAILY_LIMIT + 20 }, () => claim("a")));
    assert.equal(countTrue(results), PLAYER_DAILY_LIMIT);
  });
}

test("the real limits stay at the agreed values", () => {
  assert.equal(DAILY_LIMIT, 150);
  assert.equal(PLAYER_DAILY_LIMIT, 44);
});
