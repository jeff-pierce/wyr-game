const API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-20250514";

function getAgeInstruction(ageMode) {
  if (ageMode === "adult") {
    return "You can be edgy, slightly crude, and use adult humor. Nothing offensive or hateful.";
  }
  return "Keep it completely clean and appropriate for all ages including children.";
}

function buildPrompt(body) {
  const { type, ageMode } = body;

  if (type === "round") {
    const { optionA, optionB, playerChoices } = body;
    return {
      prompt: `You are a witty, playful party game host. A group just answered a Would You Rather question. Write a single short roast (2-3 sentences max, funny and light, no mean-spirited personal attacks) about this round. The question was: "${optionA} OR ${optionB}". ${getAgeInstruction(ageMode)}. ${playerChoices}. Make it funny and reference the specific nicknames. Keep it punchy.`,
      maxTokens: 300,
    };
  }

  if (type === "final") {
    const { playerSummary } = body;
    return {
      prompt: `You are a witty party game host wrapping up a Would You Rather game. Write a short funny personalized roast for each player based on their answer patterns. Keep each roast to 1-2 sentences. ${getAgeInstruction(ageMode)}. Here are the players and their choices across all rounds: ${playerSummary}. After all roasts, end with a warm group sign-off line. Respond ONLY with a JSON object, no markdown, no preamble, in this exact structure: { "players": [ { "nickname": string, "roast": string } ], "signoff": string }`,
      maxTokens: 600,
    };
  }

  return null;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is not set");
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Roast service not configured" }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Invalid JSON body" }),
    };
  }

  const promptData = buildPrompt(body);
  if (!promptData) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Unknown roast type" }),
    };
  }

  const { prompt, maxTokens } = promptData;

  let claudeResponse;
  try {
    claudeResponse = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }],
      }),
    });
  } catch (err) {
    console.error("Fetch to Anthropic failed", err);
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Failed to reach Anthropic" }),
    };
  }

  if (!claudeResponse.ok) {
    const errText = await claudeResponse.text();
    console.error("Anthropic API error", claudeResponse.status, errText);
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Anthropic returned an error" }),
    };
  }

  const data = await claudeResponse.json();
  const text = (data?.content?.[0]?.text ?? "").trim();

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  };
};
