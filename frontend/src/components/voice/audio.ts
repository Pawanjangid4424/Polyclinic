/**
 * components/voice/audio.ts - MICROPHONE CAPTURE and VOICE PLAYBACK for the voice assistant.
 *
 * Gemini Live expects raw 16-bit PCM audio at 16,000 samples/second from the microphone, and
 * sends back raw 16-bit PCM at 24,000 samples/second. Browsers record at 44.1/48 kHz, so:
 * - MicCapture runs a tiny AudioWorklet (code that runs on the audio thread) which averages the
 *   recorded samples down to 16 kHz, converts them to 16-bit integers and sends ~100 ms chunks.
 * - VoicePlayer queues the received chunks back to back so speech plays without gaps, and can
 *   stop instantly when the patient interrupts ("barge-in").
 * Both expose a 0-1 loudness level, used to animate the orb on screen.
 */

/** Audio-thread code: downsample to 16 kHz, convert to Int16, post 100 ms chunks. */
const WORKLET = `
class PcmDownsampler extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.acc = 0; this.n = 0; this.buf = new Int16Array(1600); this.len = 0; this.pos = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let peak = 0;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.n++; this.pos++;
      if (Math.abs(ch[i]) > peak) peak = Math.abs(ch[i]);
      if (this.pos >= this.ratio) {
        const s = Math.max(-1, Math.min(1, this.acc / this.n));
        this.buf[this.len++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        this.acc = 0; this.n = 0; this.pos -= this.ratio;
        if (this.len === this.buf.length) { this.port.postMessage({ pcm: this.buf.buffer, peak }, [this.buf.buffer]); this.buf = new Int16Array(1600); this.len = 0; peak = 0; }
      }
    }
    return true;
  }
}
registerProcessor("pcm-downsampler", PcmDownsampler);
`;

/** Int16 PCM bytes -> base64 text (the format the Live API takes). */
function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Records the microphone and calls onChunk(base64Pcm16k) about 10 times per second. */
export class MicCapture {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  level = 0;
  muted = false;

  async start(onChunk: (base64: string) => void) {
    // Echo cancellation stops the assistant from hearing its own voice from the speakers.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    this.ctx = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ctx, "pcm-downsampler");
    this.node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; peak: number }>) => {
      this.level = this.muted ? 0 : e.data.peak;
      if (!this.muted) onChunk(toBase64(e.data.pcm));
    };
    this.ctx.createMediaStreamSource(this.stream).connect(this.node);
  }

  stop() {
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
    this.node = null;
    this.level = 0;
  }
}

/** Plays the assistant's 24 kHz PCM chunks in order, without gaps. */
export class VoicePlayer {
  private ctx = new AudioContext({ sampleRate: 24000 });
  private analyser = this.ctx.createAnalyser();
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private data = new Uint8Array(256);

  constructor() {
    this.analyser.fftSize = 256;
    this.analyser.connect(this.ctx.destination);
  }

  /** Browsers start audio only after a user gesture; called from the "Start" click. */
  resume() {
    return this.ctx.resume();
  }

  /** Adds one base64 PCM chunk to the end of the queue. */
  play(base64: string) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    const buffer = this.ctx.createBuffer(1, pcm.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);
    // Schedule right after the previous chunk (or now, with a tiny safety delay).
    this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.03);
    source.start(this.nextTime);
    this.nextTime += buffer.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  /** True while speech is still playing. */
  get speaking() {
    return this.sources.size > 0;
  }

  /** Current loudness 0-1 of what is playing. */
  get level() {
    this.analyser.getByteTimeDomainData(this.data);
    let peak = 0;
    for (const v of this.data) peak = Math.max(peak, Math.abs(v - 128) / 128);
    return peak;
  }

  /** Stops everything immediately - the patient started talking over the assistant. */
  interrupt() {
    for (const s of this.sources) {
      try { s.stop(); } catch { /* already stopped */ }
    }
    this.sources.clear();
    this.nextTime = 0;
  }

  close() {
    this.interrupt();
    void this.ctx.close();
  }
}
