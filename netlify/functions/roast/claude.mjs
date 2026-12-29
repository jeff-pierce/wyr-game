import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

const MODEL = "claude-sonnet-5-6";

const finalSchema = z.object({
  players: z.array(z.object({ nickname: z.string(), roast: z.string() })),
  signoff: z.string(),
});

const ageInstruction = (ageMode) =>
  ageMode === "adult"
    ? "You can be edgy, slightly crude, and use adult humor. Nothing offensive or hateful."
    : "Keep it completely clean and appropriate for all ages including children.";

export function describeRound(players) {
  const optionA = players.filter((p) => p.choice === "A").map((p) => p.nickname);
  const optionB = players.filter((p) => p.choice === "B").map((p) => p.nickname);
  const names = (list) => (list.length ? list.join(", ") : "Nobody");

  let sideTag = "";
  if (optionA.length === optionB.length) {
    sideTag = "Both sides were equally divided.";
  } else {
    const minority = optionA.length < optionB.length ? optionA : optionB;
    if (minority.length === 1) sideTag = `${minority[0]} was The Odd One Out.`;
    if (minority.length > 1) sideTag = `${minority.join(", ")} were The Rebels.`;
  }
  return `${names(optionA)} chose Option A. ${names(optionB)} chose Option B. ${sideTag}`.trim();
}

export function describeGame(players) {
  return players
    .map((p) => `${p.nickname} => ${p.picks.map((pick, i) => `R${i + 1}:${pick || "-"}`).join(", ")}`)
    .join(" | ");
}

function requireFinished(message) {
  if (message.stop_reason !== "end_turn") throw new Error(`No usable roast: ${message.stop_reason}`);
}

export async function askClaude(client, request) {
  if (request.type === "round") {
    const { optionA, optionB } = request.question;
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: `You are a witty, playful party game host. A group just answered a Would You Rather question. Write a single short roast (2-3 sentences max, funny and light, no mean-spirited personal attacks) about this round. The question was: "${optionA} OR ${optionB}". ${ageInstruction(request.ageMode)} ${describeRound(request.players)} Make it funny and reference the specific nicknames. Keep it punchy. Reply with only the roast.`,
        },
      ],
    });
    requireFinished(message);
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    return { text };
  }

  const message = await client.messages.parse({
    model: MODEL,
    max_tokens: 3000,
    output_config: { effort: "low", format: zodOutputFormat(finalSchema) },
    messages: [
      {
        role: "user",
        content: `You are a witty party game host wrapping up a Would You Rather game. Write a short funny personalized roast for each player based on their answer patterns. Keep each roast to 1-2 sentences. ${ageInstruction(request.ageMode)} Here are the players and their choices across all rounds: ${describeGame(request.players)}. Include every player once, using their exact nickname. Finish with a warm group sign-off line in signoff.`,
      },
    ],
  });
  requireFinished(message);
  if (!message.parsed_output) throw new Error("No usable roast: empty reply");
  return message.parsed_output;
}
