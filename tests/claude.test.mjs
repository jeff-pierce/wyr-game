import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { askClaude, describeGame, describeRound } from "../netlify/functions/roast/claude.mjs";

function fakeClient(text, stop_reason = "end_turn") {
  const sent = [];
  const client = new Anthropic({
    apiKey: "test",
    maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push(JSON.parse(init.body));
      return Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text }], stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
    },
  });
  return { client, sent };
}
const round = { type: "round", ageMode: "family", question: { optionA: "Fly", optionB: "Swim" }, players: [{ nickname: "Quokka", choice: "A" }, { nickname: "Fossa", choice: "B" }, { nickname: "Tapir", choice: "B" }] };
const final = { type: "final", ageMode: "family", players: [{ nickname: "Quokka", picks: ["A", null] }] };

test("round roast sends the question and returns the text", async () => {
  const { client, sent } = fakeClient(" Nice one. ");
  assert.deepEqual(await askClaude(client, round), { text: "Nice one." });
  assert.match(sent[0].messages[0].content, /Fly OR Swim.*Quokka was The Odd One Out/);
  assert.ok(sent[0].max_tokens <= 3000);
});

test("final roast returns players and a sign-off", async () => {
  const answer = { players: [{ nickname: "Quokka", roast: "Bold." }], signoff: "Bye!" };
  const { client, sent } = fakeClient(JSON.stringify(answer));
  assert.deepEqual(await askClaude(client, final), answer);
  assert.equal(sent[0].output_config.format.type, "json_schema");
  assert.ok(sent[0].max_tokens <= 3000);
});

test("cut-off or refused replies are errors", async () => {
  for (const reason of ["max_tokens", "refusal"]) {
    await assert.rejects(askClaude(fakeClient("partial", reason).client, round));
    await assert.rejects(askClaude(fakeClient("{}", reason).client, final));
  }
});

test("choices are described the way the game did before", () => {
  assert.equal(describeRound(round.players), "Quokka chose Option A. Fossa, Tapir chose Option B. Quokka was The Odd One Out.");
  assert.equal(describeGame(final.players), "Quokka => R1:A, R2:-");
});
