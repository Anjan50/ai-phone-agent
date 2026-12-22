const $ = id => document.getElementById(id);
let ws, lines = new Map(), spoken = "";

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

$("setup").onsubmit = e => {
  e.preventDefault();
  $("log").replaceChildren(); lines.clear(); spoken = "";
  const q = new URLSearchParams({business: $("biz").value, caller: $("from").value});
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/simulator/ws?${q}`);
  $("go").disabled = true; $("talk").hidden = false; $("text").focus();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.end) {
      if (m.error) show("problem", "Technical problem", m.error);
      const a = document.createElement("a");
      a.href = "/calls/" + m.end; a.textContent = "Call ended. See the transcript, summary and cost";
      $("log").append(a);
      return;
    }
    const key = m.role + m.t;
    show(m.role, {caller: "Caller", agent: "Assistant", tool: "System"}[m.role], m.text, key);
    aloud(m, key);
  };
  ws.onclose = () => { $("go").disabled = false; $("talk").hidden = true; };
};
$("talk").onsubmit = e => {
  e.preventDefault();
  if ($("text").value.trim() && ws.readyState === 1) ws.send($("text").value);
  $("text").value = "";
};
$("bye").onclick = () => ws.close();
