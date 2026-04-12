import styles from "../styles/EndScreen.module.css";

export default function EndScreen({ players, room, leaders, isHost, onPlayAgain }) {
  const leaderNames = leaders.map((p) => p.nickname);
  const winnerText =
    leaderNames.length > 1
      ? `It is a tie! ${leaderNames.join(", ")} share the top spot.`
      : `${leaderNames[0] || "Nobody"} takes the win!`;

  return (
    <section>
      <h2 className={styles.title}>Final Results</h2>
      <p className={styles.winner}>{winnerText}</p>

      <div className={styles.block}>
        <h3>Leaderboard</h3>
        <ol className={styles.list}>
          {players.map((player) => (
            <li key={player.id}>
              {player.nickname} - {player.totalScore || 0}
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.block}>
        <h3>Personalized Roasts</h3>
        {room.finalRoasts?.length ? (
          room.finalRoasts.map((entry) => (
            <article key={entry.nickname} className={styles.roastCard}>
              <h4>{entry.nickname}</h4>
              <p>{entry.roast}</p>
            </article>
          ))
        ) : (
          <p className={styles.pending}>Generating final roasts...</p>
        )}
      </div>

      <p className={styles.signoff}>{room.finalSignoff}</p>
      <p className={styles.tagline}>Nobody really loses. The real prize was learning too much about each other.</p>

      {isHost ? (
        <button className={styles.playAgain} onClick={onPlayAgain}>
          Play Again
        </button>
      ) : (
        <p className={styles.pending}>Waiting for host to restart the room...</p>
      )}
    </section>
  );
}
