const $ = id => document.getElementById(id);
let ws, audio, mic, queued = 0, playing = new Set(), lines = new Map(), spoken = "";

function show(cls, who, text, key) {
  let el = key !== undefined && lines.get(key);
  if (!el) {
    el = document.createElement("div");
    el.className = "line " + cls;
    el.append(document.createElement("b"), document.createElement("p"));
    el.firstChild.textContent = who;
    $("log").append(el);
    if (key !== undefined) lines.set(key, el);
  }
  el.lastChild.textContent = text;
  el.scrollIntoView({block: "nearest"});
}

function aloud(m, key) {
  if (!$("voice").checked || !window.speechSynthesis) return;
  if (m.role === "caller" || m.interrupted) { speechSynthesis.cancel(); return; }
  if (m.role !== "agent") return;
  const before = spoken.key === key ? spoken.text : "";
  const u = new SpeechSynthesisUtterance(m.text.slice(before.length));
  u.lang = m.lang === "es" ? "es-US" : "en-US";
  speechSynthesis.speak(u);
  spoken = {key, text: m.text};
}

async function openMic() {
  mic = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
  audio = new AudioContext({sampleRate: 8000});
  await audio.audioWorklet.addModule("/static/mic.js");
  const node = new AudioWorkletNode(audio, "mic", {numberOfOutputs: 0});
  audio.createMediaStreamSource(mic).connect(node);
  node.port.onmessage = m => { if (ws && ws.readyState === 1) ws.send(m.data); };
  queued = 0;
}

function closeMic() {
  if (mic) mic.getTracks().forEach(t => t.stop());
  const ctx = audio; mic = audio = null;
  if (ctx) setTimeout(() => ctx.close(), Math.max(0, queued - ctx.currentTime) * 1000);  // let the goodbye finish
}

function play(bytes) {
  if (!audio || !bytes.length) return;
  const buf = audio.createBuffer(1, bytes.length, 8000), out = buf.getChannelData(0);
  bytes.forEach((b, i) => {
    b = ~b & 255;
    const v = ((b & 15) * 8 + 132 << (b >> 4 & 7)) - 132;
    out[i] = (b & 128 ? -v : v) / 32768;
  });
  const src = audio.createBufferSource();
  src.buffer = buf; src.connect(audio.destination);
  queued = Math.max(queued, audio.currentTime + 0.05);
  src.start(queued); queued += buf.duration;
  playing.add(src); src.onended = () => playing.delete(src);
}

function hush() {
  playing.forEach(s => s.stop());
  playing.clear(); queued = 0;
}

$("setup").onsubmit = async e => {
  e.preventDefault();
  const speak = $("mic") && $("mic").checked;
  $("go").disabled = true;
  $("log").replaceChildren(); lines.clear(); spoken = "";
  const q = new URLSearchParams({business: $("biz").value, caller: $("from").value, voice: speak ? 1 : 0});
  if (speak) {
    try { await openMic(); } catch (err) {
      show("problem", "Microphone", "Allow the microphone for this page, then try again. (" + err.name + ")");
      closeMic(); $("go").disabled = false; return;
    }
  }
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/simulator/ws?${q}`);
  ws.binaryType = "arraybuffer";
  $("talk").hidden = false; $("text").hidden = $("say").hidden = speak; $("listening").hidden = !speak;
  if (!speak) $("text").focus();
  ws.onmessage = ev => {
    if (typeof ev.data !== "string") { play(new Uint8Array(ev.data)); return; }
    const m = JSON.parse(ev.data);
    if (m.clear) { hush(); return; }
    if (m.end) {
      if (m.error) show("problem", "Technical problem", m.error);
      const a = document.createElement("a");
      a.href = "/calls/" + m.end; a.textContent = "Call ended. See the transcript, summary and cost";
      $("log").append(a);
      return;
    }
    const key = m.role + m.t;
    show(m.role, {caller: "Caller", agent: "Assistant", tool: "System"}[m.role], m.text, key);
    if (!speak) aloud(m, key);
  };
  ws.onclose = () => { closeMic(); $("go").disabled = false; $("talk").hidden = true; };
};
$("talk").onsubmit = e => {
  e.preventDefault();
  if ($("text").value.trim() && ws.readyState === 1) ws.send($("text").value);
  $("text").value = "";
};
$("bye").onclick = () => { hush(); ws.close(); };
