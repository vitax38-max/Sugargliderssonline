import type { MediaConnection } from 'peerjs';
import type { PeerRoomClient } from '../net/peerRoom.ts';
import type { VoiceChannel } from '../types.ts';

interface PeerAudio {
  call: MediaConnection;
  source: MediaStreamAudioSourceNode | null;
  panner: PannerNode;
  gain: GainNode;
  audioEl: HTMLAudioElement;
}

export class SpatialVoiceManager {
  private ctx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private analyserBuf = new Uint8Array(64);
  private peers = new Map<string, PeerAudio>();
  private room: PeerRoomClient | null = null;
  private detachCallListener: (() => void) | null = null;
  private channel: VoiceChannel = 'off';
  private muted = true;
  private masterVolume = 0.85;
  private lastSpeaking = false;
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  attachPeerRoom(room: PeerRoomClient) {
    this.detachCallListener?.();
    this.room = room;

    this.detachCallListener = room.onIncomingCall((call) => {
      if (this.channel === 'off' || !this.localStream) {
        // Decline silently if voice is off on this device
        try {
          call.close();
        } catch {
          // ignore
        }
        return;
      }
      try {
        call.answer(this.localStream);
        this.bindCall(call);
      } catch (err) {
        console.warn('No se pudo responder la llamada de voz PeerJS:', err);
      }
    });

    room.on('player_left', (peerId) => {
      if (typeof peerId === 'string') {
        this.removePeer(peerId);
      }
    });

    room.on('players_update', (list) => {
      if (this.channel === 'off' || !this.localStream || !Array.isArray(list)) return;
      const myId = room.id;
      list.forEach((p: { id?: string }) => {
        if (p?.id && p.id !== myId && !this.peers.has(p.id)) {
          // Tie-break so both peers don't spam simultaneous calls when joining
          if (!myId || myId < p.id) {
            this.callPeer(p.id);
          }
        }
      });
    });
  }

  async setChannel(channel: VoiceChannel, peerIds: string[]): Promise<{ ok: boolean; error?: string }> {
    this.channel = channel;
    if (channel === 'off') {
      this.muted = true;
      this.stopMic();
      this.closeAllPeers();
      this.room?.emit('voice_state', { channel: 'off', speaking: false });
      return { ok: true };
    }

    const mic = await this.ensureMic();
    if (!mic.ok) {
      this.channel = 'off';
      return mic;
    }

    this.ensureContext();
    this.muted = false;
    this.applyMuteState();
    this.updatePeerRouting();
    this.room?.emit('voice_state', { channel, speaking: false });

    const targets = peerIds.length > 0 ? peerIds : (this.room?.getConnectedPeerIds() ?? []);
    for (const id of targets) {
      if (id !== this.room?.id && !this.peers.has(id)) {
        this.callPeer(id);
      }
    }
    return { ok: true };
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMuteState();
    if (muted && this.lastSpeaking) {
      this.lastSpeaking = false;
      this.onSpeakingChange?.(false);
      this.room?.emit('voice_state', { channel: this.channel, speaking: false });
    }
  }

  setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.peers.forEach((p) => {
      p.gain.gain.value = this.masterVolume;
    });
  }

  getState() {
    return {
      channel: this.channel,
      muted: this.muted,
      volume: this.masterVolume,
      connectedVoicePeers: this.peers.size,
    };
  }

  private applyMuteState() {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !this.muted;
    });
  }

  private async ensureMic(): Promise<{ ok: boolean; error?: string }> {
    if (this.localStream) return { ok: true };
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Tu navegador no soporta acceso al micrófono.' };
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      const ctx = this.ensureContext();
      const src = ctx.createMediaStreamSource(this.localStream);
      this.localAnalyser = ctx.createAnalyser();
      this.localAnalyser.fftSize = 128;
      src.connect(this.localAnalyser);
      this.applyMuteState();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Permiso de micrófono denegado. Puedes seguir usando el chat de texto.' };
    }
  }

  private stopMic() {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.localAnalyser = null;
  }

  private callPeer(remotePeerId: string) {
    const peer = this.room?.getPeer();
    if (!peer || !this.localStream || this.peers.has(remotePeerId)) return;
    try {
      const call = peer.call(remotePeerId, this.localStream);
      if (call) this.bindCall(call);
    } catch (err) {
      console.warn('Error iniciando llamada de voz PeerJS:', err);
    }
  }

  private bindCall(call: MediaConnection) {
    const peerId = call.peer;
    if (this.peers.has(peerId)) {
      this.removePeer(peerId);
    }

    const ctx = this.ensureContext();
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 4.5;
    panner.maxDistance = 36;
    panner.rolloffFactor = 1.45;
    const gain = ctx.createGain();
    gain.gain.value = this.masterVolume;

    panner.connect(gain);
    gain.connect(ctx.destination);

    // Hidden muted audio element required by mobile/Chromium to pump WebRTC audio into Web Audio graph
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.muted = true;
    audioEl.setAttribute('playsinline', 'true');

    const entry: PeerAudio = { call, source: null, panner, gain, audioEl };
    this.peers.set(peerId, entry);

    call.on('stream', (remoteStream) => {
      audioEl.srcObject = remoteStream;
      audioEl.play().catch(() => {});
      if (entry.source) entry.source.disconnect();
      entry.source = ctx.createMediaStreamSource(remoteStream);
      entry.source.connect(this.channel === 'proximity' ? entry.panner : entry.gain);
    });

    call.on('close', () => {
      this.removePeer(peerId);
    });

    call.on('error', () => {
      this.removePeer(peerId);
    });
  }

  private updatePeerRouting() {
    this.peers.forEach((peer) => {
      if (!peer.source) return;
      peer.source.disconnect();
      peer.source.connect(this.channel === 'proximity' ? peer.panner : peer.gain);
    });
  }

  updateSpatialPositions(
    listenerPos: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
    peerPositions: Map<string, { x: number; y: number; z: number; sameBiome: boolean }>,
  ) {
    if (this.channel === 'off') return;
    if (this.ctx) {
      const l = this.ctx.listener;
      if (l.positionX) {
        l.positionX.value = listenerPos.x;
        l.positionY.value = listenerPos.y;
        l.positionZ.value = listenerPos.z;
        l.forwardX.value = forward.x;
        l.forwardY.value = forward.y;
        l.forwardZ.value = forward.z;
        l.upX.value = 0;
        l.upY.value = 1;
        l.upZ.value = 0;
      }

      this.peers.forEach((peer, id) => {
        const pos = peerPositions.get(id);
        if (!pos) return;
        if (this.channel === 'proximity') {
          if (!pos.sameBiome) {
            peer.gain.gain.value = 0;
          } else {
            peer.gain.gain.value = this.masterVolume;
            peer.panner.positionX.value = pos.x;
            peer.panner.positionY.value = pos.y;
            peer.panner.positionZ.value = pos.z;
          }
        } else {
          peer.gain.gain.value = this.masterVolume;
        }
      });
    }

    // Local speaking activity detection
    if (this.localAnalyser && !this.muted) {
      this.localAnalyser.getByteFrequencyData(this.analyserBuf);
      let sum = 0;
      for (let i = 0; i < this.analyserBuf.length; i++) sum += this.analyserBuf[i];
      const avg = sum / this.analyserBuf.length;
      const speaking = avg > 22;
      if (speaking !== this.lastSpeaking) {
        this.lastSpeaking = speaking;
        this.onSpeakingChange?.(speaking);
        this.room?.emit('voice_state', { channel: this.channel, speaking });
      }
    }
  }

  private removePeer(id: string) {
    const peer = this.peers.get(id);
    if (!peer) return;
    try {
      peer.call.close();
    } catch {
      // ignore
    }
    peer.source?.disconnect();
    peer.panner.disconnect();
    peer.gain.disconnect();
    peer.audioEl.srcObject = null;
    this.peers.delete(id);
  }

  private closeAllPeers() {
    Array.from(this.peers.keys()).forEach((id) => this.removePeer(id));
  }

  dispose() {
    this.detachCallListener?.();
    this.detachCallListener = null;
    this.stopMic();
    this.closeAllPeers();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
