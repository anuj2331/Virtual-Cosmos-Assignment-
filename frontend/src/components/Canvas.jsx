import { useEffect, useRef, useState, useCallback } from "react";
import * as PIXI from "pixi.js";
import { socket } from "../socket";
import { createUser, updateUser } from "../api";

// ── Scanline overlay ──────────────────────────────────────────────────────────
function ScanlineOverlay() {
  return (
    <div style={scanlineStyle} aria-hidden="true" />
  );
}

// ── Minimap ───────────────────────────────────────────────────────────────────
function Minimap({ players, myId, worldW, worldH }) {
  const SIZE = 120;
  const scale = SIZE / Math.max(worldW, worldH);
  return (
    <div style={minimapStyles.wrapper}>
      <div style={minimapStyles.label}>RADAR</div>
      <div style={{ ...minimapStyles.map, width: SIZE, height: SIZE }}>
        {/* Grid lines */}
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={`h${f}`} style={{ ...minimapStyles.gridLine, top: `${f * 100}%`, left: 0, right: 0, height: 1 }} />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={`v${f}`} style={{ ...minimapStyles.gridLine, left: `${f * 100}%`, top: 0, bottom: 0, width: 1 }} />
        ))}
        {/* Sweep line */}
        <div style={minimapStyles.sweep} />
        {/* Blips */}
        {Object.entries(players).map(([id, p]) => {
          const isMe = id === myId;
          return (
            <div
              key={id}
              style={{
                ...minimapStyles.blip,
                left: Math.min((p.x || 0) * scale, SIZE - 6),
                top: Math.min((p.y || 0) * scale, SIZE - 6),
                background: isMe ? "#00ffcc" : "#ff4466",
                boxShadow: `0 0 ${isMe ? 8 : 5}px ${isMe ? "#00ffcc" : "#ff4466"}`,
                width: isMe ? 7 : 5,
                height: isMe ? 7 : 5,
                zIndex: isMe ? 2 : 1,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── Chat Panel ────────────────────────────────────────────────────────────────
function ChatPanel({ nearbyUsers, messages, onSend }) {
  const [input, setInput] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setInput("");
  };

  return (
    <div style={chatStyles.panel}>
      <div style={chatStyles.header}>
        <span style={chatStyles.headerTitle}>COMMS</span>
        <span style={chatStyles.nearbyCount}>{nearbyUsers.length} IN RANGE</span>
      </div>
      <div style={chatStyles.messages}>
        {messages.length === 0 && (
          <div style={chatStyles.emptyState}>Move near others to chat</div>
        )}
        {messages.map((m, i) => (
          <div key={i} style={{ ...chatStyles.message, ...(m.isMe ? chatStyles.myMessage : {}) }}>
            <span style={{ ...chatStyles.msgId, color: m.isMe ? "#00ffcc" : "#ff4466" }}>
              {m.isMe ? "YOU" : m.id.slice(0, 6)}
            </span>
            <span style={chatStyles.msgText}>{m.text}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <div style={chatStyles.inputRow}>
        <input
          style={chatStyles.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
          placeholder="Transmit…"
          maxLength={120}
        />
        <button style={chatStyles.sendBtn} onClick={handleSend}>▶</button>
      </div>
    </div>
  );
}

// ── Notification Toast ────────────────────────────────────────────────────────
function Toast({ toasts }) {
  return (
    <div style={toastStyles.container}>
      {toasts.map((t) => (
        <div key={t.id} style={{ ...toastStyles.toast, ...(t.type === "join" ? toastStyles.join : toastStyles.leave) }}>
          <span style={toastStyles.icon}>{t.type === "join" ? "◈" : "◇"}</span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ── Main Canvas ───────────────────────────────────────────────────────────────
export default function Canvas() {
  const appRef = useRef(null);
  const playersRef = useRef({});
  const playerPosRef = useRef({});   // track positions for minimap
  const [playerCount, setPlayerCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [nearbyUsers, setNearbyUsers] = useState([]);
  const [ping, setPing] = useState(0);
  const [myId, setMyId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [showChat, setShowChat] = useState(false);
  const [coords, setCoords] = useState({ x: 100, y: 100 });
  const toastIdRef = useRef(0);
  const [playerPos, setPlayerPos] = useState({});

  const addToast = useCallback((message, type) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000);
  }, []);

  const createPlayer = useCallback((id, pos) => {
    const app = appRef.current;
    const players = playersRef.current;
    if (!app || !pos || players[id]) return;

    const container = new PIXI.Container();
    const isMe = id === socket.id;

    // Outer glow ring
    const ring = new PIXI.Graphics();
    ring.circle(0, 0, 16).stroke({ color: isMe ? 0x00ffcc : 0xff4466, width: 1.5, alpha: 0.5 });

    // Player dot
    const dot = new PIXI.Graphics();
    dot.circle(0, 0, 8).fill(isMe ? 0x00ffcc : 0xff4466);

    // Name tag
    const label = new PIXI.Text({
      text: isMe ? "YOU" : id.slice(0, 4),
      style: {
        fontFamily: "monospace",
        fontSize: 9,
        fill: isMe ? 0x00ffcc : 0xaaaaaa,
        letterSpacing: 1,
      },
    });
    label.anchor.set(0.5, 0);
    label.y = 12;

    // Pulse ring animation (new)
    const pulse = new PIXI.Graphics();
    pulse.circle(0, 0, 20).stroke({ color: isMe ? 0x00ffcc : 0xff4466, width: 1, alpha: 0.2 });
    let pulseScale = 1;
    let pulseDir = 0.01;
    app.ticker.add(() => {
      pulseScale += pulseDir;
      if (pulseScale > 1.4 || pulseScale < 1) pulseDir *= -1;
      pulse.scale.set(pulseScale);
      pulse.alpha = (1.4 - pulseScale) * 0.8;
    });

    container.addChild(pulse, ring, dot, label);
    container.x = pos.x || 100;
    container.y = pos.y || 100;

    players[id] = container;
    playerPosRef.current[id] = { x: pos.x || 100, y: pos.y || 100 };
    setPlayerPos((prev) => ({ ...prev, [id]: { x: pos.x || 100, y: pos.y || 100 } }));
    app.stage.addChild(container);
    setPlayerCount(Object.keys(players).length);
  }, []);

  const move = useCallback((e) => {
    const players = playersRef.current;
    const me = players[socket.id];
    if (!me) return;

    const STEP = 10;
    const key = e.key.toLowerCase();
    if (key === "w" || key === "arrowup") me.y -= STEP;
    if (key === "s" || key === "arrowdown") me.y += STEP;
    if (key === "a" || key === "arrowleft") me.x -= STEP;
    if (key === "d" || key === "arrowright") me.x += STEP;

    const pos = { x: me.x, y: me.y };
    playerPosRef.current[socket.id] = pos;
    setPlayerPos((prev) => ({ ...prev, [socket.id]: pos }));
    setCoords({ x: Math.round(me.x), y: Math.round(me.y) });
    socket.emit("move", pos);
    updateUser(socket.id, pos);
  }, []);

  // Handle chat send
  const handleSend = useCallback((text) => {
    socket.emit("chat-message", { text });
    setMessages((prev) => [...prev.slice(-49), { id: socket.id, text, isMe: true }]);
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const app = new PIXI.Application();
        await app.init({
          width: window.innerWidth,
          height: window.innerHeight,
          backgroundColor: 0x080c10,
          antialias: true,
        });
        appRef.current = app;

        // Draw grid
        const grid = new PIXI.Graphics();
        const GRID = 60;
        for (let x = 0; x < window.innerWidth; x += GRID)
          grid.moveTo(x, 0).lineTo(x, window.innerHeight);
        for (let y = 0; y < window.innerHeight; y += GRID)
          grid.moveTo(0, y).lineTo(window.innerWidth, y);
        grid.stroke({ color: 0x1a2a3a, width: 1 });
        app.stage.addChild(grid);

        const canvasEl = document.getElementById("pixi-canvas");
        if (canvasEl) canvasEl.appendChild(app.canvas);

        // ── Socket events ──
        socket.on("connect", async () => {
          setConnected(true);
          setMyId(socket.id);
          const start = Date.now();
          socket.emit("ping");
          socket.once("pong", () => setPing(Date.now() - start));
          await createUser({ socketId: socket.id, x: 100, y: 100 });
        });

        socket.on("disconnect", () => setConnected(false));

        socket.on("current-users", (users) => {
          Object.entries(users || {}).forEach(([id, pos]) => createPlayer(id, pos));
          setPlayerCount(Object.keys(users || {}).length);
        });

        socket.on("user-joined", (user) => {
          createPlayer(user.id, user);
          setPlayerCount(Object.keys(playersRef.current).length);
          addToast(`${user.id.slice(0, 8)} joined the space`, "join");
        });

        socket.on("user-moved", (user) => {
          const p = playersRef.current[user.id];
          if (p) { p.x = user.x; p.y = user.y; }
          playerPosRef.current[user.id] = { x: user.x, y: user.y };
          setPlayerPos((prev) => ({ ...prev, [user.id]: { x: user.x, y: user.y } }));
        });

        socket.on("user-left", (id) => {
          const p = playersRef.current[id];
          if (p) {
            app.stage.removeChild(p);
            delete playersRef.current[id];
            delete playerPosRef.current[id];
            setPlayerPos((prev) => { const n = { ...prev }; delete n[id]; return n; });
            setPlayerCount(Object.keys(playersRef.current).length);
            addToast(`${id.slice(0, 8)} left the space`, "leave");
          }
        });

        socket.on("chat-connect", (id) =>
          setNearbyUsers((prev) => [...new Set([...prev, id])])
        );

        socket.on("chat-disconnect", (id) =>
          setNearbyUsers((prev) => prev.filter((u) => u !== id))
        );

        // NEW: receive chat messages from others
        socket.on("chat-message", ({ id, text }) => {
          setMessages((prev) => [...prev.slice(-49), { id, text, isMe: false }]);
        });

        window.addEventListener("keydown", move);
      } catch (err) {
        console.error("Canvas error:", err);
      }
    };

    init();

    return () => {
      window.removeEventListener("keydown", move);
      ["connect", "disconnect", "current-users", "user-joined",
        "user-moved", "user-left", "chat-connect", "chat-disconnect", "chat-message"
      ].forEach((e) => socket.off(e));
    };
  }, [createPlayer, addToast, move]);

  return (
    <div style={styles.wrapper}>
      {/* Scanlines */}
      <ScanlineOverlay />

      {/* Canvas */}
      <div id="pixi-canvas" style={styles.canvas} />

      {/* Vignette */}
      <div style={styles.vignette} aria-hidden="true" />

      {/* ── Top Bar ── */}
      <div style={styles.topBar}>
        {/* Left: Branding */}
        <div style={styles.brand}>
          <span style={styles.brandGlyph}>◈</span>
          <span style={styles.brandName}>PROXIMA<span style={styles.brandSub}>SPACE</span></span>
          <div style={styles.statusPill}>
            <span style={{ ...styles.statusDot, background: connected ? "#00ffcc" : "#ff4466" }} />
            <span style={styles.statusText}>{connected ? "LIVE" : "OFFLINE"}</span>
          </div>
        </div>

        {/* Center: Coordinates */}
        <div style={styles.coordDisplay}>
          <span style={styles.coordLabel}>X</span>
          <span style={styles.coordValue}>{String(coords.x).padStart(4, "0")}</span>
          <span style={styles.coordSep}>·</span>
          <span style={styles.coordLabel}>Y</span>
          <span style={styles.coordValue}>{String(coords.y).padStart(4, "0")}</span>
        </div>

        {/* Right: Stats */}
        <div style={styles.hudTopRight}>
          <HudStat label="ENTITIES" value={playerCount} />
          <HudStat label="PROXIMATE" value={nearbyUsers.length} accent />
          <HudStat label="LATENCY" value={`${ping}ms`} dim={ping > 150} />
        </div>
      </div>

      {/* ── Bottom Bar ── */}
      <div style={styles.bottomBar}>
        {/* Controls */}
        <div style={styles.controls}>
          {["W", "A", "S", "D"].map((k) => (
            <kbd key={k} style={styles.key}>{k}</kbd>
          ))}
          <span style={styles.controlsLabel}>NAVIGATE</span>
          <div style={styles.divider} />
          <button
            style={{ ...styles.chatToggle, ...(showChat ? styles.chatToggleActive : {}) }}
            onClick={() => setShowChat((v) => !v)}
          >
            <span>◎</span> COMMS {nearbyUsers.length > 0 && <span style={styles.chatBadge}>{nearbyUsers.length}</span>}
          </button>
        </div>

        {/* Minimap */}
        <Minimap
          players={playerPos}
          myId={myId}
          worldW={window.innerWidth}
          worldH={window.innerHeight}
        />
      </div>

      {/* ── Nearby Users Panel ── */}
      {nearbyUsers.length > 0 && !showChat && (
        <div style={styles.nearbyPanel}>
          <div style={styles.nearbyTitle}>IN RANGE</div>
          {nearbyUsers.map((id) => (
            <div key={id} style={styles.nearbyUser}>
              <span style={styles.nearbyDot} />
              {id.slice(0, 8)}
            </div>
          ))}
        </div>
      )}

      {/* ── Chat Panel ── */}
      {showChat && (
        <ChatPanel
          nearbyUsers={nearbyUsers}
          messages={messages}
          onSend={handleSend}
        />
      )}

      {/* ── Toasts ── */}
      <Toast toasts={toasts} />
    </div>
  );
}

// ── HUD Stat ──────────────────────────────────────────────────────────────────
function HudStat({ label, value, accent, dim }) {
  return (
    <div style={styles.stat}>
      <div style={{
        ...styles.statValue,
        color: accent ? "#00ffcc" : dim ? "#ff4466" : "#ffffff",
        textShadow: accent ? "0 0 10px #00ffcc88" : dim ? "0 0 10px #ff446688" : "none",
      }}>
        {value}
      </div>
      <div style={styles.statLabel}>{label}</div>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = {
  wrapper: {
    position: "relative",
    width: "100vw",
    height: "100vh",
    background: "#080c10",
    overflow: "hidden",
    fontFamily: "'Courier New', monospace",
    cursor: "crosshair",
  },
  canvas: { position: "absolute", inset: 0 },
  vignette: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.7) 100%)",
    zIndex: 5,
  },

  // ── Top Bar ──
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 56,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    background: "linear-gradient(180deg, rgba(8,12,16,0.95) 0%, transparent 100%)",
    borderBottom: "1px solid rgba(30,58,74,0.4)",
    zIndex: 20,
    backdropFilter: "blur(4px)",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  brandGlyph: {
    fontSize: 18,
    color: "#00ffcc",
    textShadow: "0 0 12px #00ffcc",
    lineHeight: 1,
  },
  brandName: {
    fontSize: 14,
    fontWeight: 700,
    color: "#ffffff",
    letterSpacing: 5,
  },
  brandSub: {
    color: "#00ffcc",
    textShadow: "0 0 8px #00ffcc88",
  },
  statusPill: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 20,
    padding: "3px 10px",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    boxShadow: "0 0 6px currentColor",
    flexShrink: 0,
  },
  statusText: { fontSize: 9, color: "#888", letterSpacing: 2 },

  // Coordinates
  coordDisplay: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    position: "absolute",
    left: "50%",
    transform: "translateX(-50%)",
    background: "rgba(0,255,204,0.04)",
    border: "1px solid rgba(0,255,204,0.12)",
    borderRadius: 4,
    padding: "4px 14px",
  },
  coordLabel: { fontSize: 9, color: "#445566", letterSpacing: 2 },
  coordValue: { fontSize: 13, color: "#00ffcc", fontVariantNumeric: "tabular-nums", letterSpacing: 2 },
  coordSep: { color: "#1e3a4a", fontSize: 14, margin: "0 4px" },

  // Stats
  hudTopRight: { display: "flex", gap: 28, flex: 1, justifyContent: "flex-end" },
  stat: { textAlign: "right" },
  statValue: { fontSize: 17, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" },
  statLabel: { fontSize: 8, color: "#445566", letterSpacing: 2, marginTop: 2 },

  // ── Bottom Bar ──
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    background: "linear-gradient(0deg, rgba(8,12,16,0.95) 0%, transparent 100%)",
    borderTop: "1px solid rgba(30,58,74,0.4)",
    zIndex: 20,
  },
  controls: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  key: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    background: "#0d1825",
    border: "1px solid #1e3a4a",
    borderBottom: "3px solid #1e3a4a",
    borderRadius: 4,
    color: "#7899aa",
    fontSize: 11,
    fontFamily: "monospace",
    userSelect: "none",
  },
  controlsLabel: { fontSize: 9, color: "#445566", letterSpacing: 3, marginLeft: 4 },
  divider: { width: 1, height: 20, background: "#1e3a4a", margin: "0 12px" },
  chatToggle: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    background: "transparent",
    border: "1px solid #1e3a4a",
    borderRadius: 4,
    color: "#7899aa",
    fontSize: 10,
    letterSpacing: 2,
    padding: "5px 12px",
    cursor: "pointer",
    fontFamily: "monospace",
    transition: "all 0.2s",
  },
  chatToggleActive: {
    background: "rgba(0,255,204,0.06)",
    border: "1px solid rgba(0,255,204,0.3)",
    color: "#00ffcc",
    boxShadow: "0 0 12px rgba(0,255,204,0.15)",
  },
  chatBadge: {
    background: "#00ffcc",
    color: "#080c10",
    borderRadius: 10,
    padding: "1px 5px",
    fontSize: 9,
    fontWeight: 700,
    marginLeft: 2,
  },

  // Nearby panel
  nearbyPanel: {
    position: "absolute",
    bottom: 80,
    right: 24,
    background: "rgba(8,12,16,0.9)",
    border: "1px solid #1e3a4a",
    borderRadius: 6,
    padding: "12px 16px",
    zIndex: 15,
    minWidth: 170,
    backdropFilter: "blur(8px)",
  },
  nearbyTitle: { fontSize: 9, color: "#00ffcc", letterSpacing: 3, marginBottom: 10 },
  nearbyUser: {
    display: "flex", alignItems: "center", gap: 8,
    fontSize: 11, color: "#7899aa", marginBottom: 6, fontFamily: "monospace",
  },
  nearbyDot: {
    width: 6, height: 6, borderRadius: "50%",
    background: "#00ffcc", boxShadow: "0 0 6px #00ffcc", flexShrink: 0,
  },
};

// ── Minimap styles ────────────────────────────────────────────────────────────
const minimapStyles = {
  wrapper: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 6,
  },
  label: {
    fontSize: 8,
    color: "#445566",
    letterSpacing: 3,
  },
  map: {
    position: "relative",
    background: "rgba(8,12,16,0.85)",
    border: "1px solid #1e3a4a",
    borderRadius: 4,
    overflow: "hidden",
  },
  gridLine: {
    position: "absolute",
    background: "rgba(30,58,74,0.5)",
  },
  sweep: {
    position: "absolute",
    top: 0,
    left: "50%",
    width: "50%",
    height: "100%",
    background: "linear-gradient(90deg, transparent, rgba(0,255,204,0.05))",
    animation: "sweep 3s linear infinite",
    transformOrigin: "left center",
    borderLeft: "1px solid rgba(0,255,204,0.2)",
  },
  blip: {
    position: "absolute",
    borderRadius: "50%",
    transform: "translate(-50%, -50%)",
    transition: "left 0.1s, top 0.1s",
  },
};

// ── Chat styles ───────────────────────────────────────────────────────────────
const chatStyles = {
  panel: {
    position: "absolute",
    bottom: 72,
    right: 24,
    width: 280,
    background: "rgba(8,12,16,0.95)",
    border: "1px solid #1e3a4a",
    borderRadius: 8,
    zIndex: 20,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    backdropFilter: "blur(12px)",
    boxShadow: "0 0 30px rgba(0,0,0,0.5), 0 0 1px rgba(0,255,204,0.1)",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 14px",
    borderBottom: "1px solid #1e3a4a",
  },
  headerTitle: { fontSize: 10, color: "#00ffcc", letterSpacing: 3 },
  nearbyCount: { fontSize: 9, color: "#445566", letterSpacing: 1 },
  messages: {
    height: 200,
    overflowY: "auto",
    padding: "10px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  emptyState: { fontSize: 10, color: "#2a3a4a", textAlign: "center", marginTop: 60, letterSpacing: 1 },
  message: { display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-start" },
  myMessage: { alignItems: "flex-end" },
  msgId: { fontSize: 8, letterSpacing: 2 },
  msgText: {
    fontSize: 11, color: "#aabbcc", background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.06)", borderRadius: 4,
    padding: "4px 8px", maxWidth: 200, wordBreak: "break-word", lineHeight: 1.5,
  },
  inputRow: {
    display: "flex",
    borderTop: "1px solid #1e3a4a",
  },
  input: {
    flex: 1,
    background: "transparent",
    border: "none",
    outline: "none",
    color: "#aabbcc",
    fontSize: 11,
    fontFamily: "monospace",
    padding: "10px 14px",
    letterSpacing: 0.5,
  },
  sendBtn: {
    background: "transparent",
    border: "none",
    borderLeft: "1px solid #1e3a4a",
    color: "#00ffcc",
    cursor: "pointer",
    padding: "0 14px",
    fontSize: 12,
  },
};

// ── Toast styles ──────────────────────────────────────────────────────────────
const toastStyles = {
  container: {
    position: "absolute",
    top: 70,
    left: "50%",
    transform: "translateX(-50%)",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    zIndex: 30,
    alignItems: "center",
    pointerEvents: "none",
  },
  toast: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 10,
    letterSpacing: 2,
    padding: "7px 16px",
    borderRadius: 4,
    fontFamily: "monospace",
    animation: "fadeIn 0.3s ease",
    backdropFilter: "blur(8px)",
  },
  join: {
    background: "rgba(0,255,204,0.08)",
    border: "1px solid rgba(0,255,204,0.2)",
    color: "#00ffcc",
  },
  leave: {
    background: "rgba(255,68,102,0.08)",
    border: "1px solid rgba(255,68,102,0.2)",
    color: "#ff4466",
  },
  icon: { fontSize: 10 },
};

// ── Scanline style ────────────────────────────────────────────────────────────
const scanlineStyle = {
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  zIndex: 50,
  backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)",
};