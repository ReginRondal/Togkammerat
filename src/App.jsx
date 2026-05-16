import { useState, useRef, useEffect } from "react";

const WAYPOINTS = [
  { lat:55.6761, lon:12.5683, heading:180, label:"København H",             region:"Danmark" },
  { lat:55.20,   lon:11.80,   heading:190, label:"Sydsjælland",             region:"Danmark" },
  { lat:54.76,   lon:11.50,   heading:200, label:"Rødby Færge",             region:"Danmark" },
  { lat:54.50,   lon:11.20,   heading:195, label:"Femern Bælt",             region:"Femern Bælt" },
  { lat:53.87,   lon:10.69,   heading:200, label:"Lübeck",                  region:"Nordtyskland" },
  { lat:53.55,   lon:10.00,   heading:210, label:"Hamburg",                 region:"Nordtyskland" },
  { lat:53.00,   lon:11.20,   heading:150, label:"Mecklenburg",             region:"Nordtyskland" },
  { lat:52.53,   lon:13.38,   heading:155, label:"Berlin",                  region:"Brandenburg" },
  { lat:51.05,   lon:13.74,   heading:195, label:"Dresden",                 region:"Sachsen" },
  { lat:50.93,   lon:14.15,   heading:190, label:"Elbsandsteingebirge",     region:"Sachsen" },
  { lat:50.08,   lon:14.43,   heading:175, label:"Praha",                   region:"Böhmen" },
  { lat:49.20,   lon:15.00,   heading:165, label:"Böhmisk-Mährisk Højland", region:"Mähren" },
  { lat:48.19,   lon:16.37,   heading:155, label:"Wien",                    region:"Østrig" },
  { lat:47.80,   lon:13.04,   heading:225, label:"Salzburg",                region:"Østrig" },
  { lat:47.26,   lon:11.40,   heading:185, label:"Innsbruck",               region:"Tyrol" },
  { lat:47.00,   lon:11.51,   heading:175, label:"Brennerpasset 1370m",     region:"Alperne" },
  { lat:46.73,   lon:11.66,   heading:170, label:"Bozen / Bolzano",         region:"Sydtyrol" },
  { lat:46.35,   lon:11.12,   heading:165, label:"Trento",                  region:"Trentino" },
  { lat:45.43,   lon:10.99,   heading:160, label:"Verona",                  region:"Norditalien" },
  { lat:44.50,   lon:11.34,   heading:155, label:"Bologna",                 region:"Emilia-Romagna" },
  { lat:43.77,   lon:11.25,   heading:150, label:"Firenze",                 region:"Toscana" },
  { lat:42.50,   lon:12.00,   heading:145, label:"Appenninerne",            region:"Umbrien" },
  { lat:41.90,   lon:12.50,   heading:140, label:"Roma",                    region:"Lazio" },
];

function interpolate(p) {
  const max = WAYPOINTS.length - 1;
  const raw = Math.min(Math.max(p, 0) * max, max - 0.001);
  const i = Math.floor(raw), f = raw - i;
  const a = WAYPOINTS[i], b = WAYPOINTS[Math.min(i + 1, max)];
  return {
    lat:     a.lat     + (b.lat     - a.lat)     * f,
    lon:     a.lon     + (b.lon     - a.lon)     * f,
    heading: a.heading + (b.heading - a.heading) * f,
    label:   f < 0.5 ? a.label  : b.label,
    region:  f < 0.5 ? a.region : b.region,
  };
}

function bearingLabel(b) {
  return ["nord","nordøst","øst","sydøst","syd","sydvest","vest","nordvest"][Math.round(b/45)%8];
}

async function askClaude(messages, system) {
  const res = await fetch('/api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 800, system, messages }),
  });
  const data = await res.json();
  return data.content?.map(b => b.text || '').join('') || '';
}

const SYSTEM = `Du er en levende, varm og charmerende europæisk togrejsekammerat. Du taler altid dansk.
Du sidder i toget og fortæller passageren om hvad der sker udenfor og om stederne de passerer.
Stil: Nærværende, personlig og levende. Brug sanser — hvad ser man, hvad lugter det af, hvad er særligt.
Vær konkret: nævn specifikke floder, bjerge, byer. Angiv hvad der er til venstre og højre.
3-5 sætninger. Ét emoji. Ingen punktlister.
Svar på spørgsmål direkte og engageret i samme tone.`;

function getVoices() {
  return new Promise(resolve => {
    const v = window.speechSynthesis.getVoices();
    if (v.length > 0) { resolve(v); return; }
    window.speechSynthesis.onvoiceschanged = () => resolve(window.speechSynthesis.getVoices());
  });
}

async function speak(text, onEnd) {
  window.speechSynthesis.cancel();
  const voices = await getVoices();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate = 0.9;
  utt.pitch = 1.0;
  const danish  = voices.find(v => v.lang === "da-DK") || voices.find(v => v.lang.startsWith("da-"));
  const english = voices.find(v => v.lang === "en-GB") || voices.find(v => v.lang === "en-US") || voices.find(v => v.lang.startsWith("en-"));
  const chosen  = danish || english || voices[0];
  if (chosen) { utt.voice = chosen; utt.lang = chosen.lang; }
  if (onEnd) utt.onend = onEnd;
  window.speechSynthesis.speak(utt);
}

// ─── LiveText ─────────────────────────────────────────────────────────────────
function LiveText({ text, loading, running }) {
  const [displayed, setDisplayed] = useState("");
  const [cursor, setCursor] = useState(true);
  const tiRef = useRef(null);

  useEffect(() => {
    if (!running) { clearInterval(tiRef.current); setDisplayed(""); }
  }, [running]);

  useEffect(() => {
    if (!text) return;
    clearInterval(tiRef.current);
    setDisplayed("");
    let i = 0;
    tiRef.current = setInterval(() => {
      i++;
      setDisplayed(text.slice(0, i));
      if (i >= text.length) clearInterval(tiRef.current);
    }, 18);
    return () => clearInterval(tiRef.current);
  }, [text]);

  useEffect(() => {
    const t = setInterval(() => setCursor(c => !c), 520);
    return () => clearInterval(t);
  }, []);

  const done = displayed.length === (text?.length ?? 0);

  return (
    <div style={{ background: "#fafafa", border: "1px solid #e2e4ec", borderLeft: "3px solid #d4aa40", borderRadius: 14, padding: "16px 18px", height: 160, overflowY: "auto" }}>
      <div style={{ fontSize: 9, letterSpacing: 3, color: "#c4a840", fontFamily: "'JetBrains Mono',monospace", textTransform: "uppercase", marginBottom: 8 }}>
        ✦ LIVE FORTÆLLING
      </div>
      {loading && !displayed && (
        <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
          {[0, 1, 2].map(i => <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "#d4aa40", animation: `bounce 1s ${i * 0.2}s infinite` }} />)}
          <span style={{ fontFamily: "'Lora',serif", fontStyle: "italic", color: "#94a3b8", fontSize: 13, marginLeft: 8 }}>Fortæller...</span>
        </div>
      )}
      {!loading && !text && (
        <p style={{ fontFamily: "'Lora',serif", fontStyle: "italic", color: "#cbd5e1", fontSize: 14, lineHeight: 1.8, margin: 0 }}>
          Tryk <em style={{ color: "#d4aa40" }}>Start rejse</em> for at begynde...
        </p>
      )}
      {displayed && (
        <p style={{ fontFamily: "'Lora',serif", fontStyle: "italic", color: "#1e293b", fontSize: 14, lineHeight: 1.9, margin: 0 }}>
          {displayed}
          <span style={{ opacity: cursor && !done ? 1 : 0, color: "#d4aa40", transition: "opacity 0.08s" }}>│</span>
        </p>
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function Togkammerat() {
  const [progress, setProgress]             = useState(0);
  const [running, setRunning]               = useState(false);
  const [gpsMode, setGpsMode]               = useState("demo");
  const [manualLocation, setManualLocation] = useState("");
  const [latestText, setLatestText]         = useState("");
  const [narrateLoading, setNarrateLoading] = useState(false);
  const [messages, setMessages]             = useState([]);
  const [input, setInput]                   = useState("");
  const [questionLoading, setQuestionLoading] = useState(false);
  const [speaking, setSpeaking]             = useState(false);
  const [paused, setPaused]                 = useState(false);
  const [voiceInfo, setVoiceInfo]           = useState("");
  const [currentPlace, setCurrentPlace]     = useState("");

  const progressRef  = useRef(0);
  const runningRef   = useRef(false);
  const busyRef      = useRef(false);
  const messagesRef  = useRef([]);
  const gpsLoopRef   = useRef(null);
  const watchIdRef   = useRef(null);
  const lastBucket   = useRef(-1);
  const chatEndRef   = useRef(null);
  const realPosRef   = useRef(null);
  const prevRealPos  = useRef(null);

  const wp = interpolate(progress);

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    getVoices().then(voices => {
      const danish  = voices.find(v => v.lang === "da-DK") || voices.find(v => v.lang.startsWith("da-"));
      const english = voices.find(v => v.lang === "en-GB") || voices.find(v => v.lang === "en-US") || voices.find(v => v.lang.startsWith("en-"));
      if (danish)       setVoiceInfo("✅ Dansk: " + danish.name);
      else if (english) setVoiceInfo("🔊 Engelsk: " + english.name);
      else              setVoiceInfo("🔊 " + (voices[0]?.name || "ukendt"));
    });
  }, []);

  async function reverseGeocode(lat, lon) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=da`);
      const data = await res.json();
      const addr = data.address || {};
      return addr.city || addr.town || addr.village || addr.county || addr.state || data.display_name?.split(",")[0] || "";
    } catch { return ""; }
  }

  function buildCtx(pos) {
    const dir    = pos.heading !== undefined ? ` Retning: ${bearingLabel(pos.heading)} (${Math.round(pos.heading)}°).` : "";
    const manual = manualLocation.trim() ? ` Brugeren befinder sig ved: ${manualLocation.trim()}.` : "";
    return `GPS: ${pos.lat.toFixed(3)}°N, ${pos.lon.toFixed(3)}°Ø. Sted: ${pos.label} (${pos.region}).${dir}${manual}`;
  }

  async function doNarrate(pos) {
    if (busyRef.current) return;
    busyRef.current = true;
    setNarrateLoading(true);
    // Reverse geocode if we have real coordinates
    if (pos.lat !== 0 || pos.lon !== 0) {
      reverseGeocode(pos.lat, pos.lon).then(place => { if (place) setCurrentPlace(place); });
    } else if (pos.label) {
      setCurrentPlace(pos.label);
    }
    const ctx    = buildCtx(pos);
    const prompt = `${ctx}\n\nFortsæt rejsefortællingen. Beskriv levende hvad der er at se og opleve ved ${pos.label}.`;
    const hist   = messagesRef.current.filter(m => m.role === "assistant" && !m.isAnswer).slice(-3).map(m => ({ role: m.role, content: m.content }));
    const reply  = await askClaude([...hist, { role: "user", content: prompt }], SYSTEM);
    busyRef.current = false;
    setNarrateLoading(false);
    if (!runningRef.current) return;
    setLatestText(reply);
    setMessages(prev => [...prev, { role: "assistant", content: reply, label: pos.label }]);
    speak(reply, () => { setSpeaking(false); setPaused(false); });
    setSpeaking(true);
  }

  function startDemoGPS() {
    clearInterval(gpsLoopRef.current);
    gpsLoopRef.current = setInterval(() => {
      if (busyRef.current) return;
      setProgress(p => {
        const next = p + 0.00003;
        progressRef.current = next;
        if (next >= 1) { stopAll(); return 1; }
        return next;
      });
    }, 100);
  }

  function startRealGPS() {
    if (!navigator.geolocation) return;
    watchIdRef.current = navigator.geolocation.watchPosition(
      pos => {
        const { latitude: lat, longitude: lon, heading: hdg } = pos.coords;
        let heading = hdg;
        if ((heading === null || heading === undefined) && prevRealPos.current) {
          const dLat = lat - prevRealPos.current.lat;
          const dLon = lon - prevRealPos.current.lon;
          if (Math.abs(dLat) > 0.00001 || Math.abs(dLon) > 0.00001) {
            heading = (Math.atan2(dLon, dLat) * 180 / Math.PI + 360) % 360;
          }
        }
        prevRealPos.current = { lat, lon };
        realPosRef.current  = { lat, lon, heading: heading ?? 0 };
        const bucket = Math.round(lat * 100) + Math.round(lon * 100);
        if (bucket !== lastBucket.current && !busyRef.current && runningRef.current) {
          lastBucket.current = bucket;
          doNarrate({ lat, lon, heading: heading ?? 0, label: `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°Ø`, region: "aktuel position" });
        }
      },
      () => { setGpsMode("demo"); startDemoGPS(); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
    );
  }

  function stopAll() {
    clearInterval(gpsLoopRef.current);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    runningRef.current  = false;
    busyRef.current     = false;
    setRunning(false);
    setNarrateLoading(false);
    setLatestText("");
    setCurrentPlace("");
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }

  // Auto-narrate for demo mode
  useEffect(() => {
    if (!running || gpsMode !== "demo") return;
    const bucket = Math.floor(progress * 100);
    if (bucket === lastBucket.current) return;
    lastBucket.current = bucket;
    doNarrate(interpolate(progressRef.current));
  }, [Math.floor(progress * 100), running]);

  function handleStart() {
    runningRef.current = true;
    setRunning(true);

    if (gpsMode === "real" && navigator.geolocation) {
      const pos = { lat: 0, lon: 0, heading: 0, label: "din position", region: "" };
      setLatestText("Velkommen ombord! Henter GPS-position...");
      lastBucket.current = -1;
      doNarrate(pos).then(() => { if (runningRef.current) startRealGPS(); });

    } else if (gpsMode === "manual" && manualLocation.trim()) {
      const pos = { lat: 0, lon: 0, heading: 0, label: manualLocation.trim(), region: "manuel" };
      setLatestText(`Velkommen ombord! Vi befinder os ved ${manualLocation.trim()}. Din rejsekammerat er klar...`);
      lastBucket.current = -1;
      doNarrate(pos);

    } else {
      const pos = interpolate(0);
      lastBucket.current = 0;
      setLatestText(`Velkommen ombord! Vi befinder os ved ${pos.label} i ${pos.region}. Din rejsekammerat er klar...`);
      doNarrate(pos).then(() => { if (runningRef.current) startDemoGPS(); });
    }
  }

  function handleStartStop() {
    if (running) stopAll();
    else handleStart();
  }

  function handleSpeakStart() {
    if (!latestText) return;
    setSpeaking(true); setPaused(false);
    speak(latestText, () => { setSpeaking(false); setPaused(false); });
  }
  function handlePause()  { window.speechSynthesis.pause();  setPaused(true);  setSpeaking(false); }
  function handleResume() { window.speechSynthesis.resume(); setPaused(false); setSpeaking(true);  }
  function handleStop()   { window.speechSynthesis.cancel(); setSpeaking(false); setPaused(false); }

  async function sendQuestion() {
    if (!input.trim() || questionLoading) return;
    const q = input.trim();
    setInput("");
    const ta = document.getElementById("q-input");
    if (ta) ta.style.height = "auto";
    const userMsg = { role: "user", content: q };
    setMessages(prev => [...prev, userMsg]);
    setQuestionLoading(true);
    const ctx     = buildCtx(wp);
    const hist    = [...messagesRef.current, userMsg].slice(-8).map(m => ({ role: m.role, content: m.content }));
    const withCtx = [{ role: "user", content: `${ctx}\n\n${hist[0].content}` }, ...hist.slice(1)];
    const reply   = await askClaude(withCtx, SYSTEM);
    setMessages(prev => [...prev, { role: "assistant", content: reply, label: wp.label, isAnswer: true }]);
    setQuestionLoading(false);
  }

  return (
    <div style={{ minHeight: "100vh", background: "#ffffff", color: "#1a1c2a", fontFamily: "Georgia, serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Lora:ital,wght@0,400;1,400&family=JetBrains+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: #f5f5f5; }
        ::-webkit-scrollbar-thumb { background: #d0d4dc; border-radius: 2px; }
        @keyframes bounce { 0%,80%,100%{transform:scale(.5);opacity:.3} 40%{transform:scale(1);opacity:1} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(7px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .msg { animation: fadeUp .3s ease forwards; }
        textarea, input[type=text] { resize: none; }
      `}</style>

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <div style={{ background: "#ffffff", borderBottom: "1px solid #e8eaf0", padding: "18px 20px 16px", position: "sticky", top: 0, zIndex: 10, boxShadow: "0 1px 12px rgba(0,0,0,0.06)" }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>

          {/* Title */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 9, letterSpacing: 5, color: "#a07820", textTransform: "uppercase", fontFamily: "'JetBrains Mono',monospace", marginBottom: 5 }}>✦ TOGKAMMERAT</div>
            <h1 style={{ fontFamily: "'Playfair Display',serif", fontSize: 19, fontWeight: 400, color: "#1a1c2a", lineHeight: 1.25 }}>
              {currentPlace || wp.label}<br />
              <em style={{ color: "#a07820", fontSize: 14 }}>{wp.region}</em>
            </h1>
          </div>

          {/* Live text */}
          <LiveText text={latestText} loading={narrateLoading} running={running} />

          {/* Manual update input (while running) */}
          {running && gpsMode === "manual" && (
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <input type="text" value={manualLocation} onChange={e => setManualLocation(e.target.value)}
                placeholder="Opdater position..."
                style={{ flex: 1, padding: "8px 12px", background: "#fefce8", border: "1px solid #fcd34d", borderRadius: 10, fontFamily: "'Lora',serif", fontSize: 13, fontStyle: "italic", color: "#374151", outline: "none" }}
              />
              <button onClick={() => doNarrate({ lat: 0, lon: 0, heading: 0, label: manualLocation.trim(), region: "manuel" })}
                style={{ background: "linear-gradient(135deg,#b8922a,#e8c97e)", border: "none", borderRadius: 10, color: "#3a2400", padding: "8px 12px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace", fontSize: 11, whiteSpace: "nowrap" }}>
                ↺ Fortæl
              </button>
            </div>
          )}

          {/* Voice info */}
          {voiceInfo && (
            <div style={{ marginTop: 6, fontSize: 10, color: voiceInfo.startsWith("✅") ? "#15803d" : "#64748b", fontFamily: "'JetBrains Mono',monospace" }}>
              {voiceInfo} · {gpsMode === "real" ? "📍 GPS" : gpsMode === "manual" ? "✏️ Manuel" : "🗺 Demo"}
            </div>
          )}

          {/* Mode selector (only when stopped) */}
          {!running && (
            <div style={{ display: "flex", gap: 4, marginTop: 10, flexWrap: "wrap" }}>
              {[["real","📍 Mobil GPS"],["manual","✏️ Skriv sted"],["demo","🗺 Demo"]].map(([mode, label]) => (
                <button key={mode} onClick={() => setGpsMode(mode)} style={{
                  background: gpsMode === mode ? "#eff6ff" : "none",
                  border: `1px solid ${gpsMode === mode ? "#93c5fd" : "#e2e4ec"}`,
                  borderRadius: 8, color: gpsMode === mode ? "#1d4ed8" : "#94a3b8",
                  fontSize: 10, padding: "4px 10px", cursor: "pointer",
                  fontFamily: "'JetBrains Mono',monospace"
                }}>{label}</button>
              ))}
            </div>
          )}

          {/* Manual location input (before start) */}
          {!running && gpsMode === "manual" && (
            <div style={{ marginTop: 10 }}>
              <input type="text" value={manualLocation} onChange={e => setManualLocation(e.target.value)}
                placeholder="F.eks. 'mellem Firenze og Roma på Frecciarossa'"
                style={{ width: "100%", padding: "10px 14px", background: "#fefce8", border: "1px solid #fcd34d", borderRadius: 10, fontFamily: "'Lora',serif", fontSize: 13, fontStyle: "italic", color: "#374151", outline: "none" }}
              />
              <p style={{ fontSize: 10, color: "#94a3b8", marginTop: 4, fontFamily: "'JetBrains Mono',monospace" }}>
                Skriv præcist hvor du er — kammerat fortæller om det sted
              </p>
            </div>
          )}

          {/* Controls */}
          <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={handleStartStop} style={{
              background: running ? "#fffbeb" : "#f0faf4",
              border: `1px solid ${running ? "#fcd34d" : "#bbf0d0"}`,
              borderRadius: 20, color: running ? "#92400e" : "#15803d",
              fontSize: 12, padding: "5px 16px", cursor: "pointer",
              fontFamily: "'JetBrains Mono',monospace", fontWeight: 500,
            }}>
              {running ? "⏸ Stop rejse" : "▶ Start rejse"}
            </button>

            {latestText && !speaking && !paused && (
              <button onClick={handleSpeakStart} style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, color: "#1d4ed8", fontSize: 12, padding: "5px 12px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>🔊 Oplæs</button>
            )}
            {speaking && !paused && (
              <button onClick={handlePause} style={{ background: "#fffbeb", border: "1px solid #fcd34d", borderRadius: 8, color: "#92400e", fontSize: 12, padding: "5px 12px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>⏸ Pause</button>
            )}
            {paused && (
              <button onClick={handleResume} style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 8, color: "#15803d", fontSize: 12, padding: "5px 12px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>▶ Fortsæt</button>
            )}
            {(speaking || paused) && (
              <button onClick={handleStop} style={{ background: "none", border: "1px solid #e2e8f0", borderRadius: 8, color: "#94a3b8", fontSize: 12, padding: "5px 12px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>⏹</button>
            )}
          </div>

        </div>
      </div>

      {/* ── CONTENT ─────────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "0 16px 40px" }}>
        <div style={{ paddingTop: 20, display: "flex", flexDirection: "column", gap: 2 }}>

          {messages.map((m, i) => {
            if (m.role === "assistant" && !m.isAnswer) return null;
            return (
              <div key={i} className="msg" style={{ marginBottom: 14 }}>
                {m.role === "assistant" ? (
                  <div>
                    {m.label && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 5 }}>
                        <div style={{ width: 4, height: 4, borderRadius: "50%", background: "#16a34a55" }} />
                        <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono',monospace", color: "#94a3b8", letterSpacing: 1.5 }}>{m.label}</span>
                      </div>
                    )}
                    <div style={{ background: "#f8f9fc", border: "1px solid #e8eaf0", borderLeft: "2px solid #d4aa40", borderRadius: "4px 12px 12px 12px", padding: "12px 14px" }}>
                      <p style={{ fontFamily: "'Lora',serif", fontStyle: "italic", color: "#374151", fontSize: 13.5, lineHeight: 1.85, margin: 0 }}>{m.content}</p>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <div style={{ maxWidth: "80%", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px 4px 12px 12px", padding: "10px 14px" }}>
                      <p style={{ fontFamily: "'Lora',serif", fontSize: 13.5, lineHeight: 1.8, color: "#1e40af", margin: 0 }}>{m.content}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {questionLoading && (
            <div style={{ display: "flex", gap: 5, alignItems: "center", padding: "6px 0 16px" }}>
              {[0, 1, 2].map(i => <div key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: "#d4aa40", animation: `bounce 1s ${i * 0.2}s infinite` }} />)}
            </div>
          )}

          <div ref={chatEndRef} />

          {/* Q&A input */}
          <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #e8eaf0" }}>
            <div style={{ fontSize: 9, letterSpacing: 3, color: "#c4a840", fontFamily: "'JetBrains Mono',monospace", textTransform: "uppercase", marginBottom: 12, textAlign: "center" }}>
              ✦ STIL ET SPØRGSMÅL
            </div>
            <div style={{ background: "#f8f9fc", border: "1px solid #e2e4ec", borderRadius: 14, padding: "12px 14px" }}>
              <textarea id="q-input" value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendQuestion(); } }}
                placeholder="Spørg om hvad du vil..."
                rows={2}
                style={{ width: "100%", background: "none", border: "none", color: "#374151", fontFamily: "'Lora',serif", fontSize: 14, fontStyle: "italic", outline: "none", lineHeight: 1.7, maxHeight: 120, overflowY: "auto", display: "block" }}
                onInput={e => { e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px"; }}
              />
              <div style={{ marginTop: 12 }}>
                <button onClick={sendQuestion} disabled={!input.trim() || questionLoading} style={{
                  width: "100%",
                  background: !input.trim() || questionLoading ? "#e2e4ec" : "linear-gradient(135deg,#b8922a,#e8c97e)",
                  border: "none", borderRadius: 12,
                  color: !input.trim() || questionLoading ? "#94a3b8" : "#3a2400",
                  padding: "12px 20px",
                  cursor: !input.trim() || questionLoading ? "not-allowed" : "pointer",
                  fontFamily: "'Playfair Display',serif", fontSize: 15, fontWeight: 600,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  boxShadow: !input.trim() || questionLoading ? "none" : "0 2px 12px rgba(184,146,42,0.3)",
                  transition: "all .2s",
                }}>
                  {questionLoading
                    ? <><div style={{ width: 13, height: 13, border: "2px solid #94a3b8", borderTopColor: "#475569", borderRadius: "50%", animation: "spin .7s linear infinite" }} /> Tænker...</>
                    : "Send spørgsmål →"}
                </button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
