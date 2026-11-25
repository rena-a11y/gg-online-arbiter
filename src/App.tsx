import { useEffect, useMemo, useRef, useState } from "react";
import { createRoom, getRoom, joinRoom, submitPiece, type PublicRoom } from "./api";
import { getPiece, PIECES, type BattleResult, type PieceId } from "./game";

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
  const [battleAlert, setBattleAlert] = useState<BattleResult | null>(null);
  const battleDialogRef = useRef<HTMLDialogElement>(null);
  const lastAnnouncedBattleRound = useRef<number | null>(null);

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

  useEffect(() => {
    if (!room) return;

    const latestBattle = room.history.at(-1);
    if (lastAnnouncedBattleRound.current === null) {
      lastAnnouncedBattleRound.current = latestBattle?.round ?? 0;
      return;
    }
    if (latestBattle && latestBattle.round > lastAnnouncedBattleRound.current) {
      lastAnnouncedBattleRound.current = latestBattle.round;
      setBattleAlert(latestBattle);
    }
  }, [room?.history]);

  useEffect(() => {
    const dialog = battleDialogRef.current;
    if (!dialog) return;
    if (battleAlert && !dialog.open) dialog.showModal();
    if (!battleAlert && dialog.open) dialog.close();
  }, [battleAlert]);

  const me = room?.players[room.playerIndex] ?? null;
  const opponent = room?.players[room.playerIndex === 0 ? 1 : 0] ?? null;
  const isMyTurn = room ? room.turn === room.playerIndex : false;
  const currentTurnPlayer = room ? room.players[room.turn] : null;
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
      lastAnnouncedBattleRound.current = null;
      setBattleAlert(null);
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
    setBattleAlert(null);
    lastAnnouncedBattleRound.current = null;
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
            <PlayerCard
              player={me}
              label="YOU"
              active={Boolean(me)}
              isTurn={room.status === "playing" && room.turn === room.playerIndex}
            />
            <span className="versus">VS</span>
            <PlayerCard
              player={opponent}
              label="OPPONENT"
              active={Boolean(opponent)}
              isTurn={room.status === "playing" && room.turn !== room.playerIndex}
            />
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
                <h3>{me.submitted ? "Your choice is locked" : isMyTurn ? "Make your move" : "Waiting for your turn"}</h3>
                <p>
                  {me.submitted
                    ? "Your choice is hidden while your opponent takes their turn."
                    : isMyTurn
                      ? "Choose one available piece. After you lock in, your opponent gets the next turn."
                      : `${currentTurnPlayer?.name ?? "Your opponent"} has the turn. You’ll go next.`}
                </p>
              </div>
              <div className={`turn-banner${isMyTurn ? " turn-banner-active" : ""}`} aria-live="polite">
                <span className={`status-dot${isMyTurn ? " status-ready" : ""}`} />
                <span>
                  <strong>{isMyTurn ? "Your turn" : `${currentTurnPlayer?.name ?? "Opponent"}'s turn`}</strong>
                  {isMyTurn ? " — choose a piece to continue." : " — waiting for their move."}
                </span>
              </div>
              {!me.submitted && isMyTurn && (
                <>
                  <div className="piece-grid" role="group" aria-label="Available pieces">
                    {availablePieces.map((piece) => (
                      <PieceChoice
                        key={piece.id}
                        pieceId={piece.id}
                        name={piece.name}
                        remaining={piece.count - (me.discarded[piece.id] ?? 0)}
                        selected={selectedPiece === piece.id}
                        disabled={busy}
                        onSelect={() => setSelectedPiece(piece.id)}
                      />
                    ))}
                  </div>
                  <div className="submit-row">
                    <span className="selection-summary">
                      {selectedPiece ? `Selected: ${getPiece(selectedPiece)?.name}` : "Tap a piece to select it"}
                    </span>
                    <button className="primary-button lock-button" disabled={busy || !selectedPiece} onClick={() => void lockPiece()}>
                      {busy ? "Locking…" : "Lock in"}
                    </button>
                  </div>
                </>
              )}
              {me.submitted && <div className="locked-banner"><span className="lock-icon">◆</span> Piece locked privately</div>}
              <div className="opponent-status">
                <span className={opponent?.submitted ? "status-dot status-ready" : "status-dot"} />
                {opponent?.submitted
                  ? `${opponent.name} has locked in`
                  : isMyTurn
                    ? "Your turn is active"
                    : `${currentTurnPlayer?.name ?? "Opponent"} is taking their turn`}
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

      <dialog
        ref={battleDialogRef}
        className="battle-dialog"
        aria-labelledby="battle-dialog-title"
        onClose={() => setBattleAlert(null)}
      >
        {battleAlert && room && (
          <BattleAnnouncement battle={battleAlert} room={room} onContinue={() => setBattleAlert(null)} />
        )}
      </dialog>
    </main>
  );
}

function PieceChoice({
  pieceId,
  name,
  remaining,
  selected,
  disabled,
  onSelect,
}: {
  pieceId: PieceId;
  name: string;
  remaining: number;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`piece-choice${selected ? " piece-choice-selected" : ""}`}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
    >
      <PieceInsignia pieceId={pieceId} />
      <span className="piece-choice-name">{name}</span>
      <span className="piece-choice-count">{remaining} available</span>
    </button>
  );
}

function PieceInsignia({ pieceId }: { pieceId: PieceId }) {
  const starRanks: Partial<Record<PieceId, number>> = {
    general_of_the_army: 5,
    general: 4,
    lieutenant_general: 3,
    major_general: 2,
    brigadier_general: 1,
  };
  const sunRanks: Partial<Record<PieceId, number>> = { colonel: 3, lieutenant_colonel: 2, major: 1 };
  const triangleRanks: Partial<Record<PieceId, number>> = {
    captain: 3,
    first_lieutenant: 2,
    second_lieutenant: 1,
  };
  const stars = starRanks[pieceId] ?? 0;
  const suns = sunRanks[pieceId] ?? 0;
  const triangles = triangleRanks[pieceId] ?? 0;

  return (
    <svg className="piece-insignia" viewBox="0 0 72 52" aria-hidden="true">
      <rect x="1" y="1" width="70" height="50" rx="8" className="insignia-base" />
      {stars > 0 && Array.from({ length: stars }, (_, index) => {
        const spacing = 52 / stars;
        const centerX = 10 + spacing / 2 + index * spacing;
        const radius = Math.min(7, spacing * 0.36);
        const points = Array.from({ length: 10 }, (_, pointIndex) => {
          const angle = (pointIndex * Math.PI) / 5 - Math.PI / 2;
          const pointRadius = pointIndex % 2 === 0 ? radius : radius * 0.45;
          return `${centerX + Math.cos(angle) * pointRadius},${26 + Math.sin(angle) * pointRadius}`;
        }).join(" ");
        return <polygon key={index} points={points} className="insignia-mark" />;
      })}
      {suns > 0 && Array.from({ length: suns }, (_, index) => {
        const spacing = 50 / suns;
        const centerX = 11 + spacing / 2 + index * spacing;
        return (
          <g key={index} transform={`translate(${centerX} 26)`} className="insignia-mark">
            <path d="M0-10v3m7-1-2 3m7 5-3-1m1 8-3-2m-5 7v-4m-7 1 2-3m-7-5 3 1m-1-8 3 2" />
            <circle r="4" />
          </g>
        );
      })}
      {triangles > 0 && Array.from({ length: triangles }, (_, index) => {
        const spacing = 50 / triangles;
        const centerX = 11 + spacing / 2 + index * spacing;
        return (
          <path
            key={index}
            d={`M${centerX} 16 L${centerX + 8} 34 L${centerX - 8} 34 Z`}
            className="insignia-mark"
          />
        );
      })}
      {pieceId === "sergeant" && <path d="M18 18 36 31 54 18M22 25l14 10 14-10M27 32l9 7 9-7" className="insignia-stroke" />}
      {pieceId === "private" && <path d="M27 19h18v15H27z" className="insignia-mark" />}
      {pieceId === "spy" && (
        <g className="insignia-mark">
          <path d="M13 26s9-12 23-12 23 12 23 12-9 12-23 12-23-12-23-12Z" />
          <circle cx="36" cy="26" r="6" className="insignia-pupil" />
        </g>
      )}
      {pieceId === "flag" && (
        <g className="insignia-mark">
          <path d="M23 39V13" className="insignia-stroke" />
          <path d="M24 14h27l-7 8 7 8H24z" />
          <path d="m31 18 2 3 3-1-1 3 2 2-3 .2-2 3-1-3-3-1 2-2z" className="insignia-pupil" />
        </g>
      )}
    </svg>
  );
}

function BattleAnnouncement({
  battle,
  room,
  onContinue,
}: {
  battle: BattleResult;
  room: PublicRoom;
  onContinue: () => void;
}) {
  const names = [0, 1].map((index) => room.players[index]?.name ?? `Player ${index + 1}`);
  const winnerName = battle.winner === null ? null : names[battle.winner];

  return (
    <div className="battle-announcement">
      <span className="section-kicker">{room.status === "finished" ? "MATCH DECIDED" : `ROUND ${battle.round} RESULT`}</span>
      <h2 id="battle-dialog-title">{winnerName ? `${winnerName} wins!` : "It's a draw!"}</h2>
      <p>{battle.winner === null ? "Both pieces are discarded." : "The arbiter has recorded the result."}</p>
      <button className="primary-button full-width" onClick={onContinue}>
        {room.status === "finished" ? "Close result" : "Continue"}
      </button>
    </div>
  );
}

function PlayerCard({
  player,
  label,
  active,
  isTurn,
}: {
  player: PublicRoom["players"][number];
  label: string;
  active: boolean;
  isTurn: boolean;
}) {
  return (
    <div className={`player-card${active ? " player-active" : ""}${isTurn ? " player-turn" : ""}`}>
      <span className="player-label">{label}</span>
      <strong>{player?.name ?? "Open seat"}</strong>
      <span className={`player-state${active ? " connected" : ""}${isTurn ? " turn-active" : ""}`}>
        {isTurn ? (label === "YOU" ? "YOUR TURN" : "THEIR TURN") : active ? "CONNECTED" : "WAITING"}
      </span>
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
