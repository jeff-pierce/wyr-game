import { useState } from "react";
import styles from "../styles/JoinScreen.module.css";

export default function JoinScreen({
  roomCode,
  room,
  players,
  busy,
  error,
  onLookup,
  onPickNickname,
  onJoinSpectator,
  categoryOptions,
  takenNicknames,
  onBack,
}) {
  const [codeInput, setCodeInput] = useState(roomCode || "");
  const [selected, setSelected] = useState("");

  const lobbyReady = room && room.status === "lobby";

  return (
    <div className="card">
      <h1 className={styles.title}>Join a Game</h1>

      {!room ? (
        <>
          <label className={styles.label}>
            Enter 4-letter room code
            <input
              className={styles.input}
              value={codeInput}
              maxLength={4}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="ABCD"
            />
          </label>
          <div className={styles.row}>
            <button className={styles.primaryButton} onClick={() => onLookup(codeInput)} disabled={busy}>
              Find Room
            </button>
            <button className={styles.secondaryButton} onClick={onBack} disabled={busy}>
              Back
            </button>
          </div>
        </>
      ) : null}

      {room ? (
        <>
          <p className={styles.info}>Room {roomCode} found.</p>

          {lobbyReady ? (
            <>
              <p className={styles.info}>Choose a nickname from category: <strong>{room.nicknameCategory}</strong></p>
              <div className={styles.nickGrid}>
                {categoryOptions.map((name) => {
                  const taken = takenNicknames.has(name);
                  return (
                    <button
                      key={name}
                      className={`${styles.nickButton} ${selected === name ? styles.selected : ""}`}
                      disabled={taken}
                      onClick={() => setSelected(name)}
                    >
                      {name}
                      {taken ? " (Taken)" : ""}
                    </button>
                  );
                })}
              </div>
              <button
                className={styles.primaryButton}
                disabled={!selected || busy}
                onClick={() => onPickNickname(selected)}
              >
                Join as Player
              </button>
            </>
          ) : (
            <>
              <p className={styles.info}>This game already started. You can still join as a spectator.</p>
              <button className={styles.primaryButton} onClick={onJoinSpectator} disabled={busy}>
                Join as Spectator
              </button>
            </>
          )}
        </>
      ) : null}

      {error ? <p className={styles.error}>{error}</p> : null}
    </div>
  );
}
