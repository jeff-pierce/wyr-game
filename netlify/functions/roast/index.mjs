import Anthropic from "@anthropic-ai/sdk";
import { getStore } from "@netlify/blobs";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createHandler } from "./handler.mjs";
import { askClaude } from "./claude.mjs";
import { createSlotClaimer } from "./limits.mjs";

// Google's public keys for checking Firebase sign-ins.
const firebaseKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

async function verifyPlayer(token) {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("VITE_FIREBASE_PROJECT_ID is not set");
  const { payload } = await jwtVerify(token, firebaseKeys, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ["RS256"],
  });
  if (!payload.sub) throw new Error("Token has no player id");
  return payload.sub;
}

export default createHandler({
  verifyPlayer,
  claimSlot: (playerId) =>
    createSlotClaimer(getStore({ name: "roast-usage", consistency: "strong" }))(playerId),
  // One attempt, short timeout: a retry could be billed twice.
  ask: (request) => askClaude(new Anthropic({ maxRetries: 0, timeout: 30_000 }), request),
});

export const config = {
  path: "/api/roast",
  method: "POST",
  rateLimit: { aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
