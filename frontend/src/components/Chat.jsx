import { useEffect, useState, useRef } from "react";
import { socket } from "../socket";

// ── Typing indicator ──────────────────────────────────────────────────────────
function TypingDots() {
  return (
    <div style={typingStyles.wrapper}>
      <span style={{ ...typingStyles.dot, animationDelay: "0ms" }} />
      <span style={{ ...typingStyles.dot, animationDelay: "160ms" }} />
      <span style={{ ...typingStyles.dot, animationDelay: "320ms" }} />
      <style>{`
        @keyframes dotBounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.3; }
          40% { transform: translateY(-5px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// ── Message timestamp ─────────────────────────────────────────────────────────
function Timestamp({ time }) {
  const d = new Date(time);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return <span style={msgStyles.ts}>{hh}:{mm}:{ss}</span>;
}

// ── Message bubble ────────────────────────────────────────────────────────────
function Bubble({ m, isMe, showTs }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{ ...msgStyles.row, justifyContent: isMe ? "flex-end" : "flex-start" }}
    >
      {!isMe && <div style={msgStyles.avatarDot} />}
      <div style={{ display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start", gap: 3 }}>
        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            ...msgStyles.bubble,
            ...(isMe ? msgStyles.bubbleMe : msgStyles.bubbleThem),
          }}
        >
          {m.message}
          {/* Delivered tick for own messages */}
          {isMe && <span style={msgStyles.tick}>✓</span>}
        </div>
        {(hovered || showTs) && m.time && <Timestamp time={m.time} />}
      </div>
    </div>
  );
}

// ── Main Chat ─────────────────────────────────────────────────────────────────
export default function Chat() {
  const [connected, setConnected] = useState(false);
  const [target, setTarget] = useState(null);
  const [msg, setMsg] = useState("");
  const [messages, setMessages] = useState([]);
  const [isTargetTyping, setIsTargetTyping] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [unread, setUnread] = useState(0);
  const [shake, setShake] = useState(false);
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const inputRef = useRef(null);
  const minimizedRef = useRef(false);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 600);
  };

  // ── All original socket logic preserved ──────────────────────────────────
  useEffect(() => {
    socket.on("chat-connect", (id) => {
      setConnected(true);
      setTarget(id);
      setMessages([]);
      setMinimized(false);
      minimizedRef.current = false;
      setUnread(0);
      triggerShake();
    });

    socket.on("chat-disconnect", () => {
      setConnected(false);
      setTarget(null);
      setMessages([]);
      setIsTargetTyping(false);
    });

    socket.on("receive-message", (data) => {
      const newMsg = typeof data === "string"
        ? { message: data, time: Date.now() }
        : { ...data, time: data.time || Date.now() };

      setMessages((prev) => [...prev, newMsg]);
      setIsTargetTyping(false);

      // increment unread if minimized
      if (minimizedRef.current) setUnread((u) => u + 1);
    });

    socket.on("message-sent", () => {
      // Confirm delivery — already added optimistically, skip duplicate
    });

    // NEW: typing indicator from target
    socket.on("typing", () => {
      setIsTargetTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setIsTargetTyping(false), 2500);
    });

    return () => {
      socket.off("chat-connect");
      socket.off("chat-disconnect");
      socket.off("receive-message");
      socket.off("message-sent");
      socket.off("typing");
    };
  }, []);

  // Auto-scroll on new message
  useEffect(() => {
    if (!minimized) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTargetTyping, minimized]);

  // Clear unread when expanding
  // useEffect(() => {
  //   if (!minimized) setUnread(0);
  // }, [minimized]);

  // ── Original send logic preserved ────────────────────────────────────────
  const send = () => {
    const trimmed = msg.trim();
    if (!trimmed || !target) return;
    setMessages((prev) => [...prev, { from: socket.id, message: trimmed, time: Date.now() }]);
    socket.emit("send-message", { to: target, message: trimmed });
    setMsg("");
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  // NEW: emit typing event
  const handleInput = (e) => {
    setMsg(e.target.value);
    socket.emit("typing", { to: target });
  };

  if (!connected) return null;

  return (
    <>
      <style>{cssKeyframes}</style>
      <div
        style={{
          ...styles.panel,
          ...(shake ? styles.panelShake : {}),
          height: minimized ? 52 : 420,
        }}
      >
        {/* ── Header ── */}
        <div style={styles.header} onClick={() => setMinimized((v) => { minimizedRef.current = !v; return !v; })}>
          <div style={styles.headerLeft}>
            <div style={styles.signalRings}>
              <span style={styles.ringOuter} />
              <span style={styles.ringInner} />
              <span style={styles.dot} />
            </div>
            <div>
              <div style={styles.headerTitle}>PROXIMITY CHAT</div>
              <div style={styles.headerSub}>CHANNEL · {target?.slice(0, 10).toUpperCase()}</div>
            </div>
          </div>

          <div style={styles.headerRight}>
            {unread > 0 && minimized && (
              <div style={styles.unreadBadge}>{unread}</div>
            )}
            <div style={styles.minimizeBtn}>
              {minimized ? "▲" : "▼"}
            </div>
          </div>
        </div>

        {/* ── Body (hidden when minimized) ── */}
        {!minimized && (
          <>
            <div style={styles.divider} />

            {/* Signal strength bar */}
            <div style={styles.signalBar}>
              <span style={styles.signalLabel}>SIGNAL</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} style={{ ...styles.signalSegment, opacity: n <= 4 ? 1 : 0.2 }} />
              ))}
              <span style={styles.encLabel}>◈ E2E</span>
            </div>

            <div style={styles.divider} />

            {/* ── Messages ── */}
            <div style={styles.messages}>
              {messages.length === 0 && (
                <div style={styles.emptyState}>
                  <div style={styles.emptyGlyph}>◎</div>
                  <div>Secure channel open</div>
                  <div style={{ opacity: 0.5, marginTop: 4, fontSize: 9 }}>Messages disappear on disconnect</div>
                </div>
              )}

              {messages.map((m, i) => {
                const isMe = m.from === socket.id || !m.from;
                const showTs = i === messages.length - 1;
                return <Bubble key={i} m={m} isMe={isMe} showTs={showTs} />;
              })}

              {isTargetTyping && (
                <div style={{ ...msgStyles.row, justifyContent: "flex-start" }}>
                  <div style={msgStyles.avatarDot} />
                  <div style={{ ...msgStyles.bubble, ...msgStyles.bubbleThem, padding: "8px 12px" }}>
                    <TypingDots />
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            <div style={styles.divider} />

            {/* ── Input ── */}
            <div style={styles.inputRow}>
              <div style={styles.inputWrap}>
                <textarea
                  ref={inputRef}
                  value={msg}
                  onChange={handleInput}
                  onKeyDown={handleKeyDown}
                  placeholder="Transmit message…"
                  maxLength={1000}
                  rows={1}
                  style={styles.input}
                />
                <span style={styles.charCount}>{msg.length}/1000</span>
              </div>
              <button
                onClick={send}
                disabled={!msg.trim()}
                style={{ ...styles.sendBtn, opacity: msg.trim() ? 1 : 0.25 }}
                title="Send (Enter)"
              >
                <span style={styles.sendArrow}>▶</span>
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

// ── CSS Keyframes ─────────────────────────────────────────────────────────────
const cssKeyframes = `
  @keyframes pulse-ring {
    0% { transform: scale(1); opacity: 0.6; }
    100% { transform: scale(2.2); opacity: 0; }
  }
  @keyframes panel-shake {
    0%, 100% { transform: translateY(-50%) translateX(0); }
    20%       { transform: translateY(-50%) translateX(-4px); }
    40%       { transform: translateY(-50%) translateX(4px); }
    60%       { transform: translateY(-50%) translateX(-3px); }
    80%       { transform: translateY(-50%) translateX(3px); }
  }
  @keyframes slideIn {
    from { opacity: 0; transform: translateY(6px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes dotBounce {
    0%, 80%, 100% { transform: translateY(0); opacity: 0.3; }
    40%           { transform: translateY(-5px); opacity: 1; }
  }
`;

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = {
  panel: {
    position: "fixed",
    right: 20,
    top: "50%",
    transform: "translateY(-50%)",
    width: 300,
    background: "rgba(6, 10, 14, 0.96)",
    border: "1px solid rgba(30,58,74,0.8)",
    borderTop: "1px solid rgba(0,255,204,0.15)",
    borderRadius: 10,
    display: "flex",
    flexDirection: "column",
    fontFamily: "'Courier New', monospace",
    backdropFilter: "blur(20px)",
    boxShadow: "0 0 0 1px rgba(0,0,0,0.4), 0 20px 60px rgba(0,0,0,0.6), 0 0 30px rgba(0,255,204,0.04)",
    zIndex: 100,
    overflow: "hidden",
    transition: "height 0.25s cubic-bezier(0.4,0,0.2,1)",
  },
  panelShake: {
    animation: "panel-shake 0.5s ease",
  },

  // Header
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "13px 16px",
    cursor: "pointer",
    userSelect: "none",
    flexShrink: 0,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  signalRings: {
    position: "relative",
    width: 20,
    height: 20,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  ringOuter: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: "50%",
    border: "1px solid rgba(0,255,204,0.4)",
    animation: "pulse-ring 1.8s ease-out infinite",
  },
  ringInner: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: "50%",
    border: "1px solid rgba(0,255,204,0.5)",
    animation: "pulse-ring 1.8s ease-out infinite 0.4s",
  },
  dot: {
    position: "relative",
    width: 6,
    height: 6,
    borderRadius: "50%",
    background: "#00ffcc",
    boxShadow: "0 0 8px #00ffcc",
  },
  headerTitle: {
    fontSize: 10,
    color: "#ffffff",
    letterSpacing: 3,
    fontWeight: 700,
    lineHeight: 1,
  },
  headerSub: {
    fontSize: 8,
    color: "#334455",
    letterSpacing: 2,
    marginTop: 3,
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  unreadBadge: {
    background: "#ff4466",
    color: "#fff",
    fontSize: 9,
    fontWeight: 700,
    borderRadius: 10,
    padding: "2px 6px",
    boxShadow: "0 0 8px #ff446688",
    letterSpacing: 0,
  },
  minimizeBtn: {
    fontSize: 9,
    color: "#334455",
    letterSpacing: 1,
  },

  divider: {
    height: 1,
    background: "linear-gradient(90deg, transparent, #1e3a4a 20%, #1e3a4a 80%, transparent)",
    flexShrink: 0,
  },

  // Signal bar
  signalBar: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    padding: "6px 16px",
    flexShrink: 0,
  },
  signalLabel: {
    fontSize: 8,
    color: "#2a4050",
    letterSpacing: 2,
    marginRight: 4,
  },
  signalSegment: {
    width: 16,
    height: 3,
    background: "#00ffcc",
    borderRadius: 1,
    boxShadow: "0 0 4px #00ffcc88",
  },
  encLabel: {
    fontSize: 8,
    color: "#00ffcc88",
    letterSpacing: 2,
    marginLeft: "auto",
  },

  // Messages
  messages: {
    flex: 1,
    overflowY: "auto",
    padding: "12px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
    scrollbarWidth: "none",
  },
  emptyState: {
    color: "#2a3a4a",
    fontSize: 11,
    textAlign: "center",
    marginTop: "auto",
    marginBottom: "auto",
    letterSpacing: 0.5,
    lineHeight: 1.8,
  },
  emptyGlyph: {
    fontSize: 24,
    color: "#1a3040",
    marginBottom: 8,
  },

  // Input
  inputRow: {
    display: "flex",
    alignItems: "flex-end",
    gap: 8,
    padding: "10px 12px",
    flexShrink: 0,
  },
  inputWrap: {
    flex: 1,
    position: "relative",
  },
  input: {
    width: "100%",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid #1e3a4a",
    borderRadius: 6,
    padding: "8px 10px 8px 10px",
    paddingRight: 38,
    color: "#ccdde8",
    fontSize: 12,
    fontFamily: "'Courier New', monospace",
    outline: "none",
    resize: "none",
    lineHeight: 1.5,
    boxSizing: "border-box",
    transition: "border-color 0.2s",
    caretColor: "#00ffcc",
  },
  charCount: {
    position: "absolute",
    bottom: 6,
    right: 8,
    fontSize: 8,
    color: "#2a3a4a",
    pointerEvents: "none",
    letterSpacing: 0.5,
  },
  sendBtn: {
    width: 34,
    height: 34,
    background: "rgba(0,255,204,0.08)",
    border: "1px solid rgba(0,255,204,0.2)",
    borderRadius: 6,
    color: "#00ffcc",
    fontSize: 11,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transition: "all 0.15s",
    boxShadow: "0 0 12px rgba(0,255,204,0.06)",
  },
  sendArrow: { lineHeight: 1 },
};

// ── Message styles ────────────────────────────────────────────────────────────
const msgStyles = {
  row: {
    display: "flex",
    alignItems: "flex-end",
    gap: 7,
    animation: "slideIn 0.18s ease",
  },
  avatarDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    background: "#ff4466",
    boxShadow: "0 0 6px #ff446688",
    flexShrink: 0,
    marginBottom: 6,
  },
  bubble: {
    maxWidth: "76%",
    padding: "8px 12px",
    borderRadius: 8,
    fontSize: 12,
    lineHeight: 1.55,
    wordBreak: "break-word",
    position: "relative",
  },
  bubbleMe: {
    background: "rgba(0,255,204,0.07)",
    border: "1px solid rgba(0,255,204,0.18)",
    color: "#d4f5ec",
    borderBottomRightRadius: 2,
    boxShadow: "0 2px 12px rgba(0,255,204,0.05)",
  },
  bubbleThem: {
    background: "rgba(255,68,102,0.07)",
    border: "1px solid rgba(255,68,102,0.18)",
    color: "#f5d4d4",
    borderBottomLeftRadius: 2,
    boxShadow: "0 2px 12px rgba(255,68,102,0.05)",
  },
  tick: {
    fontSize: 9,
    color: "#00ffcc88",
    marginLeft: 6,
    verticalAlign: "middle",
  },
  ts: {
    fontSize: 8,
    color: "#2a3a4a",
    letterSpacing: 1,
    fontFamily: "monospace",
  },
};

// ── Typing indicator styles ───────────────────────────────────────────────────
const typingStyles = {
  wrapper: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    height: 14,
  },
  dot: {
    display: "inline-block",
    width: 5,
    height: 5,
    borderRadius: "50%",
    background: "#ff4466",
    boxShadow: "0 0 4px #ff446688",
    animation: "dotBounce 1.2s ease-in-out infinite",
  },
};