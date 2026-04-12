import { useEffect, useMemo, useState } from "react";
import styles from "../styles/RevealScreen.module.css";

function sideLabel(count, otherCount) {
  if (count === otherCount) return "Equally Divided";
  if (count < otherCount) return count === 1 ? "The Odd One Out" : "The Rebels";
  return "Majority";
}

export default function RevealScreen({ room, answerCards, leaderboard, isHost, onNext }) {
  const [revealedCount, setRevealedCount] = useState(0);
  const [showRoast, setShowRoast] = useState(false);

  useEffect(() => {
    setRevealedCount(0);
    setShowRoast(false);

    const interval = window.setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= answerCards.length) {
          window.clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [room.currentRound, answerCards.length]);

  useEffect(() => {
    if (revealedCount < answerCards.length) return () => {};
    const timeout = window.setTimeout(() => setShowRoast(true), 3000);
    return () => window.clearTimeout(timeout);
  }, [revealedCount, answerCards.length]);

  const counts = room.revealSummary?.counts || { A: 0, B: 0 };
  const allRevealed = revealedCount >= answerCards.length;

  const sortedLeaderboard = useMemo(
    () => [...leaderboard].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0)),
    [leaderboard]
  );

  return (
    <section>
      <h2 className={styles.title}>Round {room.currentRound} Reveal</h2>
      <div className={styles.cardsWrap}>
        {answerCards.map((card, index) => {
          const flipped = index < revealedCount;
          return (
            <div key={card.id} className={styles.flipCard}>
              <div className={`${styles.flipInner} ${flipped ? styles.flipped : ""}`}>
                <div className={styles.flipFront}>{card.nickname}</div>
                <div className={styles.flipBack}>
                  {card.choice ? `Chose ${card.choice}` : "No Answer"}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {allRevealed ? (
        <div className={styles.summary}>
          <h3>Split Result</h3>
          <p>
            Option A: {counts.A} players - {sideLabel(counts.A, counts.B)}
          </p>
          <p>
            Option B: {counts.B} players - {sideLabel(counts.B, counts.A)}
          </p>
        </div>
      ) : null}

      {allRevealed ? (
        <div className={styles.summary}>
          <h3>Leaderboard</h3>
          <ul className={styles.list}>
            {sortedLeaderboard.map((player) => (
              <li key={player.id}>
                {player.nickname}: {player.totalScore || 0}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showRoast && room.roundRoast ? <p className={styles.roast}>{room.roundRoast}</p> : null}

      {isHost ? (
        <button className={styles.nextButton} onClick={onNext} disabled={!allRevealed}>
          {room.currentRound >= room.settings.rounds ? "See Final Results" : "Next Round"}
        </button>
      ) : (
        <p className={styles.wait}>Host is preparing the next step...</p>
      )}
    </section>
  );
}
