const ROAST_ENDPOINT = "/.netlify/functions/roast";

async function callRoastFunction(payload) {
  let response;
  try {
    response = await fetch(ROAST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.warn("Roast function unreachable (running without netlify dev?)", err);
    return "";
  }

  if (!response.ok) {
    const text = await response.text();
    console.error("Roast function error", text);
    throw new Error("Roast function request failed");
  }

  const data = await response.json();
  return data.text ?? "";
}

export async function generateRoundRoast({ optionA, optionB, ageMode, playerChoices }) {
  return callRoastFunction({ type: "round", optionA, optionB, ageMode, playerChoices });
}

function extractJsonObject(rawText) {
  const trimmed = rawText.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  const candidate = trimmed.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch (error) {
    console.error("Failed to parse Claude JSON", error);
    return null;
  }
}

export async function generateFinalRoasts({ ageMode, playerSummary }) {
  const text = await callRoastFunction({ type: "final", ageMode, playerSummary });

  const parsed = extractJsonObject(text);
  if (!parsed || !Array.isArray(parsed.players) || typeof parsed.signoff !== "string") {
    throw new Error("Invalid final roast response from Claude");
  }

  return parsed;
}
