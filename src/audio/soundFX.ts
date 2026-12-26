import type { MusicSnapshot } from '../types';

export interface MusicTrack {
  title: string;
  src: string;
}

const ASSET_BASE = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/';

export const GAME_MUSIC_TRACKS: MusicTrack[] = [
  { title: 'Brisa del Dosel', src: `${ASSET_BASE}assets/aistudio/take-1-take-1__3__4853fc96.mp3` },
  { title: 'Atardecer en la Copa', src: `${ASSET_BASE}assets/aistudio/take-1-take-1__2__dfc9e39b.mp3` },
  { title: 'Fogata y Estrellas', src: `${ASSET_BASE}assets/aistudio/take-1-take-1__1__7b337920.mp3` },
];

class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private musicVolume = 0.5;
  private trackIndex = 0;
  private audioEl: HTMLAudioElement | null = null;
  private unlocked = false;
  private isPlaying = false;
  private masterGain: GainNode | null = null;
  private listeners = new Set<(snap: MusicSnapshot) => void>();

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio(GAME_MUSIC_TRACKS[this.trackIndex].src);
      el.preload = 'metadata';
      el.volume = this.musicEnabled ? this.musicVolume : 0;
      el.loop = false;
      el.addEventListener('ended', () => {
        this.nextTrack();
      });
      el.addEventListener('play', () => {
        this.isPlaying = true;
        this.emit();
      });
      el.addEventListener('pause', () => {
        this.isPlaying = false;
        this.emit();
      });
      el.addEventListener('timeupdate', () => {
        this.emit();
      });
      el.addEventListener('loadedmetadata', () => {
        this.emit();
      });
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private emit() {
    const snap = this.getMusicSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  subscribeMusic(cb: (snap: MusicSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getMusicSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  getMusicSnapshot(): MusicSnapshot {
    const track = GAME_MUSIC_TRACKS[this.trackIndex];
    return {
      enabled: this.musicEnabled,
      isPlaying: this.isPlaying,
      volume: this.musicVolume,
      trackIndex: this.trackIndex,
      trackTitle: track.title,
      trackCount: GAME_MUSIC_TRACKS.length,
      currentTime: this.audioEl?.currentTime || 0,
      duration: Number.isFinite(this.audioEl?.duration) ? (this.audioEl?.duration || 0) : 0,
    };
  }

  private init(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.unlocked = true;
    this.init();
    const el = this.ensureAudioEl();
    if (el && this.musicEnabled && el.paused) {
      el.volume = this.musicVolume;
      el.play().catch(() => {
        // Browser may still require a direct click; will retry on next gesture
      });
    }
  }

  setSfxEnabled(on: boolean) {
    this.sfxEnabled = on;
  }

  setMusicEnabled(on: boolean) {
    this.musicEnabled = on;
    const el = this.ensureAudioEl();
    if (el) {
      el.volume = on ? this.musicVolume : 0;
      if (on && this.unlocked) {
        el.play().catch(() => {});
      } else if (!on) {
        el.pause();
      }
    }
    this.emit();
  }

  togglePlayPause() {
    this.unlocked = true;
    const el = this.ensureAudioEl();
    if (!el) return;
    if (!this.musicEnabled || el.paused) {
      this.musicEnabled = true;
      el.volume = this.musicVolume;
      el.play().catch(() => {});
    } else {
      el.pause();
      this.musicEnabled = false;
    }
    this.emit();
  }

  setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.audioEl) {
      this.audioEl.volume = this.musicEnabled ? this.musicVolume : 0;
    }
    this.emit();
  }

  selectTrack(index: number, autoPlay = true) {
    const safeIdx = ((index % GAME_MUSIC_TRACKS.length) + GAME_MUSIC_TRACKS.length) % GAME_MUSIC_TRACKS.length;
    this.trackIndex = safeIdx;
    const el = this.ensureAudioEl();
    if (el) {
      el.src = GAME_MUSIC_TRACKS[this.trackIndex].src;
      el.currentTime = 0;
      el.volume = this.musicEnabled ? this.musicVolume : 0;
      if (autoPlay && this.musicEnabled && this.unlocked) {
        el.play().catch(() => {});
      }
    }
    this.emit();
  }

  nextTrack() {
    this.unlocked = true;
    this.musicEnabled = true;
    this.selectTrack(this.trackIndex + 1, true);
  }

  prevTrack() {
    this.unlocked = true;
    this.musicEnabled = true;
    this.selectTrack(this.trackIndex - 1, true);
  }

  isMusicEnabled() {
    return this.musicEnabled;
  }

  isSfxEnabled() {
    return this.sfxEnabled;
  }

  private tone(freqStart: number, freqEnd: number, dur: number, type: OscillatorType, vol: number) {
    if (!this.sfxEnabled) return;
    const ctx = this.init();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const jitter = 0.94 + Math.random() * 0.12;
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart * jitter, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd * jitter), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playJump() {
    this.tone(240, 560, 0.16, 'sine', 0.22);
  }

  playLand() {
    this.tone(150, 72, 0.11, 'triangle', 0.18);
  }

  playBounce() {
    this.tone(190, 620, 0.22, 'sine', 0.28);
  }

  playFruit() {
    this.tone(523.25, 523.25, 0.12, 'triangle', 0.22);
    window.setTimeout(() => this.tone(659.25, 659.25, 0.14, 'triangle', 0.22), 65);
    window.setTimeout(() => this.tone(783.99, 880, 0.22, 'sine', 0.2), 130);
  }

  playBubblePop() {
    this.tone(420, 980, 0.08, 'sine', 0.18);
  }

  playClick() {
    this.tone(680, 480, 0.045, 'triangle', 0.11);
  }

  playCustomize() {
    this.tone(440, 554, 0.1, 'sine', 0.2);
    window.setTimeout(() => this.tone(659, 880, 0.18, 'triangle', 0.18), 75);
  }

  playPingPong(table = false) {
    if (table) this.tone(640, 540, 0.05, 'triangle', 0.16);
    else this.tone(360, 220, 0.07, 'sine', 0.2);
  }

  playChessClack() {
    this.tone(280, 120, 0.07, 'triangle', 0.22);
  }

  playPortal() {
    this.tone(260, 780, 0.4, 'sine', 0.2);
    window.setTimeout(() => this.tone(390, 1040, 0.35, 'triangle', 0.14), 100);
  }

  playNote(freq: number) {
    if (!this.sfxEnabled) return;
    const ctx = this.init();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.68);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.tone(n, n * 1.01, 0.28, 'triangle', 0.2), i * 110);
    });
  }

  playStep() {
    this.tone(180, 130, 0.04, 'triangle', 0.05);
  }

  dispose() {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export const soundFX = new CozyAudioEngine();
