import { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import LobbyScreen from "./components/LobbyScreen";
import JoinScreen from "./components/JoinScreen";
import GameScreen from "./components/GameScreen";
import RevealScreen from "./components/RevealScreen";
import EndScreen from "./components/EndScreen";
import SpectatorScreen from "./components/SpectatorScreen";
import { categoryNames, nicknameCategories } from "./data/nicknames";
import { getQuestionsForTheme } from "./data/questions";
import { generateFinalRoasts, generateRoundRoast } from "./lib/claudeApi";
import { auth, db, ensureAnonymousAuth, serverTimestamp } from "./lib/firebase";
import { calculateRoundScores } from "./lib/gameLogic";

const DEFAULT_SETTINGS = {
  rounds: 5,
  theme: "Casual & Fun",
  timerEnabled: true,
  timerSeconds: 30,
  ageMode: "family",
};

function randomRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function randomCategory(excluding = "") {
  const pool = categoryNames.filter((name) => name !== excluding);
  return pool[Math.floor(Math.random() * pool.length)];
}

function toMillis(value) {
  if (!value) return null;
  if (typeof value === "number") return value;
  if (typeof value?.toMillis === "function") return value.toMillis();
  return null;
}

function buildRoundChoicesSummary(players, answersById) {
  const optionA = players.filter((p) => answersById[p.id] === "A").map((p) => p.nickname);
  const optionB = players.filter((p) => answersById[p.id] === "B").map((p) => p.nickname);

  const aText = optionA.length ? optionA.join(", ") : "Nobody";
  const bText = optionB.length ? optionB.join(", ") : "Nobody";

  let sideTag = "";
  if (optionA.length === optionB.length) {
    sideTag = "Both sides were equally divided.";
  } else {
    const minority = optionA.length < optionB.length ? optionA : optionB;
    if (minority.length === 1) sideTag = `${minority[0]} was The Odd One Out.`;
    if (minority.length > 1) sideTag = `${minority.join(", ")} were The Rebels.`;
  }

  return `${aText} chose Option A. ${bText} chose Option B. ${sideTag}`.trim();
}

function computeLeaders(players) {
  if (!players.length) return [];
  const best = Math.max(...players.map((p) => p.totalScore || 0));
  return players.filter((p) => (p.totalScore || 0) === best);
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [view, setView] = useState("home");
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [joinError, setJoinError] = useState("");
  const [busy, setBusy] = useState(false);

  const roundFinishingRef = useRef(false);

  useEffect(() => {
    ensureAnonymousAuth()
      .then((authedUser) => {
        setUser(authedUser);
        setAuthReady(true);
      })
      .catch((error) => {
        console.error("Auth bootstrap failed", error);
        const reason = error?.code || error?.message || "unknown error";
        setJoinError(`Failed to start anonymous session: ${reason}`);
        setAuthReady(true);
      });
  }, []);

  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      setPlayers([]);
      return () => {};
    }

    console.log("Subscribing to room", roomCode);
    const roomRef = doc(db, "rooms", roomCode);
    const playersRef = query(collection(db, "rooms", roomCode, "players"), orderBy("joinedAt", "asc"));

    const unsubRoom = onSnapshot(roomRef, (snapshot) => {
      if (!snapshot.exists()) {
        setRoom(null);
        return;
      }
      setRoom({ id: snapshot.id, ...snapshot.data() });
    });

    const unsubPlayers = onSnapshot(playersRef, (snapshot) => {
      const nextPlayers = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setPlayers(nextPlayers);
    });

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [roomCode]);

  const me = players.find((p) => p.id === user?.uid) || null;
  const isHost = Boolean(user?.uid && room?.hostId === user.uid);
  const isSpectator = Boolean(me?.isSpectator);
  const takenNicknames = useMemo(() => new Set(players.map((p) => p.nickname)), [players]);
  const activePlayers = useMemo(() => players.filter((p) => !p.isSpectator), [players]);
  const roomStatus = room?.status || "lobby";

  async function createRoom() {
    if (!user) return;
    setBusy(true);
    setJoinError("");

    try {
      let code = "";
      for (let i = 0; i < 20; i += 1) {
        const candidate = randomRoomCode();
        const check = await getDoc(doc(db, "rooms", candidate));
        if (!check.exists()) {
          code = candidate;
          break;
        }
      }

      if (!code) throw new Error("Could not allocate room code");

      const category = randomCategory();
      await setDoc(doc(db, "rooms", code), {
        hostId: user.uid,
        status: "lobby",
        nicknameCategory: category,
        settings: { ...DEFAULT_SETTINGS },
        currentRound: 0,
        currentQuestion: null,
        usedQuestionIds: [],
        roundRoast: "",
        revealSummary: null,
        finalRoasts: [],
        finalSignoff: "",
        createdAt: serverTimestamp(),
      });

      console.log("Room created", code);
      setRoomCode(code);
      setView("host");
    } catch (error) {
      console.error("Failed to create room", error);
      setJoinError("Could not create a room. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function joinRoomLookup(codeRaw) {
    const code = codeRaw.trim().toUpperCase();
    if (code.length !== 4) {
      setJoinError("Room code must be exactly 4 letters.");
      return;
    }

    setBusy(true);
    setJoinError("");
    try {
      const roomSnap = await getDoc(doc(db, "rooms", code));
      if (!roomSnap.exists()) {
        setJoinError("That room does not exist yet. Double-check the code.");
        return;
      }
      setRoomCode(code);
      setView("join");
    } catch (error) {
      console.error("Join lookup failed", error);
      setJoinError("Could not check that room right now.");
    } finally {
      setBusy(false);
    }
  }

  async function pickNickname(nickname, forceSpectator = false) {
    if (!user || !roomCode || !room) return;

    const roomStarted = room.status !== "lobby";
    const spectator = forceSpectator || roomStarted;

    if (!spectator && takenNicknames.has(nickname)) {
      setJoinError("That nickname was just taken. Pick another one.");
      return;
    }

    setBusy(true);
    setJoinError("");
    try {
      await setDoc(
        doc(db, "rooms", roomCode, "players", user.uid),
        {
          nickname,
          isHost,
          isSpectator: spectator,
          totalScore: 0,
          joinedAt: serverTimestamp(),
          answers: {},
          roundScores: {},
        },
        { merge: true }
      );

      console.log("Player joined with nickname", nickname, "spectator?", spectator);
    } catch (error) {
      console.error("Failed to join/pick nickname", error);
      setJoinError("Could not claim that nickname.");
    } finally {
      setBusy(false);
    }
  }

  async function shuffleCategory() {
    if (!isHost || !roomCode || me?.nickname) return;
    const nextCategory = randomCategory(room.nicknameCategory);
    try {
      await updateDoc(doc(db, "rooms", roomCode), { nicknameCategory: nextCategory });
      console.log("Category shuffled", nextCategory);
    } catch (error) {
      console.error("Failed to shuffle category", error);
    }
  }

  async function updateSettings(patch) {
    if (!isHost || !roomCode || room.status !== "lobby") return;
    try {
      await updateDoc(doc(db, "rooms", roomCode), {
        settings: { ...room.settings, ...patch },
      });
    } catch (error) {
      console.error("Failed to update settings", error);
    }
  }

  function pickQuestion(usedIds) {
    return getQuestionsForTheme(room.settings.theme, usedIds, room.settings.ageMode);
  }

  async function startGame() {
    if (!isHost || !roomCode || !room || activePlayers.length < 2) return;

    const firstQuestion = pickQuestion(room.usedQuestionIds || []);
    if (!firstQuestion) {
      setJoinError("No questions available for that theme.");
      return;
    }

    const endsAt = room.settings.timerEnabled
      ? Date.now() + room.settings.timerSeconds * 1000
      : null;

    try {
      await updateDoc(doc(db, "rooms", roomCode), {
        status: "playing",
        currentRound: 1,
        currentQuestion: firstQuestion,
        usedQuestionIds: [...(room.usedQuestionIds || []), firstQuestion.id],
        roundRoast: "",
        revealSummary: null,
        finalRoasts: [],
        finalSignoff: "",
        roundEndsAt: endsAt,
      });
      console.log("Game started");
    } catch (error) {
      console.error("Failed to start game", error);
    }
  }

  async function submitAnswer(choice) {
    if (!user || !roomCode || !room || isSpectator || room.status !== "playing") return;
    const roundKey = String(room.currentRound);
    try {
      await updateDoc(doc(db, "rooms", roomCode, "players", user.uid), {
        [`answers.${roundKey}`]: choice,
      });
      console.log("Answer submitted", choice);
    } catch (error) {
      console.error("Answer submit failed", error);
    }
  }

  async function skipQuestion() {
    if (!isHost || room?.status !== "playing") return;
    const used = room.usedQuestionIds || [];
    const next = pickQuestion(used);
    if (!next) {
      setJoinError("No more questions left in this theme to skip to.");
      return;
    }

    const endsAt = room.settings.timerEnabled
      ? Date.now() + room.settings.timerSeconds * 1000
      : null;

    try {
      await updateDoc(doc(db, "rooms", roomCode), {
        currentQuestion: next,
        usedQuestionIds: [...used, next.id],
        roundEndsAt: endsAt,
      });
      console.log("Question skipped", next.id);
    } catch (error) {
      console.error("Skip question failed", error);
    }
  }

  async function endRound() {
    if (!isHost || !room || room.status !== "playing" || roundFinishingRef.current) return;
    roundFinishingRef.current = true;

    const roundKey = String(room.currentRound);
    const playerIds = activePlayers.map((p) => p.id);
    const answersById = {};
    playerIds.forEach((id) => {
      const player = activePlayers.find((p) => p.id === id);
      answersById[id] = player?.answers?.[roundKey] || null;
    });

    const { scores, majority, counts } = calculateRoundScores(answersById, playerIds);

    try {
      const batch = writeBatch(db);

      activePlayers.forEach((player) => {
        const currentScore = player.totalScore || 0;
        const gain = scores[player.id] || 0;
        batch.update(doc(db, "rooms", roomCode, "players", player.id), {
          [`roundScores.${roundKey}`]: gain,
          totalScore: currentScore + gain,
        });
      });

      batch.update(doc(db, "rooms", roomCode), {
        status: "reveal",
        revealSummary: { majority, counts },
        roundRoast: "",
      });

      await batch.commit();
      console.log("Round ended and scored", room.currentRound);

      const choicesSummary = buildRoundChoicesSummary(activePlayers, answersById);
      let roast = "";
      try {
        roast = await generateRoundRoast({
          optionA: room.currentQuestion.optionA,
          optionB: room.currentQuestion.optionB,
          ageMode: room.settings.ageMode,
          playerChoices: choicesSummary,
        });
      } catch (error) {
        console.error("Round roast generation failed", error);
      }

      await updateDoc(doc(db, "rooms", roomCode), {
        roundRoast: roast || "This round had a dramatic split and very bold choices.",
      });
    } catch (error) {
      console.error("Failed to end round", error);
    } finally {
      roundFinishingRef.current = false;
    }
  }

  useEffect(() => {
    if (!isHost || !room || room.status !== "playing") return;
    if (!activePlayers.length) return;

    const roundKey = String(room.currentRound);
    const allAnswered = activePlayers.every((p) => ["A", "B"].includes(p.answers?.[roundKey] || ""));
    if (allAnswered) {
      endRound();
      return;
    }

    if (!room.settings?.timerEnabled) return;
    const endsAtMs = toMillis(room.roundEndsAt);
    if (!endsAtMs) return;

    if (Date.now() >= endsAtMs) {
      endRound();
      return;
    }

    const timeout = window.setTimeout(() => {
      endRound();
    }, Math.max(0, endsAtMs - Date.now()));

    return () => window.clearTimeout(timeout);
  }, [room, activePlayers, isHost]);

  async function nextRoundOrEnd() {
    if (!isHost || !room) return;

    if (room.currentRound >= room.settings.rounds) {
      await endGame();
      return;
    }

    const used = room.usedQuestionIds || [];
    const next = pickQuestion(used);
    if (!next) {
      setJoinError("No remaining questions for this theme.");
      return;
    }

    const endsAt = room.settings.timerEnabled
      ? Date.now() + room.settings.timerSeconds * 1000
      : null;

    try {
      await updateDoc(doc(db, "rooms", roomCode), {
        status: "playing",
        currentRound: room.currentRound + 1,
        currentQuestion: next,
        usedQuestionIds: [...used, next.id],
        roundRoast: "",
        revealSummary: null,
        roundEndsAt: endsAt,
      });
      console.log("Moved to next round");
    } catch (error) {
      console.error("Failed to move next round", error);
    }
  }

  async function endGame() {
    if (!isHost || !roomCode) return;

    try {
      await updateDoc(doc(db, "rooms", roomCode), {
        status: "ended",
        finalRoasts: [],
        finalSignoff: "Generating final roasts...",
      });

      const rounds = Array.from({ length: room.settings.rounds }, (_, i) => i + 1);
      const summary = activePlayers
        .map((player) => {
          const picks = rounds
            .map((roundNo) => `R${roundNo}:${player.answers?.[String(roundNo)] || "-"}`)
            .join(", ");
          return `${player.nickname} => ${picks}`;
        })
        .join(" | ");

      let finalResult;
      try {
        finalResult = await generateFinalRoasts({
          ageMode: room.settings.ageMode,
          playerSummary: summary,
        });
      } catch (error) {
        console.error("Final roast generation failed", error);
        finalResult = {
          players: activePlayers.map((p) => ({
            nickname: p.nickname,
            roast: "Played boldly and kept everyone guessing till the end.",
          })),
          signoff: "Great game, legends. Keep those impossible choices coming.",
        };
      }

      await updateDoc(doc(db, "rooms", roomCode), {
        finalRoasts: finalResult.players,
        finalSignoff: finalResult.signoff,
      });
      console.log("Game ended with final roasts");
    } catch (error) {
      console.error("Failed to end game", error);
    }
  }

  async function playAgain() {
    if (!isHost || !roomCode || !room) return;

    try {
      const batch = writeBatch(db);
      players.forEach((player) => {
        batch.update(doc(db, "rooms", roomCode, "players", player.id), {
          totalScore: 0,
          answers: {},
          roundScores: {},
        });
      });

      batch.update(doc(db, "rooms", roomCode), {
        status: "lobby",
        currentRound: 0,
        currentQuestion: null,
        usedQuestionIds: [],
        roundRoast: "",
        revealSummary: null,
        finalRoasts: [],
        finalSignoff: "",
      });

      await batch.commit();
      console.log("Play again reset complete");
    } catch (error) {
      console.error("Failed to reset room", error);
    }
  }

  if (!authReady) {
    return (
      <div className="appShell">
        <div className="card">Initializing anonymous player session...</div>
      </div>
    );
  }

  if (view === "home") {
    return (
      <div className="appShell">
        <LobbyScreen
          variant="home"
          onHost={createRoom}
          onJoin={() => {
            setView("join");
            setJoinError("");
          }}
          busy={busy}
          joinError={joinError}
        />
      </div>
    );
  }

  if (view === "join" && !me) {
    return (
      <div className="appShell">
        <JoinScreen
          roomCode={roomCode}
          room={room}
          players={players}
          busy={busy}
          error={joinError}
          onLookup={joinRoomLookup}
          onPickNickname={pickNickname}
          onJoinSpectator={() => {
            const fallbackNickname = `Spectator-${auth.currentUser.uid.slice(0, 4).toUpperCase()}`;
            pickNickname(fallbackNickname, true);
          }}
          categoryOptions={room ? nicknameCategories[room.nicknameCategory] || [] : []}
          takenNicknames={takenNicknames}
          onBack={() => {
            setView("home");
            setRoomCode("");
            setRoom(null);
            setPlayers([]);
            setJoinError("");
          }}
        />
      </div>
    );
  }

  if (view === "host" && room && !me) {
    return (
      <div className="appShell">
        <LobbyScreen
          variant="host-setup"
          roomCode={roomCode}
          room={room}
          players={players}
          me={me}
          isHost={isHost}
          busy={busy}
          joinError={joinError}
          nicknameOptions={nicknameCategories[room.nicknameCategory] || []}
          takenNicknames={takenNicknames}
          onPickNickname={(nickname) => pickNickname(nickname, false)}
          onShuffleCategory={shuffleCategory}
          onSettingsChange={updateSettings}
          onStartGame={startGame}
        />
      </div>
    );
  }

  if (view === "host" && roomCode && !room) {
    return (
      <div className="appShell">
        <div className="card">
          Creating room {roomCode} and syncing the lobby...
          {joinError ? <p style={{ color: "#ff8ea8" }}>{joinError}</p> : null}
        </div>
      </div>
    );
  }

  if (!room || !me) {
    return (
      <div className="appShell">
        <div className="card">Room unavailable. Try rejoining with the room code.</div>
      </div>
    );
  }

  const leaderboard = [...players].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));

  const roundKey = String(room.currentRound);
  const answerCards = activePlayers.map((player) => ({
    id: player.id,
    nickname: player.nickname,
    choice: player.answers?.[roundKey] || null,
  }));

  const myAnswer = me.answers?.[roundKey] || null;

  if (roomStatus === "lobby") {
    return (
      <div className="appShell">
        <LobbyScreen
          variant="lobby"
          roomCode={roomCode}
          room={room}
          players={players}
          me={me}
          isHost={isHost}
          busy={busy}
          joinError={joinError}
          nicknameOptions={nicknameCategories[room.nicknameCategory] || []}
          takenNicknames={takenNicknames}
          onPickNickname={(nickname) => pickNickname(nickname, false)}
          onShuffleCategory={shuffleCategory}
          onSettingsChange={updateSettings}
          onStartGame={startGame}
        />
      </div>
    );
  }

  if (roomStatus === "playing") {
    return (
      <div className="appShell">
        <div className="card">
          {isSpectator ? <SpectatorScreen /> : null}
          <GameScreen
            room={room}
            myAnswer={myAnswer}
            isSpectator={isSpectator}
            isHost={isHost}
            players={players}
            onAnswer={submitAnswer}
            onSkip={skipQuestion}
          />
        </div>
      </div>
    );
  }

  if (roomStatus === "reveal") {
    return (
      <div className="appShell">
        <div className="card">
          {isSpectator ? <SpectatorScreen /> : null}
          <RevealScreen
            room={room}
            answerCards={answerCards}
            leaderboard={leaderboard}
            isHost={isHost}
            onNext={nextRoundOrEnd}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="appShell">
      <div className="card">
        {isSpectator ? <SpectatorScreen /> : null}
        <EndScreen
          players={leaderboard}
          room={room}
          leaders={computeLeaders(leaderboard)}
          isHost={isHost}
          onPlayAgain={playAgain}
        />
      </div>
    </div>
  );
}
