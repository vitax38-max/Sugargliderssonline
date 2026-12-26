import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RealtimeSocketLike } from '../net/peerRoom';
import type {
  BiomeType,
  ChessState,
  Customization,
  GliderAnim,
  MinigameId,
  MinigameState,
  PingPongState,
  PlayerData,
} from '../types';
import {
  BIOME_META,
  BIOME_PORTALS,
  CUSTOM_STATIONS,
  EAR_STYLES,
  LOBBY_SPOTS,
  MINIGAMES,
  PATTERNS,
  groundHeightAt,
} from './worldData';
import { createInitialPhysicsState, stepPhysics, supportHeightAt } from './physics';
import { applyGliderCustomization, animateGliderRig, createGliderRig, type GliderRig } from './gliderModel';
import { buildWorld, rebuildChessPieces3D, spawnMinigameObjectives, type WorldRefs } from './worldBuilder';
import { createInitialPingPongState, hitPingPongBall, stepPingPongBall, PINGPONG_TABLE } from './pingPongPhysics';
import { createInitialChessState } from './chessRules';
import { createNameTagSprite } from './textures';
import { soundFX } from '../audio/soundFX';
import type { SpatialVoiceManager } from '../audio/voiceChat';

export interface GameControllerHandle {
  setBiome: (biome: BiomeType) => void;
  startMinigame: (id: MinigameId) => void;
  cancelMinigame: () => void;
  toggleCamera: () => void;
  triggerEmote: (emote: GliderAnim) => void;
  triggerInteract: () => void;
  exitActivity: (kind?: 'swing' | 'rest' | 'hang' | 'vine' | 'climb' | 'fruit' | 'pingpong') => void;
  applyCustomizationLocal: (next: Customization) => void;
  setTouchMove: (x: number, z: number) => void;
  setTouchJump: (held: boolean) => void;
  setTouchSprint: (held: boolean) => void;
  syncPingPongFromServer: (state: PingPongState) => void;
  syncChessFromServer: (state: ChessState) => void;
  syncRemotePlayers: (players: PlayerData[], mySocketId: string) => void;
  syncTagFromServer: (itId: string | null, itName: string | null) => void;
  handleRemoteMoved: (data: Partial<PlayerData> & { id: string }) => void;
  handleRemoteEmote: (id: string, emote: string) => void;
  playRemoteNote: (barIndex: number, freq: number) => void;
}

export interface GameCanvasProps {
  gameState: 'title' | 'playing' | 'paused' | 'gameover';
  initialCustomization: Customization;
  displayName: string;
  socketRef: React.MutableRefObject<RealtimeSocketLike | null>;
  voiceRef: React.MutableRefObject<SpatialVoiceManager | null>;
  onHUDTick: (snapshot: {
    biome: BiomeType;
    cameraMode: 'third' | 'first';
    anim: GliderAnim;
    stamina: number;
    isGliding: boolean;
    isClimbing: boolean;
    isHanging: boolean;
    isVineSwinging: boolean;
    isSwinging: boolean;
    isResting: boolean;
    carryingFruit: boolean;
    playingPingPong: boolean;
    nearbyPrompt: string | null;
    nearbyStationLabel: string | null;
    pingPong: PingPongState;
    minigame: MinigameState;
  }) => void;
  onCustomizationChanged: (next: Customization, label: string) => void;
  onFruitCollected: (coins: number, golden: boolean) => void;
  onBubblePopped: () => void;
  onGlideCount: () => void;
  onMinigameFinished: (result: { id: MinigameId; biome: BiomeType; score: number; won: boolean; durationSec: number }) => void;
  onOpenChess: () => void;
  onToast: (msg: string) => void;
}

const _camForward = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export const GameCanvas = forwardRef<GameControllerHandle, GameCanvasProps>((props, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const internalRef = useRef<{
    scene: THREE.Scene | null;
    world: WorldRefs | null;
    playerRig: GliderRig | null;
    remoteRigs: Map<string, { rig: GliderRig; data: PlayerData; targetPos: THREE.Vector3; targetRot: number; lastTagKey: string }>;
    biome: BiomeType;
    cameraMode: 'third' | 'first';
    camYaw: number;
    camPitch: number;
    camDist: number;
    phys: ReturnType<typeof createInitialPhysicsState>;
    customization: Customization;
    pingPong: PingPongState;
    chess: ChessState;
    minigame: MinigameState;
    carryingFruit: boolean;
    activeEmote: GliderAnim | null;
    emoteTimer: number;
    isSleeping: boolean;
    swingAngle: number;
    swingVel: number;
    tagItId: string | null;
    tagItName: string | null;
    tagCooldown: number;
    tagScoreAccum: number;
    hideHintTimer: number;
    botGliders: {
      id: string;
      name: string;
      rig: GliderRig;
      x: number;
      y: number;
      z: number;
      vx: number;
      vz: number;
      rotY: number;
      wanderAngle: number;
      wanderTimer: number;
    }[];
    touchX: number;
    touchZ: number;
    touchJump: boolean;
    touchSprint: boolean;
    prevTouchJump: boolean;
    pendingInteract: boolean;
    maxAniso: number;
    spawnBurst: (x: number, y: number, z: number, color: number, count?: number) => void;
    swapBiome: (b: BiomeType) => void;
    startMinigameFn: (id: MinigameId) => void;
    clearBots: () => void;
  }>({
    scene: null,
    world: null,
    playerRig: null,
    remoteRigs: new Map(),
    biome: 'lobby',
    cameraMode: 'third',
    camYaw: Math.PI,
    camPitch: 0.34,
    camDist: 9.2,
    phys: createInitialPhysicsState(LOBBY_SPOTS.spawn.x, LOBBY_SPOTS.spawn.y, LOBBY_SPOTS.spawn.z),
    customization: props.initialCustomization,
    pingPong: createInitialPingPongState(),
    chess: createInitialChessState(),
    minigame: {
      id: null,
      phase: 'idle',
      timeLeft: 0,
      duration: 0,
      score: 0,
      target: 0,
      biome: 'lobby',
      leaderboard: [],
    },
    carryingFruit: false,
    activeEmote: null,
    emoteTimer: 0,
    isSleeping: false,
    swingAngle: 0,
    swingVel: 0,
    tagItId: null,
    tagItName: null,
    tagCooldown: 0,
    tagScoreAccum: 0,
    hideHintTimer: 0,
    botGliders: [],
    touchX: 0,
    touchZ: 0,
    touchJump: false,
    touchSprint: false,
    prevTouchJump: false,
    pendingInteract: false,
    maxAniso: 4,
    spawnBurst: () => {},
    swapBiome: () => {},
    startMinigameFn: () => {},
    clearBots: () => {},
  });

  useImperativeHandle(ref, () => ({
    setBiome: (biome) => internalRef.current.swapBiome(biome),
    startMinigame: (id) => internalRef.current.startMinigameFn(id),
    cancelMinigame: () => {
      const s = internalRef.current;
      s.minigame = {
        id: null,
        phase: 'idle',
        timeLeft: 0,
        duration: 0,
        score: 0,
        target: 0,
        biome: s.biome,
        leaderboard: [],
      };
      s.clearBots();
      s.tagItId = null;
      s.tagItName = null;
      if (s.world) {
        s.world.objectives.forEach((o) => s.world?.group.remove(o.mesh));
        s.world.objectives = [];
      }
    },
    toggleCamera: () => {
      const s = internalRef.current;
      s.cameraMode = s.cameraMode === 'third' ? 'first' : 'third';
      soundFX.playClick();
    },
    triggerEmote: (emote) => {
      const s = internalRef.current;
      s.activeEmote = emote;
      s.emoteTimer = emote === 'sleep' ? 8.0 : 2.4;
      s.isSleeping = emote === 'sleep';
      soundFX.playClick();
      propsRef.current.socketRef.current?.emit('send_emote', emote);
      if (emote === 'cheer') {
        s.spawnBurst(s.phys.x, s.phys.y + 1.2, s.phys.z, 0xf4c15d, 10);
      }
    },
    triggerInteract: () => {
      internalRef.current.pendingInteract = true;
    },
    exitActivity: (kind) => {
      const s = internalRef.current;
      const p = s.phys;
      const stopSwing = !kind || kind === 'swing';
      const stopRest = !kind || kind === 'rest';
      const stopHang = !kind || kind === 'hang';
      const stopVine = !kind || kind === 'vine';
      const stopClimb = !kind || kind === 'climb';
      const stopFruit = kind === 'fruit';
      const stopPP = kind === 'pingpong';

      if (stopSwing && p.isSwinging) {
        p.isSwinging = false;
        p.z = LOBBY_SPOTS.swings.z + 2.2;
        p.y = groundHeightAt(p.x, p.z, s.biome);
        p.vy = 2.0;
        p.grounded = false;
        soundFX.playJump();
        propsRef.current.onToast('Te bajaste del columpio.');
      }
      if (stopRest && (s.isSleeping || s.activeEmote === 'sleep')) {
        s.isSleeping = false;
        if (s.activeEmote === 'sleep') s.activeEmote = null;
        s.emoteTimer = 0;
        p.y = supportHeightAt(p.x, p.y, p.z, s.biome, p.y).height;
        soundFX.playClick();
        propsRef.current.onToast('Te levantaste de descansar.');
      }
      if (stopVine && p.isVineSwinging) {
        p.isVineSwinging = false;
        p.vineId = null;
        p.vineCooldown = 0.45;
        p.vy = 1.5;
        soundFX.playClick();
        propsRef.current.onToast('Soltaste la liana.');
      }
      if (stopHang && p.isHanging) {
        p.isHanging = false;
        p.hangBranchId = null;
        p.vy = -1.0;
        soundFX.playClick();
        propsRef.current.onToast('Soltaste la rama.');
      }
      if (stopClimb && p.isClimbing) {
        p.isClimbing = false;
        p.climbTrunkId = null;
        p.vy = 0;
        soundFX.playClick();
        propsRef.current.onToast('Bajaste del tronco.');
      }
      if (stopFruit && s.carryingFruit) {
        s.carryingFruit = false;
        soundFX.playClick();
        propsRef.current.onToast('Soltaste la fruta.');
      }
      if (stopPP && s.pingPong.active) {
        s.pingPong = createInitialPingPongState();
        propsRef.current.socketRef.current?.emit('pingpong_sync', s.pingPong);
        soundFX.playClick();
        propsRef.current.onToast('Saliste de la partida de Ping Pong.');
      }
    },
    applyCustomizationLocal: (next) => {
      const s = internalRef.current;
      s.customization = next;
      if (s.playerRig) applyGliderCustomization(s.playerRig, next);
    },
    setTouchMove: (x, z) => {
      internalRef.current.touchX = x;
      internalRef.current.touchZ = z;
    },
    setTouchJump: (held) => {
      internalRef.current.touchJump = held;
    },
    setTouchSprint: (held) => {
      internalRef.current.touchSprint = held;
    },
    syncPingPongFromServer: (state) => {
      internalRef.current.pingPong = { ...state };
    },
    syncChessFromServer: (state) => {
      internalRef.current.chess = state;
      if (internalRef.current.world?.chessPiecesGroup) {
        rebuildChessPieces3D(internalRef.current.world.chessPiecesGroup, state);
      }
    },
    syncTagFromServer: (itId, itName) => {
      const s = internalRef.current;
      s.tagItId = itId;
      s.tagItName = itName;
      s.tagCooldown = 1.6;
      if (itId === propsRef.current.socketRef.current?.id) {
        s.tagItId = 'local';
        propsRef.current.onToast('¡Ahora TÚ eres la Mancha! Atrapa a alguien.');
      } else if (itName) {
        propsRef.current.onToast(`¡${itName} es la Mancha!`);
      }
      soundFX.playBounce();
    },
    syncRemotePlayers: (players, mySocketId) => {
      const s = internalRef.current;
      if (!s.scene) return;
      const seen = new Set<string>();
      players.forEach((p) => {
        if (p.id === mySocketId) return;
        seen.add(p.id);
        const existing = s.remoteRigs.get(p.id);
        if (!existing) {
          const rig = createGliderRig(p.customization, p.displayName);
          rig.root.position.set(p.x, p.y, p.z);
          s.scene!.add(rig.root);
          s.remoteRigs.set(p.id, {
            rig,
            data: p,
            targetPos: new THREE.Vector3(p.x, p.y, p.z),
            targetRot: p.rotY,
            lastTagKey: `${p.displayName}|${Boolean(p.speaking)}`,
          });
        } else {
          existing.data = p;
          existing.targetPos.set(p.x, p.y, p.z);
          existing.targetRot = p.rotY;
          applyGliderCustomization(existing.rig, p.customization);
          const tagKey = `${p.displayName}|${Boolean(p.speaking)}`;
          if (existing.lastTagKey !== tagKey) {
            existing.lastTagKey = tagKey;
            if (existing.rig.nameTag) {
              (existing.rig.nameTag.material as THREE.SpriteMaterial).map?.dispose();
              (existing.rig.nameTag.material as THREE.SpriteMaterial).dispose();
              existing.rig.root.remove(existing.rig.nameTag);
            }
            existing.rig.nameTag = createNameTagSprite(p.displayName, Boolean(p.speaking));
            existing.rig.nameTag.position.y = 1.68;
            existing.rig.root.add(existing.rig.nameTag);
          }
        }
      });
      Array.from(s.remoteRigs.keys()).forEach((id) => {
        if (!seen.has(id)) {
          const entry = s.remoteRigs.get(id);
          if (entry && s.scene) s.scene.remove(entry.rig.root);
          s.remoteRigs.delete(id);
        }
      });
    },
    handleRemoteMoved: (data) => {
      const entry = internalRef.current.remoteRigs.get(data.id);
      if (!entry) return;
      if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
        entry.targetPos.set(data.x, data.y, data.z);
      }
      if (typeof data.rotY === 'number') entry.targetRot = data.rotY;
      if (data.anim) entry.data.anim = data.anim;
      if (data.biome) entry.data.biome = data.biome;
      if (typeof data.carryingFruit === 'boolean') entry.data.carryingFruit = data.carryingFruit;
    },
    handleRemoteEmote: (id, emote) => {
      const entry = internalRef.current.remoteRigs.get(id);
      if (!entry) return;
      entry.data.anim = emote as GliderAnim;
      entry.data.lastEmote = { type: emote, at: Date.now() };
      internalRef.current.spawnBurst(entry.targetPos.x, entry.targetPos.y + 1.2, entry.targetPos.z, 0xf4c15d, 8);
    },
    playRemoteNote: (barIndex, freq) => {
      soundFX.playNote(freq);
      const bar = internalRef.current.world?.marimbaBars[barIndex];
      if (bar) bar.pressTimer = 0.25;
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      const msg = document.createElement('div');
      msg.className = 'flex items-center justify-center w-full h-full bg-[#182b20] text-[#f6efe4] text-sm p-6 text-center';
      msg.textContent = 'No se pudo iniciar WebGL en este navegador. Recarga la página o activa la aceleración gráfica.';
      container.appendChild(msg);
      return () => {
        if (container.contains(msg)) container.removeChild(msg);
      };
    }

    const glCtx = renderer.getContext();
    const isSoftwareGl = isSoftwareRenderer(glCtx);
    let contextLost = glCtx ? glCtx.isContextLost() : false;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      260,
    );

    let envRT: THREE.WebGLRenderTarget | null = null;
    const buildEnvironment = () => {
      const gl = renderer.getContext();
      if (!gl || gl.isContextLost()) return;
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const nextRT = pmrem.fromScene(roomEnv, 0.04);
        if (envRT) envRT.dispose();
        envRT = nextRT;
        scene.environment = envRT.texture;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // Fallback to direct hemisphere + directional lighting if PMREM FBO fails on this GPU
        scene.environment = null;
      }
    };
    buildEnvironment();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      requestAnimationFrame(() => {
        if (!disposed && !contextLost) buildEnvironment();
      });
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Balanced warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xa8d6f0, 0x4a5a35, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d1, 1.55);
    sun.position.set(28, 42, 24);
    sun.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 140;
      sun.shadow.camera.left = -48;
      sun.shadow.camera.right = 48;
      sun.shadow.camera.top = 48;
      sun.shadow.camera.bottom = -48;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x9ec8f0, 0.45);
    rimLight.position.set(-24, 18, -26);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const s = internalRef.current;
    s.scene = scene;
    s.maxAniso = maxAniso;

    // Pooled particle bursts (zero-GC)
    const particleGeo = new THREE.OctahedronGeometry(0.14);
    const particles: BurstParticle[] = [];
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: 0xf4c15d }));
      m.visible = false;
      scene.add(m);
      particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6 });
    }
    let particleCursor = 0;
    s.spawnBurst = (x, y, z, color, count = 8) => {
      for (let i = 0; i < count; i++) {
        const p = particles[particleCursor % particles.length];
        particleCursor++;
        p.mesh.position.set(x, y, z);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
        p.mesh.visible = true;
        const a = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 4.0;
        p.vx = Math.cos(a) * spd;
        p.vy = 2.6 + Math.random() * 3.8;
        p.vz = Math.sin(a) * spd;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.35;
      }
    };

    // Player glider rig
    const playerRig = createGliderRig(s.customization);
    scene.add(playerRig.root);
    s.playerRig = playerRig;

    // 3D Objective Beacon Arrow (subtle floating golden pointer toward nearest active goal/bot!)
    const beaconArrow = new THREE.Group();
    const arrowCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.72, 6),
      new THREE.MeshBasicMaterial({ color: 0xf4c15d }),
    );
    arrowCone.rotation.x = Math.PI / 2;
    beaconArrow.add(arrowCone);
    beaconArrow.visible = false;
    scene.add(beaconArrow);

    // Tag ("La Mancha") crimson halo ring that follows whoever is IT
    const tagHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.1, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xff4b3a }),
    );
    tagHalo.rotation.x = Math.PI / 2;
    tagHalo.visible = false;
    scene.add(tagHalo);

    s.clearBots = () => {
      s.botGliders.forEach((b) => scene.remove(b.rig.root));
      s.botGliders = [];
      tagHalo.visible = false;
      beaconArrow.visible = false;
    };

    // Apply biome world builder
    const applyLighting = (biome: BiomeType) => {
      const meta = BIOME_META[biome];
      hemi.color.set(meta.hemiSky);
      hemi.groundColor.set(meta.hemiGround);
      hemi.intensity = meta.hemiIntensity;
      sun.color.set(meta.sunColor);
      sun.intensity = meta.sunIntensity;
    };

    s.swapBiome = (biome: BiomeType) => {
      if (s.world) s.world.dispose();
      s.biome = biome;
      applyLighting(biome);
      s.world = buildWorld(scene, biome, maxAniso);
      if (s.world.chessPiecesGroup) {
        rebuildChessPieces3D(s.world.chessPiecesGroup, s.chess);
      }
      const spawnZ = biome === 'lobby' ? LOBBY_SPOTS.spawn.z : 10;
      const gy = groundHeightAt(0, spawnZ, biome);
      s.phys = createInitialPhysicsState(0, gy, spawnZ);
      s.camYaw = Math.PI;
      s.isSleeping = false;
      s.activeEmote = null;
      soundFX.playPortal();
      s.spawnBurst(0, gy + 1.2, spawnZ, 0x98f5c1, 12);
    };

    s.startMinigameFn = (id: MinigameId) => {
      const meta = MINIGAMES.find((m) => m.id === id);
      if (!meta) return;
      s.clearBots();
      if (s.biome !== meta.biome) s.swapBiome(meta.biome);
      if (s.world) spawnMinigameObjectives(s.world, id, meta.biome);
      s.minigame = {
        id,
        phase: 'active',
        timeLeft: meta.duration,
        duration: meta.duration,
        score: 0,
        target: meta.target,
        biome: meta.biome,
        leaderboard: [],
        message: meta.description,
        hintText: null,
      };
      s.tagCooldown = 1.6;
      s.tagScoreAccum = 0;
      s.hideHintTimer = 0;

      if (id === 'tag') {
        // Spawn 3 playful AI sugar glider bots so Tag works solo OR alongside online players!
        const botConfigs: { id: string; name: string; fur: string; acc: Customization['accessory']; angle: number }[] = [
          { id: 'bot_nube', name: 'Nube', fur: '#e9e2d8', acc: 'scarf', angle: 0.7 },
          { id: 'bot_bellota', name: 'Bellota', fur: '#d87a52', acc: 'acorn', angle: -1.1 },
          { id: 'bot_eco', name: 'Eco', fur: '#7a7f86', acc: 'goggles', angle: 2.4 },
        ];
        s.botGliders = botConfigs.map((cfg) => {
          const rig = createGliderRig(
            {
              furColor: cfg.fur,
              bellyColor: '#f4e9d6',
              eyeColor: '#1c1b1d',
              earStyle: 'tufted',
              accessory: cfg.acc,
              pattern: 'frosted',
            },
            cfg.name,
          );
          const bx = Math.cos(cfg.angle) * 14;
          const bz = Math.sin(cfg.angle) * 14 + 8;
          const by = groundHeightAt(bx, bz, meta.biome);
          rig.root.position.set(bx, by, bz);
          scene.add(rig.root);
          return {
            id: cfg.id,
            name: cfg.name,
            rig,
            x: bx,
            y: by,
            z: bz,
            vx: 0,
            vz: 0,
            rotY: Math.random() * Math.PI * 2,
            wanderAngle: cfg.angle + Math.PI,
            wanderTimer: 1.5,
          };
        });
        // Start with the first bot as IT so player immediately enjoys running or can run into them!
        s.tagItId = 'bot_nube';
        s.tagItName = 'Nube';
        s.minigame.tagItId = 'bot_nube';
        s.minigame.tagItName = 'Nube';
        s.minigame.tagIsLocalIt = false;
        propsRef.current.onToast('¡La Mancha! Escapa de Nube o usa árboles, ramas y lianas.');
      } else if (id === 'glide_race') {
        s.phys.x = 0;
        s.phys.y = 14.5;
        s.phys.z = -24;
        s.phys.grounded = false;
        propsRef.current.onToast('Carrera de Planeo iniciada. ¡Mantén Espacio para planear!');
      } else if (id === 'vine_relay') {
        s.phys.x = 0;
        s.phys.y = 6.2;
        s.phys.z = 8;
        s.phys.grounded = false;
        propsRef.current.onToast('Balanceo Aéreo iniciado. Pulsa [E] o acércate a las lianas doradas.');
      } else {
        propsRef.current.onToast(`Minijuego iniciado: ${meta.name}`);
      }
      soundFX.playVictory();
    };

    // Initial world
    applyLighting('lobby');
    s.world = buildWorld(scene, 'lobby', maxAniso);
    if (s.world.chessPiecesGroup) {
      rebuildChessPieces3D(s.world.chessPiecesGroup, s.chess);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Input listeners
    const keys = new Set<string>();
    const justPressed = new Set<string>();
    const justReleased = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (!keys.has(e.code)) justPressed.add(e.code);
      keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (propsRef.current.gameState === 'playing') {
        soundFX.unlock();
        if (e.code === 'KeyV') {
          s.cameraMode = s.cameraMode === 'third' ? 'first' : 'third';
          soundFX.playClick();
        } else if (e.code === 'Digit1') {
          s.activeEmote = 'wave'; s.emoteTimer = 2.2; propsRef.current.socketRef.current?.emit('send_emote', 'wave');
        } else if (e.code === 'Digit2') {
          s.activeEmote = 'cheer'; s.emoteTimer = 2.2; propsRef.current.socketRef.current?.emit('send_emote', 'cheer');
        } else if (e.code === 'Digit3') {
          s.activeEmote = 'scratch'; s.emoteTimer = 2.4; propsRef.current.socketRef.current?.emit('send_emote', 'scratch');
        } else if (e.code === 'Digit4') {
          s.activeEmote = 'stretch'; s.emoteTimer = 2.4; propsRef.current.socketRef.current?.emit('send_emote', 'stretch');
        } else if (e.code === 'Digit5') {
          s.activeEmote = 'sleep'; s.emoteTimer = 8.0; s.isSleeping = true; propsRef.current.socketRef.current?.emit('send_emote', 'sleep');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      justReleased.add(e.code);
    };
    // True Multi-Touch Camera Orbit + Two-Finger Pinch Zoom
    const activePointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist: number | null = null;
    const clearInputs = () => {
      keys.clear();
      justPressed.clear();
      justReleased.clear();
      activePointers.clear();
      prevPinchDist = null;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.gameState !== 'playing') return;
      soundFX.unlock();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const prev = activePointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;
      if (activePointers.size === 1) {
        s.camYaw -= dx * 0.0058;
        s.camPitch = Math.max(-0.15, Math.min(1.12, s.camPitch + dy * 0.0048));
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (prevPinchDist !== null) {
          s.camDist = Math.max(4.5, Math.min(18, s.camDist - (dist - prevPinchDist) * 0.04));
        }
        prevPinchDist = dist;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) prevPinchDist = null;
    };
    const onWheel = (e: WheelEvent) => {
      s.camDist = Math.max(4.5, Math.min(18, s.camDist + e.deltaY * 0.006));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Runtime loop state
    let frameId = 0;
    let disposed = false;
    let elapsed = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let netTimer = 0;
    let stepTimer = 0;
    let stationCooldown = 0;
    let portalCooldown = 0;
    let marimbaCooldown = 0;
    let wasGliding = false;
    const peerAudioPos = new Map<string, { x: number; y: number; z: number; sameBiome: boolean }>();

    function finishMinigame(won: boolean) {
      const mg = s.minigame;
      if (!mg.id || mg.phase !== 'active') return;
      const finishedId = mg.id;
      const durationSec = Math.round(mg.duration - mg.timeLeft);
      mg.phase = 'finished';
      soundFX.playVictory();
      s.spawnBurst(s.phys.x, s.phys.y + 1.5, s.phys.z, 0xf4c15d, 16);
      propsRef.current.onMinigameFinished({
        id: finishedId,
        biome: mg.biome,
        score: mg.score,
        won,
        durationSec,
      });
    }

    let prevGameState = propsRef.current.gameState;
    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      elapsed += dt;

      const gameState = propsRef.current.gameState;
      const world = s.world;
      const p = s.phys;

      // Snap camera cleanly behind the glider when entering 'playing' from 'title'
      if (prevGameState === 'title' && gameState === 'playing') {
        s.camYaw = Math.PI;
        s.camPitch = 0.28;
        s.camDist = 8.4;
        camera.position.set(
          p.x - Math.sin(s.camYaw) * Math.cos(s.camPitch) * s.camDist,
          p.y + Math.sin(s.camPitch) * s.camDist + 1.8,
          p.z - Math.cos(s.camYaw) * Math.cos(s.camPitch) * s.camDist,
        );
        camera.lookAt(p.x, p.y + 1.15, p.z);
      }
      prevGameState = gameState;

      stationCooldown = Math.max(0, stationCooldown - dt);
      portalCooldown = Math.max(0, portalCooldown - dt);
      marimbaCooldown = Math.max(0, marimbaCooldown - dt);

      let nearbyPrompt: string | null = null;
      let nearbyStationLabel: string | null = null;

      if (gameState === 'playing') {
        // Build camera-relative movement vector
        let inX = s.touchX;
        let inZ = s.touchZ;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) inZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inZ += 1;

        const len = Math.hypot(inX, inZ);
        if (len > 1) { inX /= len; inZ /= len; }

        const sinY = Math.sin(s.camYaw);
        const cosY = Math.cos(s.camYaw);
        const fwd = -inZ;
        const worldMoveX = inX * -cosY + fwd * sinY;
        const worldMoveZ = inX * sinY + fwd * cosY;

        const jumpHeld = keys.has('Space') || s.touchJump;
        const jumpJustPressed = justPressed.has('Space') || (s.touchJump && !s.prevTouchJump);
        const jumpJustReleased = justReleased.has('Space') || (!s.touchJump && s.prevTouchJump);
        s.prevTouchJump = s.touchJump;

        const interactJustPressed = justPressed.has('KeyE') || s.pendingInteract;
        s.pendingInteract = false;

        // Wake up on intentional movement (DO NOT exit swing on W/S so players can pump!)
        if (len > 0.35 && s.isSleeping && !p.isSwinging) {
          s.isSleeping = false;
          if (s.activeEmote === 'sleep') s.activeEmote = null;
          s.emoteTimer = 0;
        }
        if (p.isSwinging && (jumpJustPressed || interactJustPressed)) {
          p.isSwinging = false;
          p.vy = jumpJustPressed ? 9.5 : 1.5;
          p.vz = jumpJustPressed ? Math.cos(s.swingAngle) * 4.5 : 0;
          p.grounded = false;
          soundFX.playJump();
          propsRef.current.onToast('Te bajaste del columpio.');
        }

        // Co-op survival wind gusts
        let windX = 0;
        let windZ = 0;
        if (s.minigame.id === 'coop_survival' && s.minigame.phase === 'active') {
          const gust = Math.sin(elapsed * 0.9);
          if (gust > 0.35) {
            windX = Math.cos(elapsed * 0.4) * 3.8;
            windZ = Math.sin(elapsed * 0.4) * 3.8;
          }
        }

        if (p.isSwinging && world?.swingPivot) {
          const pumpInput = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : keys.has('KeyS') || keys.has('ArrowDown') ? -1 : 0) - s.touchZ;
          const pump = Math.max(-1, Math.min(1, pumpInput)) * 7.8;
          s.swingVel += (-Math.sin(s.swingAngle) * 7.5 + pump) * dt;
          s.swingVel *= Math.exp(-0.48 * dt);
          s.swingAngle = Math.max(-0.98, Math.min(0.98, s.swingAngle + s.swingVel * dt));
          p.x = LOBBY_SPOTS.swings.x;
          p.z = LOBBY_SPOTS.swings.z + Math.sin(s.swingAngle) * 3.12;
          p.y = 4.5 - Math.cos(s.swingAngle) * 3.12;
          p.rotY = 0;
          nearbyPrompt = 'W/S Impulsar · Espacio o botón para bajar';
        } else {
          stepPhysics(
            p,
            {
              moveX: worldMoveX,
              moveZ: worldMoveZ,
              sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || s.touchSprint,
              jumpHeld,
              jumpJustPressed,
              jumpJustReleased,
              interactJustPressed,
              windX,
              windZ,
            },
            dt,
            s.biome,
          );
          if (p.justJumped) soundFX.playJump();
          if (p.justGrabbedVine) {
            soundFX.playBounce();
            s.spawnBurst(p.x, p.y + 0.5, p.z, 0x9bf556, 8);
          }
          if (p.justLanded) soundFX.playLand();
          if (p.justBounced) {
            soundFX.playBounce();
            s.spawnBurst(p.x, p.y, p.z, 0xf27d52, 8);
          }
          if (p.isGliding && !wasGliding) {
            propsRef.current.onGlideCount();
          }
          wasGliding = p.isGliding;
          if (p.isVineSwinging) {
            nearbyPrompt = 'WASD Balancear · Espacio Lanzarse · E Soltar';
          } else if (p.isHanging) {
            nearbyPrompt = 'A/D Moverse por la rama · Espacio Saltar · E Soltar';
          } else if (p.isClimbing) {
            nearbyPrompt = 'W/Espacio Subir · S Bajar · E Soltar tronco';
          }
        }

        // Footstep sound cadence
        const speed = Math.hypot(p.vx, p.vz);
        if (p.grounded && speed > 1.8) {
          stepTimer -= dt;
          if (stepTimer <= 0) {
            soundFX.playStep();
            stepTimer = speed > 9 ? 0.24 : 0.36;
          }
        }

        // Emote decay (sleep on hammock stays until manually exited!)
        if (s.emoteTimer > 0) {
          s.emoteTimer -= dt;
          if (s.emoteTimer <= 0) {
            if (s.activeEmote === 'sleep' && s.isSleeping) {
              // Keep sleeping until player wakes up
            } else {
              s.activeEmote = null;
            }
          }
        }

        // World interactions (fruits, bubbles, portals, physical customization, lobby props)
        if (world) {
          // Fruits
          for (let i = 0; i < world.fruits.length; i++) {
            const f = world.fruits[i];
            if (f.collected) {
              f.respawnTimer -= dt;
              if (f.respawnTimer <= 0) {
                f.collected = false;
                f.mesh.visible = true;
              }
              continue;
            }
            f.mesh.position.y = f.baseY + Math.sin(elapsed * 2.8 + i) * 0.16;
            f.mesh.rotation.y += dt * 1.4;
            if (Math.hypot(p.x - f.x, p.z - f.z) < 1.35 && Math.abs(p.y + 0.5 - f.mesh.position.y) < 1.7) {
              f.collected = true;
              f.respawnTimer = 18;
              f.mesh.visible = false;
              s.carryingFruit = true;
              soundFX.playFruit();
              s.spawnBurst(f.x, f.mesh.position.y, f.z, f.golden ? 0xf4c14e : 0xe3543d, 10);
              propsRef.current.onFruitCollected(f.golden ? 25 : 10, f.golden);
            }
          }

          // Bubbles
          for (let i = 0; i < world.bubbles.length; i++) {
            const b = world.bubbles[i];
            if (b.popped) {
              b.respawnTimer -= dt;
              if (b.respawnTimer <= 0) {
                b.popped = false;
                b.mesh.visible = true;
              }
              continue;
            }
            b.mesh.position.y = b.y + Math.sin(elapsed * 1.3 + b.driftPhase) * 0.7;
            b.mesh.position.x = b.x + Math.cos(elapsed * 0.8 + b.driftPhase) * 0.9;
            if (Math.hypot(p.x - b.mesh.position.x, p.z - b.mesh.position.z) < 1.45 && Math.abs(p.y + 0.6 - b.mesh.position.y) < 1.55) {
              b.popped = true;
              b.respawnTimer = 9;
              b.mesh.visible = false;
              soundFX.playBubblePop();
              s.spawnBurst(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, 0xb8f0ff, 8);
              propsRef.current.onBubblePopped();
            }
          }

          // Lobby-only interactive systems
          if (s.biome === 'lobby') {
            // 1. Physical customization stations (player glider IS the cursor!)
            for (let i = 0; i < CUSTOM_STATIONS.length; i++) {
              const st = CUSTOM_STATIONS[i];
              const d = Math.hypot(p.x - st.x, p.z - st.z);
              if (d < 1.15) {
                nearbyStationLabel = st.label;
                if (stationCooldown <= 0 && st.kind !== 'mirror' && p.y < 1.2) {
                  let changed = false;
                  const next = { ...s.customization };
                  if (st.kind === 'fur' && next.furColor !== st.value) { next.furColor = st.value; changed = true; }
                  else if (st.kind === 'belly' && next.bellyColor !== st.value) { next.bellyColor = st.value; changed = true; }
                  else if (st.kind === 'eye' && next.eyeColor !== st.value) { next.eyeColor = st.value; changed = true; }
                  else if (st.kind === 'accessory' && next.accessory !== st.value) {
                    next.accessory = st.value as Customization['accessory'];
                    changed = true;
                  } else if (st.kind === 'pattern') {
                    const idx = PATTERNS.findIndex((pt) => pt.value === next.pattern);
                    next.pattern = PATTERNS[(idx + 1) % PATTERNS.length].value;
                    changed = true;
                    if (world.patternLever) world.patternLever.rotation.z *= -1;
                  } else if (st.kind === 'ear') {
                    const idx = EAR_STYLES.findIndex((er) => er.value === next.earStyle);
                    next.earStyle = EAR_STYLES[(idx + 1) % EAR_STYLES.length].value;
                    changed = true;
                  }
                  if (changed) {
                    stationCooldown = st.kind === 'pattern' || st.kind === 'ear' ? 0.9 : 0.45;
                    s.customization = next;
                    if (s.playerRig) applyGliderCustomization(s.playerRig, next);
                    s.activeEmote = 'cheer';
                    s.emoteTimer = 1.0;
                    soundFX.playCustomize();
                    s.spawnBurst(st.x, 0.85, st.z, 0xf4c15d, 10);
                    propsRef.current.onCustomizationChanged(next, st.label);
                  }
                }
              }
            }

            // 2. Musical Marimba stepping bars
            world.marimbaBars.forEach((bar, idx) => {
              if (bar.pressTimer > 0) {
                bar.pressTimer = Math.max(0, bar.pressTimer - dt);
                bar.mesh.position.y = bar.baseY - (bar.pressTimer / 0.25) * 0.14;
              } else {
                bar.mesh.position.y = bar.baseY;
              }
              if (Math.abs(p.x - bar.x) < 0.62 && Math.abs(p.z - bar.z) < 1.35 && p.y < 1.0 && marimbaCooldown <= 0) {
                bar.pressTimer = 0.25;
                marimbaCooldown = 0.22;
                soundFX.playNote(bar.freq);
                s.spawnBurst(bar.x, 0.8, bar.z, 0xffffff, 5);
                propsRef.current.socketRef.current?.emit('play_note', { freq: bar.freq, barIndex: idx });
              }
            });

            // 3. Ping-Pong physics & paddle hit
            const ppRes = stepPingPongBall(s.pingPong, dt);
            s.pingPong = ppRes.state;
            if (ppRes.bouncedTable) soundFX.playPingPong(true);
            if (ppRes.bouncedNet) soundFX.playPingPong(false);
            if (world.pingPongBall) {
              world.pingPongBall.position.set(s.pingPong.x, s.pingPong.y, s.pingPong.z);
            }
            const distPP = Math.hypot(p.x - PINGPONG_TABLE.cx, p.z - PINGPONG_TABLE.cz);
            if (distPP < 6.0) {
              nearbyPrompt = 'Pulsa [E] para golpear la pelota de Ping Pong';
              if (interactJustPressed) {
                s.pingPong = hitPingPongBall(s.pingPong, p.x, p.z, 'local', 6.2);
                soundFX.playPingPong(false);
                propsRef.current.socketRef.current?.emit('pingpong_hit', { x: p.x, z: p.z });
                propsRef.current.socketRef.current?.emit('pingpong_sync', s.pingPong);
              }
            }

            // 4. Chess table
            if (Math.hypot(p.x - LOBBY_SPOTS.chess.x, p.z - LOBBY_SPOTS.chess.z) < 4.0) {
              nearbyPrompt = 'Pulsa [E] para jugar Ajedrez';
              if (interactJustPressed) {
                propsRef.current.onOpenChess();
              }
            }

            // 5. Swings
            if (!p.isSwinging && Math.hypot(p.x - LOBBY_SPOTS.swings.x, p.z - LOBBY_SPOTS.swings.z) < 3.4) {
              nearbyPrompt = 'Pulsa [E] para subir al columpio';
              if (interactJustPressed) {
                p.isSwinging = true;
                s.swingVel = 2.8;
                soundFX.playJump();
              }
            }

            // 6. Hammocks (rest & sleep until player exits)
            [LOBBY_SPOTS.hammockA, LOBBY_SPOTS.hammockB].forEach((hm, idx) => {
              if (!s.isSleeping && Math.hypot(p.x - hm.x, p.z - hm.z) < 2.3 && Math.abs(p.y - hm.y) < 1.9) {
                nearbyPrompt = 'Pulsa [E] para descansar';
                if (interactJustPressed) {
                  s.isSleeping = true;
                  s.activeEmote = 'sleep';
                  s.emoteTimer = 0;
                  p.x = hm.x;
                  p.y = hm.y + 0.35;
                  p.z = hm.z;
                  p.vx = 0; p.vy = 0; p.vz = 0;
                  p.rotY = idx === 0 ? 1.1 : -1.1;
                  propsRef.current.onToast('Descansando en la hamaca. Pulsa "Dejar de descansar" cuando quieras.');
                }
              }
            });

            // 7. Share fruit with nearby player
            if (s.carryingFruit) {
              let nearFriend: PlayerData | null = null;
              s.remoteRigs.forEach((entry) => {
                if (entry.data.biome === s.biome && Math.hypot(entry.targetPos.x - p.x, entry.targetPos.z - p.z) < 6) {
                  nearFriend = entry.data;
                }
              });
              if (nearFriend) {
                nearbyPrompt = 'Pulsa [E] para compartir tu fruta';
                if (interactJustPressed) {
                  s.carryingFruit = false;
                  propsRef.current.socketRef.current?.emit('share_fruit');
                  soundFX.playFruit();
                }
              }
            }

            // 8. Biome Portals
            if (portalCooldown <= 0) {
              for (const pt of BIOME_PORTALS) {
                if (Math.hypot(p.x - pt.x, p.z - pt.z) < 2.6 && p.y < 4.5) {
                  portalCooldown = 2.0;
                  s.swapBiome(pt.id);
                  break;
                }
              }
            }
          } else {
            // Return portal in other biomes
            if (portalCooldown <= 0 && Math.hypot(p.x, p.z - 14) < 2.8 && p.y < 4.5) {
              portalCooldown = 2.0;
              s.swapBiome('lobby');
            }
          }

          // Minigame loop (objectives + Hide & Seek hot/cold + live Tag with bots/multiplayer!)
          const mg = s.minigame;
          beaconArrow.visible = false;
          if (mg.phase === 'active' && mg.id) {
            mg.timeLeft = Math.max(0, mg.timeLeft - dt);
            s.tagCooldown = Math.max(0, s.tagCooldown - dt);

            if (mg.id === 'tag') {
              // Update AI Tag bots
              const localIsIt = s.tagItId === 'local';
              let targetBotX = 0;
              let targetBotZ = 0;
              let closestBotDist = Infinity;

              for (const bot of s.botGliders) {
                const itBot = s.tagItId === bot.id;
                const dToPlayer = Math.hypot(p.x - bot.x, p.z - bot.z);
                if (dToPlayer < closestBotDist) {
                  closestBotDist = dToPlayer;
                  targetBotX = bot.x;
                  targetBotZ = bot.z;
                }

                let desiredX = 0;
                let desiredZ = 0;
                const botSpeed = itBot ? 9.4 : 8.2;
                if (itBot) {
                  // Chase the player smoothly!
                  const len = dToPlayer || 1;
                  desiredX = ((p.x - bot.x) / len) * botSpeed;
                  desiredZ = ((p.z - bot.z) / len) * botSpeed;
                } else if (localIsIt) {
                  // Flee from the player!
                  const len = dToPlayer || 1;
                  desiredX = ((bot.x - p.x) / len) * botSpeed;
                  desiredZ = ((bot.z - p.z) / len) * botSpeed;
                } else {
                  // Wander playfully across the glade & away from whoever is IT
                  bot.wanderTimer -= dt;
                  if (bot.wanderTimer <= 0) {
                    bot.wanderTimer = 1.6 + Math.random() * 1.4;
                    bot.wanderAngle = Math.atan2(-bot.x, -bot.z) + (Math.random() - 0.5) * 2.2;
                  }
                  desiredX = Math.sin(bot.wanderAngle) * botSpeed * 0.85;
                  desiredZ = Math.cos(bot.wanderAngle) * botSpeed * 0.85;
                }
                // Keep bots inside central glade
                const rDist = Math.hypot(bot.x, bot.z);
                if (rDist > 34) {
                  desiredX -= (bot.x / rDist) * 6;
                  desiredZ -= (bot.z / rDist) * 6;
                }
                bot.vx += (desiredX - bot.vx) * (1 - Math.exp(-5 * dt));
                bot.vz += (desiredZ - bot.vz) * (1 - Math.exp(-5 * dt));
                bot.x += bot.vx * dt;
                bot.z += bot.vz * dt;
                bot.y = groundHeightAt(bot.x, bot.z, s.biome);
                if (Math.hypot(bot.vx, bot.vz) > 0.3) {
                  bot.rotY = Math.atan2(bot.vx, bot.vz);
                }
                bot.rig.root.position.set(bot.x, bot.y, bot.z);
                bot.rig.root.rotation.y = bot.rotY;
                animateGliderRig(bot.rig, 'run', elapsed, 0.85, 1, 1, 0);

                // Tag transfers between player & bot
                if (s.tagCooldown <= 0 && dToPlayer < 2.3 && Math.abs(p.y - bot.y) < 2.4) {
                  if (itBot) {
                    s.tagItId = 'local';
                    s.tagItName = propsRef.current.displayName;
                    s.tagCooldown = 1.8;
                    soundFX.playBounce();
                    s.spawnBurst(p.x, p.y + 1.2, p.z, 0xff4b3a, 14);
                    propsRef.current.onToast(`¡${bot.name} te tocó! Ahora TÚ eres la Mancha.`);
                    propsRef.current.socketRef.current?.emit('tag_transfer', { itId: propsRef.current.socketRef.current?.id, itName: propsRef.current.displayName });
                  } else if (localIsIt) {
                    s.tagItId = bot.id;
                    s.tagItName = bot.name;
                    s.tagCooldown = 1.8;
                    mg.score = Math.min(mg.target, mg.score + 8);
                    soundFX.playFruit();
                    s.spawnBurst(bot.x, bot.y + 1.2, bot.z, 0x7ef2a6, 14);
                    propsRef.current.onToast(`¡Atrapaste a ${bot.name}! (+8 pts)`);
                  }
                }
              }

              // Score ticks upward while escaping!
              if (!localIsIt) {
                s.tagScoreAccum += dt;
                if (s.tagScoreAccum >= 1.0) {
                  s.tagScoreAccum = 0;
                  mg.score += 1;
                }
              }

              // Position glowing crimson halo above whoever is IT
              tagHalo.visible = true;
              if (localIsIt) {
                tagHalo.position.set(p.x, p.y + 2.25 + Math.sin(elapsed * 6) * 0.12, p.z);
              } else {
                const itBot = s.botGliders.find((b) => b.id === s.tagItId);
                if (itBot) {
                  tagHalo.position.set(itBot.x, itBot.y + 2.25 + Math.sin(elapsed * 6) * 0.12, itBot.z);
                } else {
                  const remoteIt = s.tagItId ? s.remoteRigs.get(s.tagItId) : undefined;
                  if (remoteIt) tagHalo.position.set(remoteIt.rig.root.position.x, remoteIt.rig.root.position.y + 2.25, remoteIt.rig.root.position.z);
                }
              }
              mg.tagItId = s.tagItId;
              mg.tagItName = s.tagItName;
              mg.tagIsLocalIt = localIsIt;
              mg.hintText = localIsIt ? '¡Atrapa a un petauro!' : `Escapa de ${s.tagItName || 'la Mancha'}`;

              if (closestBotDist < Infinity) {
                beaconArrow.visible = true;
                beaconArrow.position.set(p.x, p.y + 2.55, p.z);
                beaconArrow.lookAt(targetBotX, p.y + 2.55, targetBotZ);
              }
              if (mg.score >= mg.target) finishMinigame(true);
            } else {
              tagHalo.visible = false;
              let nearestObj: typeof world.objectives[number] | null = null;
              let nearestDist = Infinity;

              for (const o of world.objectives) {
                if (o.done) continue;
                o.mesh.rotation.y += dt * 1.8;
                const d = Math.hypot(p.x - o.x, p.z - o.z);
                if (d < nearestDist) {
                  nearestDist = d;
                  nearestObj = o;
                }
                if (d < o.radius && Math.abs(p.y + 0.6 - o.y) < 3.4) {
                  o.done = true;
                  o.mesh.visible = false;
                  mg.score += 1;
                  soundFX.playFruit();
                  s.spawnBurst(o.x, o.y, o.z, 0x7ef2a6, 12);
                  if (mg.score >= mg.target) {
                    finishMinigame(true);
                    break;
                  }
                }
              }

              if (nearestObj) {
                beaconArrow.visible = true;
                beaconArrow.position.set(p.x, p.y + 2.55, p.z);
                beaconArrow.lookAt(nearestObj.x, p.y + 2.55, nearestObj.z);
                if (mg.id === 'hide_seek') {
                  mg.hintText =
                    nearestDist < 7
                      ? '¡Muy cerca!'
                      : nearestDist < 16
                        ? 'Cerca'
                        : nearestDist < 28
                          ? 'Tibio'
                          : 'Explora más lejos';
                  s.hideHintTimer -= dt;
                  if (nearestDist < 12 && s.hideHintTimer <= 0) {
                    s.hideHintTimer = Math.max(0.45, nearestDist * 0.12);
                    soundFX.playNote(nearestDist < 6 ? 659.25 : 440);
                  }
                } else {
                  mg.hintText = `${Math.round(nearestDist)} m`;
                }
              }
            }

            if (mg.phase === 'active' && mg.timeLeft <= 0) {
              finishMinigame(mg.id === 'tag' ? s.tagItId !== 'local' : mg.score >= mg.target);
            }
          } else {
            tagHalo.visible = false;
          }
        }
      }

      // Passive world animations (swings, vines, fire, portals, weather particles)
      if (world) {
        if (world.swingPivot) {
          if (!p.isSwinging) {
            s.swingAngle = Math.sin(elapsed * 1.4) * 0.14;
          }
          world.swingPivot.rotation.x = s.swingAngle;
        }
        world.vines.forEach((vn) => {
          if (p.isVineSwinging && p.vineId === vn.id) {
            vn.pivot.rotation.x = p.vineAngleX;
            vn.pivot.rotation.z = p.vineAngleZ;
          } else {
            vn.pivot.rotation.x = Math.sin(elapsed * 1.15 + vn.idlePhase) * 0.08;
            vn.pivot.rotation.z = Math.cos(elapsed * 0.9 + vn.idlePhase) * 0.06;
          }
        });
        world.fireFlames.forEach((f, idx) => {
          f.scale.y = 0.88 + Math.sin(elapsed * (9 + idx * 3)) * 0.22;
          f.rotation.y = elapsed * (idx % 2 === 0 ? 1.8 : -2.2);
        });
        if (world.fireLight) {
          world.fireLight.intensity = 12 + Math.sin(elapsed * 11) * 2.5;
        }
        world.portalRings.forEach((r, idx) => {
          r.rotation.z = elapsed * (idx % 2 === 0 ? 0.6 : -0.6);
        });
        if (world.weatherParticles) {
          const arr = (world.weatherParticles.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
          const speedY = s.biome === 'snowy' ? -1.4 : s.biome === 'autumn' ? -0.9 : 0.25;
          for (let i = 0; i < arr.length; i += 3) {
            arr[i + 1] += speedY * dt + Math.sin(elapsed + i) * 0.008;
            arr[i] += Math.cos(elapsed * 0.6 + i) * 0.012;
            if (arr[i + 1] < 0.5) arr[i + 1] = 22;
            if (arr[i + 1] > 23) arr[i + 1] = 1.2;
          }
          world.weatherParticles.geometry.attributes.position.needsUpdate = true;
        }
      }

      // Update particles
      for (const bp of particles) {
        if (!bp.mesh.visible) continue;
        bp.life += dt;
        if (bp.life >= bp.maxLife) {
          bp.mesh.visible = false;
          continue;
        }
        bp.vy -= 12 * dt;
        bp.mesh.position.x += bp.vx * dt;
        bp.mesh.position.y += bp.vy * dt;
        bp.mesh.position.z += bp.vz * dt;
        const sc = 1 - bp.life / bp.maxLife;
        bp.mesh.scale.setScalar(sc);
      }

      // Animate player rig
      const speed = Math.hypot(p.vx, p.vz);
      let anim: GliderAnim = 'idle';
      if (p.isSwinging || p.isVineSwinging) anim = 'swing';
      else if (s.isSleeping) anim = 'sleep';
      else if (s.activeEmote) anim = s.activeEmote;
      else if (p.isClimbing) anim = 'climb';
      else if (p.isHanging) anim = 'hang';
      else if (p.isGliding) anim = 'glide';
      else if (!p.grounded) anim = 'jump';
      else if (speed > 8.6) anim = 'run';
      else if (speed > 0.7) anim = 'walk';

      const supportY = supportHeightAt(p.x, p.y, p.z, s.biome, p.y).height;
      if (s.playerRig) {
        s.playerRig.root.position.set(p.x, p.y, p.z);
        s.playerRig.root.rotation.y = p.rotY;
        s.playerRig.heldFruit.visible = s.carryingFruit;
        animateGliderRig(s.playerRig, anim, elapsed, Math.min(1, speed / 12), p.squashX, p.squashY, p.y - supportY);
        s.playerRig.root.visible = !(gameState === 'playing' && s.cameraMode === 'first');
      }

      // Smoothly interpolate remote players & feed spatial audio positions
      peerAudioPos.clear();
      s.remoteRigs.forEach((entry, id) => {
        const prevX = entry.rig.root.position.x;
        const prevZ = entry.rig.root.position.z;
        entry.rig.root.position.lerp(entry.targetPos, 1 - Math.exp(-10 * dt));
        entry.rig.root.rotation.y = entry.targetRot;
        const movedSpeed = Math.hypot(entry.rig.root.position.x - prevX, entry.rig.root.position.z - prevZ) / Math.max(0.008, dt);
        const sameBiome = entry.data.biome === s.biome;
        entry.rig.root.visible = sameBiome;
        entry.rig.heldFruit.visible = Boolean(entry.data.carryingFruit);
        const rSupport = supportHeightAt(entry.rig.root.position.x, entry.rig.root.position.y, entry.rig.root.position.z, s.biome, entry.rig.root.position.y).height;
        animateGliderRig(entry.rig, entry.data.anim || 'idle', elapsed, Math.min(1, movedSpeed / 10), 1, 1, entry.rig.root.position.y - rSupport);
        peerAudioPos.set(id, {
          x: entry.rig.root.position.x,
          y: entry.rig.root.position.y,
          z: entry.rig.root.position.z,
          sameBiome,
        });
      });

      // Camera choreography
      if (gameState === 'title') {
        // Live World Camera Tour orbiting the lush giant treehouse lobby
        const tourAngle = elapsed * 0.14;
        camera.position.set(Math.sin(tourAngle) * 28, 13.5 + Math.sin(elapsed * 0.35) * 1.4, Math.cos(tourAngle) * 28);
        camera.lookAt(0, 5.8, 0);
      } else if (s.cameraMode === 'first') {
        camera.position.set(p.x, p.y + 0.95, p.z);
        _camForward.set(Math.sin(s.camYaw) * Math.cos(s.camPitch), -Math.sin(s.camPitch), Math.cos(s.camYaw) * Math.cos(s.camPitch)).normalize();
        _camTarget.copy(camera.position).add(_camForward);
        camera.lookAt(_camTarget);
      } else {
        const horiz = Math.cos(s.camPitch) * s.camDist;
        const vert = Math.sin(s.camPitch) * s.camDist + 1.8;
        _camDesired.set(
          p.x - Math.sin(s.camYaw) * horiz,
          Math.max(groundHeightAt(p.x, p.z, s.biome) + 1.1, p.y + vert),
          p.z - Math.cos(s.camYaw) * horiz,
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-8 * dt));
        _camTarget.set(p.x, p.y + 1.15, p.z);
        camera.lookAt(_camTarget);
      }

      // Spatial voice listener update
      if (propsRef.current.voiceRef.current && gameState === 'playing') {
        camera.getWorldDirection(_vecA);
        _vecB.set(p.x, p.y + 1.0, p.z);
        propsRef.current.voiceRef.current.updateSpatialPositions(
          { x: _vecB.x, y: _vecB.y, z: _vecB.z },
          { x: _vecA.x, y: _vecA.y, z: _vecA.z },
          peerAudioPos,
        );
      }

      // Network movement sync (~12 Hz)
      netTimer += dt;
      if (gameState === 'playing' && netTimer >= 0.08) {
        netTimer = 0;
        propsRef.current.socketRef.current?.emit('player_move', {
          x: Number(p.x.toFixed(2)),
          y: Number(p.y.toFixed(2)),
          z: Number(p.z.toFixed(2)),
          rotY: Number(p.rotY.toFixed(2)),
          anim,
          biome: s.biome,
          carryingFruit: s.carryingFruit,
        });
      }

      // Throttled HUD snapshot (~8 Hz)
      hudTimer += dt;
      if (hudTimer >= 0.125) {
        hudTimer = 0;
        const nearPP = s.biome === 'lobby' && s.pingPong.active && Math.hypot(p.x - PINGPONG_TABLE.cx, p.z - PINGPONG_TABLE.cz) < 8.5;
        propsRef.current.onHUDTick({
          biome: s.biome,
          cameraMode: s.cameraMode,
          anim,
          stamina: Math.round(p.stamina),
          isGliding: p.isGliding,
          isClimbing: p.isClimbing,
          isHanging: p.isHanging,
          isVineSwinging: p.isVineSwinging,
          isSwinging: p.isSwinging,
          isResting: s.isSleeping,
          carryingFruit: s.carryingFruit,
          playingPingPong: nearPP,
          nearbyPrompt,
          nearbyStationLabel,
          pingPong: { ...s.pingPong },
          minigame: { ...s.minigame },
        });
      }

      justPressed.clear();
      justReleased.clear();

      const gl = renderer.getContext();
      if (!contextLost && gl && !gl.isContextLost()) {
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || contextLost || gl.isContextLost() || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      try {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync && !gl.isContextLost()) gl.deleteSync(sync);
            return;
          }
          if (contextLost || gl.isContextLost()) {
            frameId = window.setTimeout(cb, 120);
            return;
          }
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      s.clearBots();
      s.world?.dispose();
      particleGeo.dispose();
      particles.forEach((pt) => (pt.mesh.material as THREE.Material).dispose());
      if (envRT) envRT.dispose();
      scene.environment = null;
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} data-testid="game-canvas-container" className="fixed inset-0 w-full h-full touch-none" />;
});

GameCanvas.displayName = 'GameCanvas';
