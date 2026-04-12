import { useEffect, useMemo, useState } from "react";
import styles from "../styles/GameScreen.module.css";

function toMillis(value) {
  if (!value) return null;
  if (typeof value === "number") return value;
  if (typeof value?.toMillis === "function") return value.toMillis();
  return null;
}

export default function GameScreen({ room, myAnswer, isSpectator, isHost, players, onAnswer, onSkip }) {
  const [timeLeft, setTimeLeft] = useState(0);

  const activePlayers = useMemo(() => players.filter((p) => !p.isSpectator), [players]);

  useEffect(() => {
    if (!room.settings?.timerEnabled) {
      setTimeLeft(0);
      return () => {};
    }

    const endsAt = toMillis(room.roundEndsAt);
    if (!endsAt) {
      setTimeLeft(room.settings.timerSeconds || 0);
      return () => {};
    }

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [room]);

  const roundKey = String(room.currentRound);
  const answeredCount = activePlayers.filter((p) => ["A", "B"].includes(p.answers?.[roundKey] || "")).length;
  const allAnswered = activePlayers.length > 0 && answeredCount === activePlayers.length;

  return (
    <section>
      <div className={styles.topline}>
        <h2 className={styles.round}>Round {room.currentRound} of {room.settings.rounds}</h2>
        {room.settings.timerEnabled ? (
          <div className={styles.timer}>
            {allAnswered ? "All answered!" : `Time: ${timeLeft}s`}
          </div>
        ) : null}
      </div>

      <div className={styles.questionWrap}>
        <p className={styles.wyr}>Would you rather...</p>
        <p className={styles.question}>{room.currentQuestion?.optionA} <span>OR</span> {room.currentQuestion?.optionB}?</p>
      </div>

      {!isSpectator ? (
        <div className={styles.answerGrid}>
          <button
            className={`${styles.answerButton} ${myAnswer === "A" ? styles.selected : ""}`}
            disabled={Boolean(myAnswer)}
            onClick={() => onAnswer("A")}
          >
            {room.currentQuestion?.optionA}
          </button>
          <button
            className={`${styles.answerButton} ${myAnswer === "B" ? styles.selected : ""}`}
            disabled={Boolean(myAnswer)}
            onClick={() => onAnswer("B")}
          >
            {room.currentQuestion?.optionB}
          </button>
        </div>
      ) : (
        <p className={styles.waiting}>Spectating this round.</p>
      )}

      {myAnswer ? <p className={styles.waiting}>Waiting for others...</p> : null}

      <div className={styles.rowBetween}>
        <p className={styles.progress}>Answered: {answeredCount} / {activePlayers.length}</p>
        {isHost ? (
          <button className={styles.skipButton} onClick={onSkip}>
            Skip Question
          </button>
        ) : null}
      </div>
    </section>
  );
}
