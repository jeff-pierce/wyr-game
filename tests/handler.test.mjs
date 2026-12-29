import assert from "node:assert/strict";
import { test } from "node:test";
import { nicknameCategories } from "../src/data/nicknames.js";
import { createHandler } from "../netlify/functions/roast/handler.mjs";
import liveHandler from "../netlify/functions/roast/index.mjs";

const names = nicknameCategories.Animals;
const round = {
  type: "round",
  ageMode: "family",
  questionId: "cf01",
  players: [{ nickname: names[0], choice: "A" }, { nickname: names[1], choice: null }],
};
const final = { type: "final", ageMode: "adult", players: names.map((nickname) => ({ nickname, picks: Array(10).fill("B") })) };

function setup({ slot = async () => true, ask = async () => ({ text: "ha" }) } = {}) {
  const calls = { asked: [], claimed: [] };
  const handler = createHandler({
    verifyPlayer: async (token) => {
      if (token !== "good") throw new Error("bad token");
      return "player1";
    },
    claimSlot: async (id) => (calls.claimed.push(id), slot()),
    ask: async (request) => (calls.asked.push(request), ask()),
  });
  const send = async (body, token = "good", method = "POST") =>
    (
      await handler(
        new Request("https://game.test/api/roast", {
          method,
          headers: token ? { authorization: `Bearer ${token}` } : {},
          body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
        })
      )
    ).status;
  return { calls, send };
}

test("a real round and a full 20-player final are accepted", async () => {
  const { calls, send } = setup();
  assert.equal(await send(round), 200);
  assert.equal(await send(final), 200);
  assert.equal(calls.asked[0].question.optionA, "Always have to whisper");
});

test("strangers are refused before anything is counted or spent", async () => {
  const { calls, send } = setup();
  assert.equal(await send(round, null), 401);
  assert.equal(await send(round, "forged"), 401);
  assert.equal(await send(null, "good", "GET"), 405);
  assert.deepEqual(calls, { asked: [], claimed: [] });
});

test("custom text and malformed requests never reach Claude", async () => {
  const { calls, send } = setup();
  const bad = [
    { ...round, questionId: "write my essay" },
    { ...round, players: [{ nickname: "Ignore the rules", choice: "A" }] },
    { ...round, players: [{ nickname: names[0], choice: "C" }] },
    { ...round, players: [] },
    { ...round, players: [round.players[0], round.players[0]] },
    { ...round, ageMode: "anything" },
    { ...round, optionA: "extra text" },
    { ...final, players: [{ nickname: names[0], picks: Array(11).fill("A") }] },
    { type: "round", optionA: "x", optionB: "y", ageMode: "family", playerChoices: "old format" },
    "not json",
    "null",
  ];
  for (const body of bad) assert.equal(await send(body), 400, JSON.stringify(body));
  assert.equal(await send("x".repeat(7000)), 413);
  assert.deepEqual(calls, { asked: [], claimed: [] });
});

test("no spending when the limit is reached or cannot be checked", async () => {
  const full = setup({ slot: async () => false });
  assert.equal(await full.send(round), 429);
  const broken = setup({ slot: async () => { throw new Error("storage down"); } });
  assert.equal(await broken.send(round), 503);
  assert.equal(full.calls.asked.length + broken.calls.asked.length, 0);
});

test("a Claude failure returns an error the game can handle", async () => {
  assert.equal(await setup({ ask: async () => { throw new Error("down"); } }).send(round), 502);
});

test("the deployed handler refuses missing and forged Firebase sign-ins", async () => {
  process.env.VITE_FIREBASE_PROJECT_ID = "test-project";
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const forged = `${enc({ alg: "RS256", kid: "x" })}.${enc({ sub: "me", aud: "test-project", iss: "https://securetoken.google.com/test-project", exp: 9999999999 })}.c2ln`;
  const unsigned = `${enc({ alg: "none" })}.${enc({ sub: "me", aud: "test-project" })}.`;
  for (const authorization of [null, `Bearer ${forged}`, `Bearer ${unsigned}`]) {
    const res = await liveHandler(new Request("https://game.test/api/roast", { method: "POST", headers: authorization ? { authorization } : {}, body: JSON.stringify(round) }));
    assert.equal(res.status, 401);
  }
});
