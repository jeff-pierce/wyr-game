import { z } from "zod";
import { nicknameCategories } from "../../../src/data/nicknames.js";
import { questions } from "../../../src/data/questions.js";

const MAX_BODY_CHARS = 6000;
const questionsById = new Map(questions.map((q) => [q.id, q]));
const nicknames = new Set(Object.values(nicknameCategories).flat());

// Only the game's own questions and nicknames are accepted, never free text, so
// this endpoint cannot be used to send Claude arbitrary prompts.
const nickname = z.string().refine((name) => nicknames.has(name));
const pick = z.enum(["A", "B"]).nullable();
const ageMode = z.enum(["family", "adult"]);
const unique = (players) => new Set(players.map((p) => p.nickname)).size === players.length;

const requestSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("round"),
    ageMode,
    questionId: z.string().refine((id) => questionsById.has(id)),
    players: z.array(z.strictObject({ nickname, choice: pick })).min(1).max(20).refine(unique),
  }),
  z.strictObject({
    type: z.literal("final"),
    ageMode,
    players: z
      .array(z.strictObject({ nickname, picks: z.array(pick).min(1).max(10) }))
      .min(1)
      .max(20)
      .refine(unique),
  }),
]);

const reply = (status, body) => Response.json(body, { status });

export function createHandler({ verifyPlayer, claimSlot, ask }) {
  return async function handler(req) {
    if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

    const token = /^Bearer (\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
    if (!token) return reply(401, { error: "Sign-in required" });

    let playerId;
    try {
      playerId = await verifyPlayer(token);
    } catch (error) {
      console.warn("Sign-in check failed:", error.message);
      return reply(401, { error: "Sign-in required" });
    }

    let parsed;
    try {
      const raw = await req.text();
      if (raw.length > MAX_BODY_CHARS) return reply(413, { error: "Request too large" });
      parsed = requestSchema.safeParse(JSON.parse(raw));
    } catch {
      return reply(400, { error: "Invalid request" });
    }
    if (!parsed.success) return reply(400, { error: "Invalid request" });

    try {
      if (!(await claimSlot(playerId))) return reply(429, { error: "Daily roast limit reached" });
    } catch (error) {
      // If usage cannot be counted, do not spend money.
      console.error("Usage limit check failed:", error);
      return reply(503, { error: "Roasts are unavailable right now" });
    }

    const data = parsed.data;
    try {
      const request = data.type === "round" ? { ...data, question: questionsById.get(data.questionId) } : data;
      return reply(200, await ask(request));
    } catch (error) {
      console.error("Roast request failed:", error);
      return reply(502, { error: "Could not generate a roast" });
    }
  };
}
