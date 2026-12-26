import type { Socket } from 'socket.io-client';
import type { VoiceChannel } from '../types';

interface PeerAudio {
  pc: RTCPeerConnection;
  source: MediaStreamAudioSourceNode | null;
  panner: PannerNode;
  gain: GainNode;
  audioEl: HTMLAudioElement;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class SpatialVoiceManager {
  private ctx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private analyserBuf = new Uint8Array(64);
  private peers = new Map<string, PeerAudio>();
  private socket: Socket | null = null;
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
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  attachSocket(socket: Socket) {
    this.socket = socket;
    socket.on('voice_signal', async ({ from, signal }) => {
      if (this.channel === 'off') return;
      try {
        await this.handleSignal(from, signal);
      } catch (err) {
        console.warn('Voice signal error:', err);
      }
    });
    socket.on('player_left', (peerId: string) => {
      this.removePeer(peerId);
    });
  }

  async setChannel(channel: VoiceChannel, peerIds: string[]): Promise<{ ok: boolean; error?: string }> {
    this.channel = channel;
    if (channel === 'off') {
      this.muted = true;
      this.stopMic();
      this.closeAllPeers();
      this.socket?.emit('voice_state', { channel: 'off', speaking: false });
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
    this.socket?.emit('voice_state', { channel, speaking: false });

    for (const id of peerIds) {
      if (!this.peers.has(id)) {
        await this.createPeer(id, true);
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
      this.socket?.emit('voice_state', { channel: this.channel, speaking: false });
    }
  }

  setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.peers.forEach((p) => {
      p.gain.gain.value = this.masterVolume;
    });
  }

  getState() {
    return { channel: this.channel, muted: this.muted, volume: this.masterVolume };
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
      return { ok: false, error: 'Permiso de micrófono denegado. Puedes usar el chat de texto.' };
    }
  }

  private stopMic() {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.localAnalyser = null;
  }

  private async createPeer(peerId: string, initiator: boolean): Promise<PeerAudio> {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const ctx = this.ensureContext();
    const pc = new RTCPeerConnection(RTC_CONFIG);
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

    // Hidden audio element required by Chromium to activate WebRTC remote MediaStream output
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.muted = true; // Web Audio graph plays the spatialized output

    const peer: PeerAudio = { pc, source: null, panner, gain, audioEl };
    this.peers.set(peerId, peer);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.socket?.emit('voice_signal', { to: peerId, signal: { candidate: e.candidate } });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      peer.audioEl.srcObject = stream;
      peer.audioEl.play().catch(() => {});
      if (peer.source) peer.source.disconnect();
      peer.source = ctx.createMediaStreamSource(stream);
      peer.source.connect(this.channel === 'proximity' ? peer.panner : peer.gain);
    };

    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.socket?.emit('voice_signal', { to: peerId, signal: { sdp: offer } });
    }
    return peer;
  }

  private async handleSignal(from: string, signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) {
    const peer = await this.createPeer(from, false);
    if (signal.sdp) {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (signal.sdp.type === 'offer') {
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.socket?.emit('voice_signal', { to: from, signal: { sdp: answer } });
      }
    } else if (signal.candidate) {
      await peer.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
    }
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

    // Detect local speaking level
    if (this.localAnalyser && !this.muted) {
      this.localAnalyser.getByteFrequencyData(this.analyserBuf);
      let sum = 0;
      for (let i = 0; i < this.analyserBuf.length; i++) sum += this.analyserBuf[i];
      const avg = sum / this.analyserBuf.length;
      const speaking = avg > 22;
      if (speaking !== this.lastSpeaking) {
        this.lastSpeaking = speaking;
        this.onSpeakingChange?.(speaking);
        this.socket?.emit('voice_state', { channel: this.channel, speaking });
      }
    }
  }

  private removePeer(id: string) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.source?.disconnect();
    peer.panner.disconnect();
    peer.gain.disconnect();
    peer.pc.close();
    peer.audioEl.srcObject = null;
    this.peers.delete(id);
  }

  private closeAllPeers() {
    Array.from(this.peers.keys()).forEach((id) => this.removePeer(id));
  }

  dispose() {
    this.stopMic();
    this.closeAllPeers();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
