import { auth } from "./firebase";

const ROAST_ENDPOINT = "/api/roast";

async function callRoastFunction(payload) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Not signed in");

  const response = await fetch(ROAST_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Roast request failed (${response.status})`);
  }
  return response.json();
}

export async function generateRoundRoast({ questionId, ageMode, players }) {
  const { text } = await callRoastFunction({ type: "round", questionId, ageMode, players });
  return text ?? "";
}

export async function generateFinalRoasts({ ageMode, players }) {
  const result = await callRoastFunction({ type: "final", ageMode, players });
  if (!Array.isArray(result?.players) || typeof result.signoff !== "string") {
    throw new Error("Invalid final roast response");
  }
  return result;
}
