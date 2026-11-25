import { useEffect, useMemo, useState } from "react";
import { createRoom, getRoom, joinRoom, submitPiece, type PublicRoom } from "./api";
import { getPiece, PIECES, type PieceId } from "./game";

interface SavedSession {
  code: string;
  token: string;
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function readSavedSession(): SavedSession | null {
  try {
    const saved = window.localStorage.getItem("salpakan-session");
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "code" in parsed &&
      "token" in parsed &&
      typeof parsed.code === "string" &&
      typeof parsed.token === "string"
    ) {
      return { code: parsed.code, token: parsed.token };
    }
    window.localStorage.removeItem("salpakan-session");
    return null;
  } catch (error) {
    console.error("Could not restore the saved lobby.", error);
    return null;
  }
}

function App() {
  const [session, setSession] = useState<SavedSession | null>(readSavedSession);
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [lobbyCode, setLobbyCode] = useState("");
  const [selectedPiece, setSelectedPiece] = useState<PieceId | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    try {
      if (session) {
        window.localStorage.setItem("salpakan-session", JSON.stringify(session));
      } else {
        window.localStorage.removeItem("salpakan-session");
      }
    } catch (storageError) {
      console.error("Could not save the lobby session.", storageError);
      setNotice("Browser storage is unavailable; this lobby session may not survive a reload.");
    }
  }, [session]);

  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onInstallPrompt);
  }, []);

  useEffect(() => {
    if (!session) {
      setRoom(null);
      return;
    }

    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const response = await getRoom(session.code, session.token);
        if (active) {
          setRoom(response.room);
          setError("");
        }
      } catch (refreshError) {
        if (active) {
          setError(refreshError instanceof Error ? refreshError.message : "Could not refresh the lobby.");
        }
      } finally {
        loading = false;
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 1800);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [session?.code, session?.token]);

  const me = room?.players[room.playerIndex] ?? null;
  const opponent = room?.players[room.playerIndex === 0 ? 1 : 0] ?? null;
  const availablePieces = useMemo(() => {
    if (!me) return [];
    return PIECES.filter((piece) => piece.count > (me.discarded[piece.id] ?? 0));
  }, [me]);

  async function beginRoom(action: "create" | "join") {
    const name = playerName.trim();
    if (!name) {
      setError("Enter your name to continue.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response =
        action === "create"
          ? await createRoom(name)
          : await joinRoom(lobbyCode.trim().toUpperCase(), name);
      if (!response.token) {
        throw new Error("The lobby service did not return a session token.");
      }
      setRoom(response.room);
      setSession({ code: response.room.code, token: response.token });
      setSelectedPiece("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not connect to the lobby.");
    } finally {
      setBusy(false);
    }
  }

  async function lockPiece() {
    if (!session || !selectedPiece) return;
    setBusy(true);
    setError("");
    try {
      const response = await submitPiece(session.code, session.token, selectedPiece);
      setRoom(response.room);
      setSelectedPiece("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not submit your piece.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setNotice("Lobby code copied.");
    } catch (copyError) {
      console.error("Could not copy the lobby code.", copyError);
      setError("Could not copy automatically. Select the code and copy it manually.");
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setNotice("Salpakan was added to your home screen.");
    setInstallPrompt(null);
  }

  function leaveRoom() {
    setSession(null);
    setRoom(null);
    setSelectedPiece("");
    setError("");
    setNotice("");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Salpakan home">
          <span className="brand-mark">S</span>
          <span>salpakan<span className="brand-dot">.</span></span>
        </a>
        {installPrompt && (
          <button className="install-button" onClick={() => void installApp()}>
            Install app
          </button>
        )}
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="live-dot" /> ONLINE ARBITER</div>
        <h1>Outthink.<br /><span>Outmaneuver.</span></h1>
        <p className="hero-copy">
          A private battlefield for two. Lock in your piece in secret; the arbiter reveals the result only when both are ready.
        </p>
      </section>

      {error && <div className="message message-error" role="alert">{error}</div>}
      {notice && <div className="message message-notice" role="status">{notice}</div>}

      {!session || !room ? (
        <section className="lobby-card">
          <div className="section-heading">
            <span className="section-kicker">YOUR NEXT MATCH</span>
            <h2>Enter the field</h2>
            <p>Create a lobby or join your opponent with their code.</p>
          </div>
          <label className="field-label" htmlFor="player-name">YOUR CALLSIGN</label>
          <input
            id="player-name"
            className="text-input"
            maxLength={24}
            autoComplete="nickname"
            placeholder="e.g. Commander"
            value={playerName}
            onChange={(event) => setPlayerName(event.target.value)}
          />
          <button className="primary-button full-width" disabled={busy} onClick={() => void beginRoom("create")}>
            {busy ? "Connecting…" : "Create a lobby"}
            <span aria-hidden="true">↗</span>
          </button>
          <div className="divider"><span>OR JOIN A LOBBY</span></div>
          <label className="field-label" htmlFor="lobby-code">SIX-CHARACTER CODE</label>
          <div className="join-row">
            <input
              id="lobby-code"
              className="text-input code-input"
              maxLength={6}
              autoCapitalize="characters"
              placeholder="ABC234"
              value={lobbyCode}
              onChange={(event) => setLobbyCode(event.target.value.toUpperCase())}
            />
            <button
              className="secondary-button"
              disabled={busy || lobbyCode.trim().length !== 6}
              onClick={() => void beginRoom("join")}
            >
              Join
            </button>
          </div>
          <p className="privacy-note"><span>◈</span> Your selection stays hidden until both players lock in.</p>
        </section>
      ) : (
        <section className="game-card">
          <div className="room-header">
            <div>
              <span className="section-kicker">{room.status === "finished" ? "MATCH COMPLETE" : `ROUND ${room.round}`}</span>
              <h2>{room.status === "waiting" ? "Your lobby is ready" : room.status === "finished" ? "Battle concluded" : "The arbiter is ready"}</h2>
            </div>
            <button className="text-button" onClick={leaveRoom}>Leave</button>
          </div>

          <div className="code-panel">
            <div>
              <span className="field-label">SHARE THIS LOBBY CODE</span>
              <strong className="room-code">{room.code}</strong>
            </div>
            <button className="copy-button" onClick={() => void copyCode()}>Copy code</button>
          </div>

          <div className="players-row">
            <PlayerCard player={me} label="YOU" active={Boolean(me)} />
            <span className="versus">VS</span>
            <PlayerCard player={opponent} label="OPPONENT" active={Boolean(opponent)} />
          </div>

          {room.status === "waiting" && (
            <div className="waiting-panel">
              <span className="spinner" />
              <div><strong>Waiting for your opponent</strong><p>Share the code above to fill the second seat.</p></div>
            </div>
          )}

          {room.status === "playing" && me && (
            <section className="play-panel">
              <div className="section-heading compact">
                <span className="section-kicker">CHOOSE YOUR PIECE</span>
                <h3>{me.submitted ? "Your choice is locked" : "Make your move"}</h3>
                <p>{me.submitted ? "Your rank is hidden. Waiting for the other player." : "Choose one available piece. Your opponent cannot see your choice."}</p>
              </div>
              {!me.submitted && (
                <div className="submit-row">
                  <select
                    className="text-input piece-select"
                    value={selectedPiece}
                    onChange={(event) => setSelectedPiece(event.target.value as PieceId | "")}
                    aria-label="Choose a piece"
                  >
                    <option value="">Select a piece…</option>
                    {availablePieces.map((piece) => {
                      const remaining = piece.count - (me.discarded[piece.id] ?? 0);
                      return <option key={piece.id} value={piece.id}>{piece.name} · {remaining} left</option>;
                    })}
                  </select>
                  <button className="primary-button lock-button" disabled={busy || !selectedPiece} onClick={() => void lockPiece()}>
                    {busy ? "Locking…" : "Lock in"}
                  </button>
                </div>
              )}
              {me.submitted && <div className="locked-banner"><span className="lock-icon">◆</span> Piece locked privately</div>}
              <div className="opponent-status">
                <span className={opponent?.submitted ? "status-dot status-ready" : "status-dot"} />
                {opponent?.submitted ? "Opponent has locked in" : "Waiting for opponent to choose"}
              </div>
            </section>
          )}

          {room.history.length > 0 && (
            <section className="battle-log">
              <div className="log-heading">
                <div><span className="section-kicker">ARBITER LOG</span><h3>Played pieces</h3></div>
                <span className="round-count">{room.history.length} {room.history.length === 1 ? "battle" : "battles"}</span>
              </div>
              <div className="battle-list">
                {[...room.history].reverse().map((battle) => (
                  <BattleRow key={battle.round} battle={battle} room={room} />
                ))}
              </div>
            </section>
          )}

          <Inventory room={room} />
        </section>
      )}

      <footer className="footer">
        <span>GAME OF THE GENERALS</span>
        <span>21 pieces · 2 players · 1 arbiter</span>
      </footer>
    </main>
  );
}

function PlayerCard({
  player,
  label,
  active,
}: {
  player: PublicRoom["players"][number];
  label: string;
  active: boolean;
}) {
  return (
    <div className={`player-card${active ? " player-active" : ""}`}>
      <span className="player-label">{label}</span>
      <strong>{player?.name ?? "Open seat"}</strong>
      <span className={`player-state${active ? " connected" : ""}`}>{active ? "CONNECTED" : "WAITING"}</span>
    </div>
  );
}

function BattleRow({ battle, room }: { battle: PublicRoom["history"][number]; room: PublicRoom }) {
  const names = [0, 1].map((index) => room.players[index]?.name ?? `Player ${index + 1}`);
  const winnerText = battle.winner === null ? "Both pieces discarded" : `${names[battle.winner]} wins`;
  return (
    <article className="battle-row">
      <span className="battle-number">#{battle.round}</span>
      <div className="battle-details">
        <div><strong>{names[0]}</strong><span> {getPiece(battle.pieces[0])?.name}</span></div>
        <div><strong>{names[1]}</strong><span> {getPiece(battle.pieces[1])?.name}</span></div>
        <p className="battle-outcome">{winnerText}</p>
      </div>
    </article>
  );
}

function Inventory({ room }: { room: PublicRoom }) {
  return (
    <details className="inventory">
      <summary>Piece losses <span>See pieces discarded by each player</span></summary>
      <div className="inventory-table">
        <div className="inventory-row inventory-head"><span>PIECE</span><span>{room.players[0]?.name ?? "Player 1"} lost</span><span>{room.players[1]?.name ?? "Player 2"} lost</span></div>
        {PIECES.map((piece) => (
          <div className="inventory-row" key={piece.id}>
            <span>{piece.name}{piece.count > 1 ? ` ×${piece.count}` : ""}</span>
            <span>{room.players[0]?.discarded[piece.id] ?? 0}</span>
            <span>{room.players[1]?.discarded[piece.id] ?? 0}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

export default App;
