import { useEffect, useState } from "react";
import styles from "../styles/LobbyScreen.module.css";

const THEMES = [
  "Casual & Fun",
  "Gross & Uncomfortable",
  "Spicy & Social",
  "Deep & Philosophical",
  "Silly & Absurd",
  "Pop Culture & Nerdy",
  "Powers & Abilities",
  "Shuffle Mode",
];

export default function LobbyScreen({
  variant,
  onHost,
  onJoin,
  roomCode,
  room,
  players = [],
  me,
  isHost,
  busy,
  joinError,
  nicknameOptions = [],
  takenNicknames,
  onPickNickname,
  onShuffleCategory,
  onSettingsChange,
  onStartGame,
}) {
  const [testEnvironmentCode, setTestEnvironmentCode] = useState("");
  const [showAdultModeControls, setShowAdultModeControls] = useState(false);

  useEffect(() => {
    if (room?.settings?.ageMode === "adult") {
      setShowAdultModeControls(true);
    }
  }, [room?.settings?.ageMode]);

  function handleTestEnvironmentInput(value) {
    const nextValue = value.slice(0, 10);
    if (nextValue === "18y+") {
      setShowAdultModeControls(true);
      setTestEnvironmentCode("");
      return;
    }
    setTestEnvironmentCode(nextValue);
  }

  function hideAdultModeControls() {
    setShowAdultModeControls(false);
    setTestEnvironmentCode("");
    if (room?.settings?.ageMode === "adult") {
      onSettingsChange({ ageMode: "family" });
    }
  }

  if (variant === "home") {
    return (
      <div className="card">
        <h1 className={styles.title}>Would You Rather?</h1>
        <p className={styles.subtitle}>A chaotic real-time party game for phones, friends, and questionable choices.</p>
        {joinError ? <p className={styles.error}>{joinError}</p> : null}
        <div className={styles.homeActions}>
          <button className={styles.primaryButton} onClick={onHost} disabled={busy}>
            Host a Game
          </button>
          <button className={styles.secondaryButton} onClick={onJoin} disabled={busy}>
            Join a Game
          </button>
        </div>
      </div>
    );
  }

  const settings = room?.settings || {};
  const activePlayerCount = players.filter((p) => !p.isSpectator).length;
  const categoryLocked = Boolean(me?.nickname);

  return (
    <div className="card">
      <h1 className={styles.title}>Room <span className={styles.code}>{roomCode}</span></h1>
      <p className={styles.subtitle}>Share this code and get everyone in before starting.</p>

      <section className={styles.panel}>
        <div className={styles.rowBetween}>
          <h2>Nickname Category: {room.nicknameCategory}</h2>
          {isHost ? (
            <button className={styles.secondaryButton} onClick={onShuffleCategory} disabled={categoryLocked || room.status !== "lobby"}>
              Shuffle Category
            </button>
          ) : null}
        </div>

        <div className={styles.nickGrid}>
          {nicknameOptions.map((name) => {
            const taken = takenNicknames.has(name);
            const mine = me?.nickname === name;
            return (
              <button
                key={name}
                className={`${styles.nickButton} ${taken ? styles.taken : ""} ${mine ? styles.mine : ""}`}
                disabled={taken || Boolean(me?.nickname)}
                onClick={() => onPickNickname(name)}
              >
                {name}
              </button>
            );
          })}
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Game Settings</h2>
        <label className={styles.fieldLabel}>
          Rounds: <strong>{settings.rounds}</strong>
          <input
            type="range"
            min="5"
            max="10"
            value={settings.rounds || 5}
            disabled={!isHost || room.status !== "lobby"}
            onChange={(e) => onSettingsChange({ rounds: Number(e.target.value) })}
          />
        </label>

        <label className={styles.fieldLabel}>
          Theme
          <select
            value={settings.theme || "Casual & Fun"}
            disabled={!isHost || room.status !== "lobby"}
            onChange={(e) => onSettingsChange({ theme: e.target.value })}
          >
            {THEMES.map((theme) => (
              <option key={theme} value={theme}>
                {theme}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.inlineToggle}>
          <input
            type="checkbox"
            checked={Boolean(settings.timerEnabled)}
            disabled={!isHost || room.status !== "lobby"}
            onChange={(e) => onSettingsChange({ timerEnabled: e.target.checked })}
          />
          Timer Enabled
        </label>

        {settings.timerEnabled ? (
          <label className={styles.fieldLabel}>
            Timer Seconds: <strong>{settings.timerSeconds}</strong>
            <input
              type="range"
              min="10"
              max="60"
              value={settings.timerSeconds || 30}
              disabled={!isHost || room.status !== "lobby"}
              onChange={(e) => onSettingsChange({ timerSeconds: Number(e.target.value) })}
            />
          </label>
        ) : null}

        <label className={styles.fieldLabel}>
          Test Environment
          <input
            type="password"
            value={testEnvironmentCode}
            placeholder={showAdultModeControls ? "Unlocked" : "Enter test code"}
            disabled={!isHost || room.status !== "lobby" || showAdultModeControls}
            onChange={(e) => handleTestEnvironmentInput(e.target.value)}
            className={styles.testCodeInput}
          />
        </label>

        {showAdultModeControls ? (
          <>
            <label className={styles.fieldLabel}>
              Age Mode
              <select
                value={settings.ageMode || "family"}
                disabled={!isHost || room.status !== "lobby"}
                onChange={(e) => onSettingsChange({ ageMode: e.target.value })}
              >
                <option value="family">Family Friendly</option>
                <option value="adult">Adult (18+)</option>
              </select>
            </label>
            <button
              type="button"
              className={styles.hideAdultLink}
              disabled={!isHost || room.status !== "lobby"}
              onClick={hideAdultModeControls}
            >
              Hide 18+ option
            </button>
          </>
        ) : (
          <p className={styles.helperText}>18+ mode is hidden by default.</p>
        )}
      </section>

      <section className={styles.panel}>
        <h2>Players ({players.length})</h2>
        <ul className={styles.playerList}>
          {players.map((player) => (
            <li key={player.id}>
              {player.nickname}
              {player.isHost ? " (Host)" : ""}
              {player.isSpectator ? " (Spectator)" : ""}
            </li>
          ))}
        </ul>
      </section>

      {joinError ? <p className={styles.error}>{joinError}</p> : null}

      {isHost ? (
        <button
          className={styles.primaryButton}
          disabled={activePlayerCount < 2 || !me?.nickname || room.status !== "lobby"}
          onClick={onStartGame}
        >
          Start Game
        </button>
      ) : (
        <p className={styles.waiting}>Waiting for host to start the game...</p>
      )}
    </div>
  );
}
