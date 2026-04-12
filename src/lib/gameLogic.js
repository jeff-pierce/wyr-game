export function calculateRoundScores(answers, playerIds) {
  const counts = { A: 0, B: 0 };
  playerIds.forEach((id) => {
    if (answers[id] === "A") counts.A++;
    if (answers[id] === "B") counts.B++;
  });

  const majority = counts.A > counts.B ? "A" : counts.B > counts.A ? "B" : "tie";
  const scores = {};
  playerIds.forEach((id) => {
    if (!answers[id]) {
      scores[id] = 0;
    } else if (majority === "tie") {
      scores[id] = 1;
    } else {
      scores[id] = answers[id] === majority ? 1 : 0;
    }
  });

  return { scores, majority, counts };
}
