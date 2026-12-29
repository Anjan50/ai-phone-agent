import { reason } from "./backend";
import type { Business } from "./types";

/** Phone audio (mu-law, 8 kHz) to sound the browser can play. */
function decode(bytes: Uint8Array, out: Float32Array) {
  bytes.forEach((raw, i) => {
    const b = ~raw & 255;
    const v = ((((b & 15) << 3) + 132) << ((b >> 4) & 7)) - 132;
    out[i] = (b & 128 ? -v : v) / 32768;
  });
}

export interface VoiceCall { hangUp: () => void }

/**
 * A spoken test call with the owner's own assistant, over this computer's microphone and speakers.
 * Audio goes only to this app's own backend. Rejects with words for the owner when it can't start.
 */
export async function startVoiceCall(business: Business, on: { call: (id: string) => void; end: (error: string) => void }): Promise<VoiceCall> {
  let mic: MediaStream;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    throw new Error("Allow the microphone for this page, then try again.");
  }
  const audio = new AudioContext({ sampleRate: 8000 });
  let queued = 0;
  const playing = new Set<AudioBufferSourceNode>();
  const close = () => {
    mic.getTracks().forEach((t) => t.stop());
    if (audio.state !== "closed") setTimeout(() => void audio.close(), Math.max(0, queued - audio.currentTime) * 1000); // let the goodbye finish
  };
  try {
    await audio.audioWorklet.addModule("/mic.js");
  } catch (e) {
    close();
    throw new Error(reason(e));
  }

  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/test-calls/talk?business=${encodeURIComponent(business.id)}`);
  ws.binaryType = "arraybuffer";
  const node = new AudioWorkletNode(audio, "mic", { numberOfOutputs: 0 });
  audio.createMediaStreamSource(mic).connect(node);
  node.port.onmessage = (m: MessageEvent<Uint8Array<ArrayBuffer>>) => { if (ws.readyState === WebSocket.OPEN) ws.send(m.data); };

  const play = (bytes: Uint8Array) => {
    if (!bytes.length || audio.state === "closed") return;
    const buffer = audio.createBuffer(1, bytes.length, 8000);
    decode(bytes, buffer.getChannelData(0));
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    queued = Math.max(queued, audio.currentTime + 0.05);
    source.start(queued);
    queued += buffer.duration;
    playing.add(source);
    source.onended = () => playing.delete(source);
  };
  const hush = () => {
    playing.forEach((s) => s.stop());
    playing.clear();
    queued = 0;
  };

  let started = false, error = "";
  ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
    if (typeof e.data !== "string") return play(new Uint8Array(e.data));
    const m = JSON.parse(e.data) as { call?: string; clear?: boolean; end?: string; error?: string };
    if (m.call) {
      started = true;
      on.call(m.call);
    } else if (m.clear) hush();
    else if (m.end !== undefined) error = m.error ?? "";
  };
  ws.onclose = () => {
    close();
    on.end(error || (started ? "" : "The call couldn't connect. Check your connection and try again."));
  };
  return { hangUp: () => { hush(); ws.close(); } };
}
