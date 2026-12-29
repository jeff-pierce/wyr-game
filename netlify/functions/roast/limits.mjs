// Hard daily caps. A 10-round game uses 11 roasts.
export const DAILY_LIMIT = 150; // whole site, about 13 full games
export const PLAYER_DAILY_LIMIT = 44; // one host, 4 full games

// Each roast claims a numbered slot that can only be created once (an atomic
// Netlify Blobs write), and Claude is called only after a claim. Slots stop at
// the limit, so simultaneous requests cannot push usage past it.
async function claim(store, prefix, limit) {
  const { blobs } = await store.list({ prefix });
  for (let slot = blobs.length; slot < limit; slot += 1) {
    const { modified } = await store.set(`${prefix}${slot}`, "1", { onlyIfNew: true });
    if (modified) return true;
  }
  return false;
}

export function createSlotClaimer(
  store,
  { now = () => new Date(), dailyLimit = DAILY_LIMIT, playerLimit = PLAYER_DAILY_LIMIT } = {}
) {
  return async function claimSlot(playerId) {
    const day = now().toISOString().slice(0, 10); // resets at midnight UTC
    if (!(await claim(store, `${day}/player/${playerId}/`, playerLimit))) return false;
    return claim(store, `${day}/all/`, dailyLimit);
  };
}
