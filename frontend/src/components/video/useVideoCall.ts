/**
 * components/video/useVideoCall.ts - the VIDEO CALL ENGINE (WebRTC), as a React hook.
 *
 * WebRTC lets two browsers send video/audio DIRECTLY to each other (peer-to-peer, encrypted).
 * To connect, they first exchange three kinds of small messages through our server
 * (POST /video/:id/signal -> the other person's live event stream):
 *   1. "ready"  - I have joined. The doctor then starts the connection:
 *   2. "offer" (doctor) / "answer" (patient) - each side describes its media (SDP),
 *   3. "ice"    - possible network routes (IP address + port) found by each browser.
 * After that, video and audio flow browser-to-browser; our server only passed the messages.
 *
 * Rules that keep it simple and robust:
 * - The DOCTOR always makes the offer, so the two sides never offer at the same time.
 * - Every offer has a number (`gen`); messages of an older offer are ignored. If someone reloads
 *   the page, they send "ready" again and a fresh connection (higher gen) replaces the old one.
 * - Incoming messages are handled one after another (a promise queue), because each step must
 *   finish before the next (e.g. the offer must be applied before its network candidates).
 * - Screen sharing swaps the outgoing camera track for the screen track (replaceTrack), so no
 *   new negotiation is needed.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { api, baseURL, getStoredToken } from "../../api/client";
import type { CallSignal, VideoSession } from "../../api/types";
import { useSignal } from "../../context/RealtimeContext";

export type CallStatus = "lobby" | "waiting" | "connecting" | "connected" | "reconnecting" | "ended";

/** Mic / camera / screen-share state of one side (shown as icons to the other side). */
export interface MediaState {
  audio: boolean;
  video: boolean;
  screen: boolean;
}

/** Result of asking for camera + microphone. */
type MediaProblem = "blocked" | "no-device" | null;

/** One chat message in the call. `image` is a photo as a data URL (already resized). */
export interface ChatMessage {
  id: string;
  mine: boolean;
  name: string;
  text?: string;
  image?: string;
  at: number;
}

/**
 * Turns a chosen photo into a small JPEG (longest side max 1280 px) so it is sent quickly and
 * stays under the server's size limit. Works for photos taken with the phone camera too.
 */
export async function resizePhoto(file: File, maxSide = 1280): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo (JPEG, PNG or WebP).");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot prepare the photo.");
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background in JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let url = canvas.toDataURL("image/jpeg", quality);
  while (url.length > 1_400_000 && quality > 0.4) {
    quality -= 0.1;
    url = canvas.toDataURL("image/jpeg", quality);
  }
  return url;
}

export function useVideoCall(session: VideoSession | null) {
  const isDoctor = session?.role === "doctor";

  // --- things the screen shows
  const [status, setStatus] = useState<CallStatus>("lobby");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null); // camera + mic
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null); // while sharing
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [media, setMedia] = useState<MediaState>({ audio: true, video: true, screen: false });
  const [peerMedia, setPeerMedia] = useState<MediaState>({ audio: true, video: true, screen: false });
  const [peerPresent, setPeerPresent] = useState(false);
  const [mediaProblem, setMediaProblem] = useState<MediaProblem>(null);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  // Which camera is used (front = "user", back = "environment") and whether there is a second one.
  const [facing, setFacing] = useState<"user" | "environment">("user");
  // Chat during the call (text and photos). Kept only in this page - never stored on the server.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);

  // --- connection internals (refs: they change without re-rendering)
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const genRef = useRef(0);
  const pendingIce = useRef<{ gen: number; candidate: RTCIceCandidateInit }[]>([]);
  const joinedRef = useRef(false);
  const localRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const mediaRef = useRef(media);
  mediaRef.current = media;
  const queue = useRef<Promise<void>>(Promise.resolve());

  const id = session?.appointmentId;
  const idRef = useRef(id);
  idRef.current = id;

  /** Sends one signaling message to the other participant (errors are ignored on purpose). */
  const send = useCallback(
    (type: CallSignal["type"], data?: unknown) => {
      if (!id) return;
      api.post(`/video/${id}/signal`, { type, data }).catch(() => {});
    },
    [id]
  );

  /**
   * Turns on camera + microphone for the preview. If the camera is missing or busy, it tries
   * the microphone alone; if everything is blocked, the user can still join and see/hear the
   * other person.
   */
  const startMedia = useCallback(async () => {
    const attempts: MediaStreamConstraints[] = [
      {
        // HD front camera at up to 30 fps. "ideal" values never fail - a weaker camera simply
        // gives its best resolution.
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      },
      { video: false, audio: true },
    ];
    let lastError: unknown = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        localRef.current?.getTracks().forEach((t) => t.stop());
        localRef.current = stream;
        setLocalStream(stream);
        setMedia({ audio: stream.getAudioTracks().length > 0, video: stream.getVideoTracks().length > 0, screen: false });
        setMediaProblem(constraints.video ? null : "no-device");
        // Show the "switch camera" button only on devices with more than one camera (phones).
        if (stream.getVideoTracks().length) {
          navigator.mediaDevices
            .enumerateDevices()
            .then((list) => setCanSwitchCamera(list.filter((d) => d.kind === "videoinput").length > 1))
            .catch(() => setCanSwitchCamera(false));
        }
        return;
      } catch (err) {
        lastError = err;
        // "Blocked" by the user: trying again with audio only would be blocked too.
        if ((err as DOMException).name === "NotAllowedError") break;
      }
    }
    setMediaProblem((lastError as DOMException)?.name === "NotAllowedError" ? "blocked" : "no-device");
    setMedia({ audio: false, video: false, screen: false });
  }, []);

  /** The video track we send: the screen while sharing, otherwise the camera. */
  function outgoingVideo(): MediaStreamTrack | null {
    return screenTrackRef.current ?? localRef.current?.getVideoTracks()[0] ?? null;
  }

  /** Closes the current connection (if any) and clears the other person's video. */
  function closePeer() {
    pcRef.current?.close();
    pcRef.current = null;
    setRemoteStream(null);
  }

  /** Creates a new RTCPeerConnection with all event handlers for connection number `gen`. */
  function createPeer(gen: number): RTCPeerConnection {
    closePeer();
    const pc = new RTCPeerConnection({ iceServers: session!.iceServers });
    pcRef.current = pc;
    const remote = new MediaStream();

    // Each incoming track (audio, video) is added to one stream for the <video> element.
    pc.ontrack = (event) => {
      remote.addTrack(event.track);
      setRemoteStream(new MediaStream(remote.getTracks()));
    };
    // Send every network route found to the other side.
    pc.onicecandidate = (event) => {
      if (event.candidate) send("ice", { gen, candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pcRef.current !== pc) return; // an older connection - ignore
      switch (pc.connectionState) {
        case "connected":
          setStatus("connected");
          setConnectedAt((t) => t ?? Date.now());
          send("media", mediaRef.current); // so the other side shows our mic/camera icons
          break;
        case "disconnected":
          // Often a short network hiccup; WebRTC usually recovers by itself.
          setStatus("reconnecting");
          break;
        case "failed":
          // Lost for good: start over. Sending "ready" makes both sides set up a new connection.
          closePeer();
          setStatus("reconnecting");
          send("ready");
          break;
      }
    };
    return pc;
  }

  /** Adds our microphone and (camera or screen) to a connection we are offering. */
  function addLocalTracks(pc: RTCPeerConnection) {
    const stream = localRef.current ?? new MediaStream();
    const audio = stream.getAudioTracks()[0];
    const video = outgoingVideo();
    // addTransceiver with a kind (no track) still creates the channel, so we can receive video
    // and later start screen sharing even without a camera.
    pc.addTransceiver(audio ?? "audio", { direction: "sendrecv", streams: [stream] });
    pc.addTransceiver(video ?? "video", { direction: "sendrecv", streams: [stream] });
  }

  /**
   * Video quality: aims for 720p at 30 fps (up to 2.5 Mbps). When the network is weak (mobile
   * data), WebRTC adapts by lowering both resolution (towards 360p-480p) and frame rate, so the
   * call keeps running smoothly instead of freezing.
   */
  async function tuneVideoSender(pc: RTCPeerConnection) {
    const sender = pc.getSenders().find((s) => s.track?.kind === "video");
    if (!sender) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      params.encodings[0].maxBitrate = 2_500_000;
      params.encodings[0].maxFramerate = 30;
      params.degradationPreference = "balanced";
      await sender.setParameters(params);
    } catch {
      /* some browsers do not allow every setting - the call still works with defaults */
    }
  }

  /** Applies network candidates that arrived before the offer/answer they belong to. */
  async function flushIce(pc: RTCPeerConnection, gen: number) {
    const ready = pendingIce.current.filter((p) => p.gen === gen);
    pendingIce.current = pendingIce.current.filter((p) => p.gen > gen);
    for (const p of ready) await pc.addIceCandidate(p.candidate).catch(() => {});
  }

  /** DOCTOR: starts a fresh connection by sending an offer. */
  async function makeOffer() {
    const gen = ++genRef.current;
    const pc = createPeer(gen);
    addLocalTracks(pc);
    setStatus("connecting");
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await tuneVideoSender(pc);
    send("offer", { gen, sdp: pc.localDescription });
  }

  /** Handles one message from the other participant. */
  async function handle(signal: CallSignal) {
    const data = (signal.data ?? {}) as {
      gen?: number;
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
      reply?: boolean;
    } & Partial<MediaState>;

    switch (signal.type) {
      case "hello":
        // Someone opened the lobby: if we are already in the call, say so.
        if (joinedRef.current) send("ready", { reply: true });
        return;
      case "ready": {
        setPeerPresent(true);
        if (!joinedRef.current) return; // still in the lobby: just show "already in the call"
        // Answer someone's "ready" once, so a person who joined later learns we are here too.
        if (!data.reply) send("ready", { reply: true });
        if (isDoctor) await makeOffer();
        else setStatus((s) => (s === "connected" ? s : "connecting"));
        return;
      }
      case "offer": {
        if (isDoctor || !joinedRef.current || !data.sdp || data.gen === undefined) return;
        setPeerPresent(true);
        genRef.current = data.gen;
        const pc = createPeer(data.gen);
        await pc.setRemoteDescription(data.sdp);
        // Attach our mic/camera to the channels the doctor's offer created.
        const stream = localRef.current ?? new MediaStream();
        for (const t of pc.getTransceivers()) {
          const kind = t.receiver.track.kind;
          const track = kind === "audio" ? stream.getAudioTracks()[0] : outgoingVideo();
          if (track) await t.sender.replaceTrack(track);
          t.direction = "sendrecv";
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await tuneVideoSender(pc);
        send("answer", { gen: data.gen, sdp: pc.localDescription });
        setStatus((s) => (s === "connected" ? s : "connecting"));
        await flushIce(pc, data.gen);
        return;
      }
      case "answer": {
        const pc = pcRef.current;
        if (!isDoctor || !pc || !data.sdp || data.gen !== genRef.current) return;
        if (pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(data.sdp);
        await flushIce(pc, data.gen);
        return;
      }
      case "ice": {
        if (!data.candidate || data.gen === undefined) return;
        const pc = pcRef.current;
        if (pc && data.gen === genRef.current && pc.remoteDescription) {
          await pc.addIceCandidate(data.candidate).catch(() => {});
        } else if (data.gen >= genRef.current) {
          pendingIce.current.push({ gen: data.gen, candidate: data.candidate });
        }
        return;
      }
      case "media":
        setPeerMedia({ audio: !!data.audio, video: !!data.video, screen: !!data.screen });
        return;
      case "chat": {
        const m = (signal.data ?? {}) as { id?: unknown; text?: unknown; image?: unknown };
        const text = typeof m.text === "string" ? m.text : undefined;
        const image = typeof m.image === "string" && m.image.startsWith("data:image/") ? m.image : undefined;
        if (!text && !image) return;
        const msgId = typeof m.id === "string" ? m.id : `${Date.now()}`;
        setMessages((list) =>
          list.some((x) => x.id === msgId) ? list : [...list, { id: msgId, mine: false, name: signal.fromName, text, image, at: Date.now() }]
        );
        return;
      }
      case "leave":
        setPeerPresent(false);
        setPeerMedia({ audio: true, video: true, screen: false });
        if (joinedRef.current) {
          closePeer();
          setStatus("waiting");
        }
        return;
    }
  }

  // Messages for THIS consultation are processed strictly one after another.
  useSignal((signal) => {
    if (!id || signal.appointmentId !== id) return;
    queue.current = queue.current.then(() => handle(signal)).catch(() => {});
  });

  // In the lobby, ask whether the other person is already in the call (shown as "already in
  // the call"). Sent again whenever the call becomes joinable.
  useEffect(() => {
    if (session?.canJoin && !joinedRef.current) send("hello");
  }, [session?.canJoin, send]);

  /** Enters the call: tells the other side we are here (the doctor then sends the offer). */
  const join = useCallback(() => {
    joinedRef.current = true;
    setStatus("waiting");
    send("ready");
  }, [send]);

  /** Tells the other side we left, closes the connection and turns camera/mic/screen off. */
  function release() {
    const id = idRef.current;
    if (id && joinedRef.current) {
      // keepalive lets the message go out even while the page is closing.
      fetch(`${baseURL}/video/${id}/signal`, {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` },
        body: JSON.stringify({ type: "leave" }),
      }).catch(() => {});
    }
    joinedRef.current = false;
    closePeer();
    screenTrackRef.current?.stop();
    screenTrackRef.current = null;
    setScreenStream(null);
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocalStream(null);
  }
  const releaseRef = useRef(release);
  releaseRef.current = release;

  /** The "End call" button. */
  const leave = useCallback(() => {
    releaseRef.current();
    setStatus("ended");
  }, []);

  /** Sends our new mic/camera/screen state to the other side. */
  function updateMedia(next: MediaState) {
    setMedia(next);
    if (joinedRef.current) send("media", next);
  }

  /** Mutes/unmutes: the track keeps running but sends silence while disabled. */
  function toggleMic() {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    updateMedia({ ...mediaRef.current, audio: track.enabled });
  }

  /** Camera on/off: a disabled video track sends black frames; the other side shows an avatar. */
  function toggleCamera() {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    updateMedia({ ...mediaRef.current, video: track.enabled });
  }

  /**
   * Sends a chat message (text and/or one photo) to the other person. The message is passed on
   * by the server's live channel - not stored. Returns false if it could not be sent.
   */
  async function sendChat(text: string, image?: string): Promise<boolean> {
    const clean = text.trim();
    if ((!clean && !image) || !idRef.current) return false;
    const msgId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await api.post(`/video/${idRef.current}/signal`, {
        type: "chat",
        data: { id: msgId, ...(clean ? { text: clean } : {}), ...(image ? { image } : {}) },
      });
      setMessages((list) => [...list, { id: msgId, mine: true, name: "You", text: clean || undefined, image, at: Date.now() }]);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Switches between the front and the back camera (phones). Most phones can open only one
   * camera at a time, so the current one is stopped first. If the other camera cannot be opened,
   * the previous camera is opened again so the call keeps its video.
   */
  async function switchCamera() {
    const stream = localRef.current;
    const old = stream?.getVideoTracks()[0];
    if (!stream || !old) return;
    const next: "user" | "environment" = facing === "user" ? "environment" : "user";
    const wasOn = old.enabled;
    const quality = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
    const oldDevice = old.getSettings().deviceId;
    old.stop();

    let fresh: MediaStream | null = null;
    let nowFacing = next;
    try {
      fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: next }, ...quality } });
    } catch {
      // No "back"/"front" label (e.g. two webcams on a laptop): use the next camera in the list.
      try {
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        const other = cams.find((d) => d.deviceId !== oldDevice);
        if (other) fresh = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: other.deviceId }, ...quality } });
      } catch {
        fresh = null;
      }
      if (!fresh) {
        nowFacing = facing;
        try {
          fresh = await navigator.mediaDevices.getUserMedia({ video: oldDevice ? { deviceId: { exact: oldDevice }, ...quality } : quality });
        } catch {
          updateMedia({ ...mediaRef.current, video: false });
          return;
        }
      }
    }
    const track = fresh.getVideoTracks()[0];
    track.enabled = wasOn;
    const updated = new MediaStream([...stream.getAudioTracks(), track]);
    localRef.current = updated;
    setLocalStream(updated);
    setFacing(nowFacing);
    // While sharing the screen, the screen stays on; the new camera is used after sharing stops.
    if (!screenTrackRef.current) await sendVideoTrack(track);
  }

  /** Replaces the video we send (camera <-> screen) on the open connection. */
  async function sendVideoTrack(track: MediaStreamTrack | null) {
    const pc = pcRef.current;
    const transceiver = pc?.getTransceivers().find((t) => t.receiver.track.kind === "video");
    await transceiver?.sender.replaceTrack(track);
    if (pc) await tuneVideoSender(pc);
  }

  /** Starts sharing a screen, window or browser tab (the browser shows its picker). */
  async function startScreenShare() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      screenTrackRef.current = track;
      setScreenStream(stream);
      await sendVideoTrack(track);
      // The browser's own "Stop sharing" button ends the track.
      track.onended = () => void stopScreenShare();
      updateMedia({ ...mediaRef.current, screen: true });
    } catch {
      // The user closed the picker - nothing to do.
    }
  }

  /** Stops sharing and sends the camera again. */
  async function stopScreenShare() {
    const track = screenTrackRef.current;
    if (!track) return;
    screenTrackRef.current = null;
    track.onended = null;
    track.stop();
    setScreenStream(null);
    await sendVideoTrack(localRef.current?.getVideoTracks()[0] ?? null);
    updateMedia({ ...mediaRef.current, screen: false });
  }

  // Leaving the page (another menu item, back button, closing the tab) leaves the call cleanly
  // and switches the camera off.
  useEffect(() => {
    const onHide = () => releaseRef.current();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      releaseRef.current();
    };
  }, []);

  return {
    status,
    localStream,
    screenStream,
    remoteStream,
    media,
    peerMedia,
    peerPresent,
    mediaProblem,
    connectedAt,
    canShareScreen: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia,
    canSwitchCamera,
    facing,
    switchCamera,
    messages,
    sendChat,
    startMedia,
    join,
    leave,
    toggleMic,
    toggleCamera,
    startScreenShare,
    stopScreenShare,
  };
}
