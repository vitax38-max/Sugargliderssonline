import * as THREE from 'three';
import type { BiomeType, ChessPieceType, ChessState, MinigameId } from '../types';
import {
  BIOME_HANG_BRANCHES,
  BIOME_META,
  BIOME_PLATFORMS,
  BIOME_PORTALS,
  BIOME_SWING_VINES,
  BIOME_TRUNKS,
  CUSTOM_STATIONS,
  LOBBY_SPOTS,
  MARIMBA_NOTES,
  groundHeightAt,
} from './worldData';
import {
  createBarkTexture,
  createChessBoardTexture,
  createGroundTexture,
  createNameTagSprite,
  createPingPongTexture,
  createSkyGradientTexture,
  createWoodTexture,
} from './textures';

export interface FruitItem {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  golden: boolean;
  collected: boolean;
  respawnTimer: number;
  baseY: number;
}

export interface BubbleItem {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vy: number;
  driftPhase: number;
  popped: boolean;
  respawnTimer: number;
}

export interface MarimbaBarItem {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  freq: number;
  baseY: number;
  pressTimer: number;
}

export interface MinigameObjective {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  done: boolean;
  radius: number;
  kind: 'hoop' | 'hider' | 'fruit' | 'checkpoint' | 'nectar' | 'ember' | 'totem';
}

export interface SwingVineRef {
  id: string;
  pivot: THREE.Group;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  length: number;
  idlePhase: number;
  angleX: number;
  angleZ: number;
}

export interface WorldRefs {
  group: THREE.Group;
  fruits: FruitItem[];
  bubbles: BubbleItem[];
  marimbaBars: MarimbaBarItem[];
  swingPivot: THREE.Group | null;
  vines: SwingVineRef[];
  fireFlames: THREE.Mesh[];
  fireLight: THREE.PointLight | null;
  pingPongBall: THREE.Mesh | null;
  chessPiecesGroup: THREE.Group | null;
  portalRings: THREE.Mesh[];
  patternLever: THREE.Group | null;
  weatherParticles: THREE.Points | null;
  lanterns: THREE.Mesh[];
  stationMeshes: Map<string, THREE.Mesh>;
  objectives: MinigameObjective[];
  dispose: () => void;
}

function makeMiniAccessory(value: string): THREE.Object3D {
  const g = new THREE.Group();
  if (value === 'leaf') {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x62ab4e, roughness: 0.55 }),
    );
    m.scale.set(0.7, 0.25, 1.3);
    g.add(m);
  } else if (value === 'crown') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe6b94c, roughness: 0.28, metalness: 0.8 });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.18, 8), mat));
  } else if (value === 'scarf') {
    g.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.07, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xcf5244, roughness: 0.8 }),
      ),
    );
  } else if (value === 'goggles') {
    g.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x4b99c4, roughness: 0.25, metalness: 0.5 }),
      ),
    );
  } else if (value === 'acorn') {
    g.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.75 }),
      ),
    );
  } else if (value === 'cape') {
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x634d9b, roughness: 0.7 }),
    );
    g.add(m);
  } else {
    g.add(
      new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16),
        new THREE.MeshStandardMaterial({ color: 0xd0c6b5, roughness: 0.6 }),
      ),
    );
  }
  return g;
}

export function buildWorld(scene: THREE.Scene, biome: BiomeType, maxAniso = 4): WorldRefs {
  const meta = BIOME_META[biome];
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  scene.background = new THREE.Color(meta.fogColor);
  scene.fog = new THREE.FogExp2(meta.fogColor, meta.fogDensity);

  // Sky gradient dome (expanded for larger worlds)
  const skyTex = track(createSkyGradientTexture(meta.skyTop, meta.skyHorizon));
  const skyGeo = track(new THREE.SphereGeometry(210, 24, 16));
  const skyMat = track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Moon or Sun disc in sky
  const orbMat = track(new THREE.MeshBasicMaterial({ color: biome === 'nocturnal' ? 0xdde9ff : 0xfff0c2, fog: false }));
  const orb = new THREE.Mesh(track(new THREE.SphereGeometry(biome === 'nocturnal' ? 7.5 : 10, 18, 12)), orbMat);
  orb.position.set(biome === 'nocturnal' ? -60 : 72, 82, -115);
  group.add(orb);

  // Expanded Terrain mesh following groundHeightAt (260x260)
  const terrainGeo = track(new THREE.PlaneGeometry(260, 260, 64, 64));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z, biome));
  }
  terrainGeo.computeVertexNormals();
  const groundTex = track(createGroundTexture(biome, maxAniso));
  groundTex.repeat.set(16, 16);
  const terrainMat = track(new THREE.MeshStandardMaterial({ map: groundTex, color: 0xffffff, roughness: 0.92 }));
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Shared materials
  const woodTex = track(createWoodTexture('#9b6d46', '#5e3d22', 4, 4, maxAniso));
  const woodMat = track(new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.78 }));
  const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.85 }));
  const barkTex = track(createBarkTexture(meta.trunkColor, maxAniso));
  const barkMat = track(new THREE.MeshStandardMaterial({ map: barkTex, color: 0xffffff, roughness: 0.92 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: meta.foliageColors[0], roughness: 0.74 }));
  const mushCapMat = track(new THREE.MeshStandardMaterial({ color: biome === 'nocturnal' ? 0x45c4b0 : 0xd65343, roughness: 0.5, emissive: biome === 'nocturnal' ? 0x164a47 : 0x220804 }));
  const mushStemMat = track(new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.8 }));
  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x7c807c, roughness: 0.9 }));
  const iceMat = track(new THREE.MeshStandardMaterial({ color: 0xb7dff0, roughness: 0.14, metalness: 0.15 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xe6b94c, roughness: 0.3, metalness: 0.75 }));
  const lanternMat = track(new THREE.MeshStandardMaterial({ color: 0xffe096, emissive: 0xf2a93b, emissiveIntensity: 1.4, roughness: 0.35 }));

  const lanterns: THREE.Mesh[] = [];
  const portalRings: THREE.Mesh[] = [];
  const vines: SwingVineRef[] = [];
  const stationMeshes = new Map<string, THREE.Mesh>();
  const marimbaBars: MarimbaBarItem[] = [];
  let swingPivot: THREE.Group | null = null;
  let fireLight: THREE.PointLight | null = null;
  const fireFlames: THREE.Mesh[] = [];
  let pingPongBall: THREE.Mesh | null = null;
  let chessPiecesGroup: THREE.Group | null = null;
  let patternLever: THREE.Group | null = null;

  // Build platforms from shared worldData
  const platforms = BIOME_PLATFORMS[biome] || [];
  platforms.forEach((p) => {
    if (p.id === 'pingpong_table' || p.id === 'chess_table' || p.id === 'marimba_stage') return;
    if (p.kind === 'mushroom') {
      const grp = new THREE.Group();
      const baseY = p.id === 'mush_3' ? LOBBY_SPOTS.treeDeckY : 0;
      const stemH = Math.max(0.6, p.y - baseY);
      const cap = new THREE.Mesh(track(new THREE.SphereGeometry(p.radius || 2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), mushCapMat);
      cap.scale.y = 0.5;
      cap.position.y = p.y - 0.1;
      cap.castShadow = true;
      cap.receiveShadow = true;
      const stem = new THREE.Mesh(track(new THREE.CylinderGeometry((p.radius || 2) * 0.32, (p.radius || 2) * 0.44, stemH, 12)), mushStemMat);
      stem.position.y = baseY + stemH / 2;
      grp.add(cap, stem);
      // Spots on mushroom cap
      const spotMat = track(new THREE.MeshBasicMaterial({ color: biome === 'nocturnal' ? 0xc0fff6 : 0xf7efe0 }));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const sp = new THREE.Mesh(track(new THREE.CircleGeometry(0.28, 8)), spotMat);
        sp.rotation.x = -Math.PI / 2;
        sp.position.set(Math.cos(a) * (p.radius || 2) * 0.5, p.y + 0.04, Math.sin(a) * (p.radius || 2) * 0.5);
        grp.add(sp);
      }
      grp.position.set(p.x, 0, p.z);
      group.add(grp);
    } else if (p.kind === 'ramp') {
      const rampLen = Math.hypot(p.rz * 2, 7.5);
      const ramp = new THREE.Mesh(track(new THREE.BoxGeometry(p.rx * 2, p.thickness, rampLen)), woodMat);
      ramp.position.set(p.x, p.y - 0.15, p.z);
      ramp.rotation.x = Math.atan2(7.5, p.rz * 2);
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      group.add(ramp);
      // Side handrails
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.7, rampLen)), darkWoodMat);
        rail.position.set(p.x + side * p.rx, p.y + 0.4, p.z);
        rail.rotation.x = Math.atan2(7.5, p.rz * 2);
        group.add(rail);
      }
    } else if (p.kind === 'ice') {
      const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(p.radius || 9.5, (p.radius || 9.5) + 0.5, 0.25, 28)), iceMat);
      disc.position.set(p.x, p.y - 0.1, p.z);
      disc.receiveShadow = true;
      group.add(disc);
    } else {
      const mat = p.kind === 'leaf' ? leafMat : p.kind === 'stone' ? stoneMat : woodMat;
      const mesh = p.round
        ? new THREE.Mesh(track(new THREE.CylinderGeometry(p.radius || p.rx, (p.radius || p.rx) * 0.94, p.thickness, 24)), mat)
        : new THREE.Mesh(track(new THREE.BoxGeometry(p.rx * 2, p.thickness, p.rz * 2)), mat);
      mesh.position.set(p.x, p.y - p.thickness / 2, p.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Railing posts on treehouse decks
      if (p.id === 'main_deck' || p.id === 'upper_deck') {
        const r = (p.radius || 10) - 0.25;
        const count = p.id === 'main_deck' ? 16 : 10;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const px = p.x + Math.cos(a) * r;
          const pz = p.z + Math.sin(a) * r;
          // Leave opening where ramp meets main_deck at (6.2, z > 10)
          if (p.id === 'main_deck' && pz > 8 && Math.abs(px - 6.2) < 3.4) continue;
          const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 1.35, 8)), darkWoodMat);
          post.position.set(px, p.y + 0.65, pz);
          post.castShadow = true;
          group.add(post);

          if (i % 4 === 0) {
            const lantern = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 10, 8)), lanternMat);
            lantern.position.set(px, p.y + 1.55, pz);
            group.add(lantern);
            lanterns.push(lantern);
          }
        }
      }
    }
  });

  // Build climbable trunks
  const trunks = BIOME_TRUNKS[biome] || [];
  trunks.forEach((tr, idx) => {
    const h = tr.topY - tr.baseY;
    const mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(tr.radius * 0.85, tr.radius * 1.12, h, 16)), barkMat);
    mesh.position.set(tr.x, tr.baseY + h / 2, tr.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Root buttresses
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + idx;
      const root = new THREE.Mesh(track(new THREE.ConeGeometry(tr.radius * 0.42, tr.radius * 1.6, 7)), barkMat);
      root.position.set(tr.x + Math.cos(a) * tr.radius * 0.92, tr.baseY + tr.radius * 0.45, tr.z + Math.sin(a) * tr.radius * 0.92);
      root.rotation.z = Math.cos(a) * -0.45;
      root.rotation.x = Math.sin(a) * 0.45;
      group.add(root);
    }

    // Lush canopy crown above trunk (high enough to frame the upper cabin clearly!)
    const crownCount = idx === 0 && biome === 'lobby' ? 9 : 4;
    for (let c = 0; c < crownCount; c++) {
      const cColor = meta.foliageColors[c % meta.foliageColors.length];
      const cMat = track(new THREE.MeshStandardMaterial({ color: cColor, roughness: 0.8 }));
      const rad = idx === 0 && biome === 'lobby' ? 5.2 + (c % 3) * 1.3 : 3.8 + (c % 2) * 1.2;
      const angle = (c / crownCount) * Math.PI * 2;
      const spread = c === 0 ? 0 : tr.radius * 2.15;
      const puff = new THREE.Mesh(track(new THREE.DodecahedronGeometry(rad, 1)), cMat);
      puff.scale.set(1.15, 0.68, 1.15);
      puff.position.set(tr.x + Math.cos(angle) * spread, tr.topY + (c === 0 ? 3.2 : 0.6), tr.z + Math.sin(angle) * spread);
      puff.castShadow = true;
      group.add(puff);
    }
  });

  // Render hangable horizontal branches in ALL biomes
  (BIOME_HANG_BRANCHES[biome] || []).forEach((br) => {
    const bGrp = new THREE.Group();
    const bMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.34, br.length, 10)), barkMat);
    bMesh.rotation.z = Math.PI / 2;
    bMesh.castShadow = true;
    bGrp.add(bMesh);
    // Mossy leafy grip markers showing hang points
    for (const ox of [-br.length * 0.25, 0, br.length * 0.25]) {
      const moss = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.32, 0.06, 6, 12)),
        track(new THREE.MeshBasicMaterial({ color: biome === 'nocturnal' ? 0x5ef2d8 : 0x9cd96b })),
      );
      moss.rotation.y = Math.PI / 2;
      moss.position.x = ox;
      bGrp.add(moss);
    }
    bGrp.position.set(br.x, br.y, br.z);
    bGrp.rotation.y = br.rotY;
    group.add(bGrp);
  });

  // Render animated pendulum swinging vines in ALL biomes
  (BIOME_SWING_VINES[biome] || []).forEach((vn, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(vn.anchorX, vn.anchorY, vn.anchorZ);
    const vineMat = track(
      new THREE.MeshStandardMaterial({
        color: vn.color,
        roughness: 0.65,
        emissive: biome === 'nocturnal' ? vn.color : '#1b3514',
        emissiveIntensity: biome === 'nocturnal' ? 0.55 : 0.12,
      }),
    );
    const rope = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, vn.length, 8)), vineMat);
    rope.position.y = -vn.length / 2;
    rope.castShadow = true;
    pivot.add(rope);
    // Decorative leaves along the vine
    for (let li = 1; li <= 4; li++) {
      const leaf = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.34, 0)), leafMat);
      leaf.scale.set(1.2, 0.35, 0.7);
      leaf.position.set(li % 2 === 0 ? 0.22 : -0.22, -vn.length * (li * 0.19), 0);
      leaf.rotation.z = li % 2 === 0 ? -0.5 : 0.5;
      pivot.add(leaf);
    }
    // Glowing grab ring at bottom of vine
    const grip = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.45, 0.09, 8, 16)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xf4c15d,
          emissive: 0xd99b26,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        }),
      ),
    );
    grip.position.y = -vn.length;
    pivot.add(grip);
    // Anchor branch crossbar so vine hangs naturally
    const capKnot = new THREE.Mesh(track(new THREE.SphereGeometry(0.36, 8, 6)), barkMat);
    pivot.add(capKnot);
    group.add(pivot);
    vines.push({
      id: vn.id,
      pivot,
      anchorX: vn.anchorX,
      anchorY: vn.anchorY,
      anchorZ: vn.anchorZ,
      length: vn.length,
      idlePhase: idx * 1.17,
      angleX: 0,
      angleZ: 0,
    });
  });

  // Ring of lush perimeter trees with two-tier canopies (110 instanced trees!)
  const treeCount = 110;
  const trunkGeoInst = track(new THREE.CylinderGeometry(0.68, 1.12, 12.5, 8));
  const foliageGeoInst = track(new THREE.DodecahedronGeometry(4.6, 0));
  const crownTopGeoInst = track(new THREE.DodecahedronGeometry(3.2, 0));
  const trunkInst = new THREE.InstancedMesh(trunkGeoInst, barkMat, treeCount);
  const foliageMatInst = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
  const foliageInst = new THREE.InstancedMesh(foliageGeoInst, foliageMatInst, treeCount);
  const crownTopInst = new THREE.InstancedMesh(crownTopGeoInst, foliageMatInst, treeCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const ring = i % 3;
    const angle = (i / treeCount) * Math.PI * 2 + ring * 0.14;
    const dist = (ring === 0 ? 52 : ring === 1 ? 72 : 94) + (i % 5) * 4.2;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const gy = groundHeightAt(x, z, biome);
    const sc = 0.82 + (i % 4) * 0.22;
    dummy.position.set(x, gy + 5.8 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, gy + 12.4 * sc, z);
    dummy.scale.set(sc * 1.18, sc * (biome === 'snowy' ? 1.55 : 0.92), sc * 1.18);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, gy + (biome === 'snowy' ? 16.5 : 15.2) * sc, z);
    dummy.scale.set(sc * 0.88, sc * (biome === 'snowy' ? 1.3 : 0.85), sc * 0.88);
    dummy.updateMatrix();
    crownTopInst.setMatrixAt(i, dummy.matrix);

    col.set(meta.foliageColors[i % meta.foliageColors.length]);
    col.offsetHSL(0, 0, ((i % 3) - 1) * 0.04);
    foliageInst.setColorAt(i, col);
    col.offsetHSL(0, 0, 0.06);
    crownTopInst.setColorAt(i, col);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  crownTopInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  if (crownTopInst.instanceColor) crownTopInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  crownTopInst.computeBoundingSphere();
  group.add(trunkInst, foliageInst, crownTopInst);

  // Lush ground fern/bush clusters (InstancedMesh)
  const bushCount = 64;
  const bushGeo = track(new THREE.DodecahedronGeometry(1.05, 0));
  const bushMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  for (let i = 0; i < bushCount; i++) {
    const a = (i / bushCount) * Math.PI * 2 + (i % 7) * 0.13;
    const d = 24 + (i % 6) * 8.2;
    const bx = Math.cos(a) * d;
    const bz = Math.sin(a) * d;
    dummy.position.set(bx, groundHeightAt(bx, bz, biome) + 0.45, bz);
    const s = 0.7 + (i % 3) * 0.42;
    dummy.scale.set(s * 1.35, s * 0.65, s * 1.2);
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    col.set(meta.foliageColors[(i + 1) % meta.foliageColors.length]);
    bushInst.setColorAt(i, col);
  }
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  // Decorative boulders scattered around the wider world
  const rockGeo = track(new THREE.DodecahedronGeometry(1.25, 0));
  const rockInst = new THREE.InstancedMesh(rockGeo, stoneMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.25;
    const d = 32 + (i % 5) * 9.5;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    dummy.position.set(x, groundHeightAt(x, z, biome) + 0.35, z);
    const s = 0.7 + (i % 3) * 0.48;
    dummy.scale.set(s * 1.3, s * 0.78, s);
    dummy.rotation.set(i * 0.3, a, 0);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // LOBBY-ONLY COZY TREEHOUSE ATTRACTIONS
  if (biome === 'lobby') {
    // Cozy wooden cabin wrapping around the upper lookout deck
    const cabin = new THREE.Group();
    const walls = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 4.0, 7.8)), woodMat);
    walls.position.y = 2.0;
    walls.castShadow = true;
    walls.receiveShadow = true;
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(7.2, 3.8, 4)), track(new THREE.MeshStandardMaterial({ color: 0xb85239, roughness: 0.72 })));
    roof.position.y = 5.8;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 2.2, 0.95)), stoneMat);
    chimney.position.set(2.4, 5.8, -1.8);
    chimney.castShadow = true;
    // Timber corner posts
    for (const cx of [-4.15, 4.15]) {
      for (const cz of [-3.95, 3.95]) {
        const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 4.15, 0.36)), darkWoodMat);
        beam.position.set(cx, 2.05, cz);
        cabin.add(beam);
      }
    }
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 2.35, 0.22)), darkWoodMat);
    door.position.set(0, 1.18, 3.94);
    const doorHandle = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), goldMat);
    doorHandle.position.set(0.5, 1.12, 4.1);
    const winL = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 1.15, 0.18)), lanternMat);
    winL.position.set(-2.35, 2.2, 3.94);
    const winR = winL.clone();
    winR.position.x = 2.35;
    const winSideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.1, 1.3)), lanternMat);
    winSideL.position.set(-4.14, 2.2, 0);
    const winSideR = winSideL.clone();
    winSideR.position.x = 4.14;
    // Porch awning & hanging lantern
    const awning = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.18, 1.35)), darkWoodMat);
    awning.position.set(0, 2.85, 4.4);
    awning.rotation.x = 0.22;
    const porchLantern = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 10, 8)), lanternMat);
    porchLantern.position.set(0, 2.45, 4.75);
    lanterns.push(porchLantern);
    cabin.add(walls, roof, chimney, door, doorHandle, winL, winR, winSideL, winSideR, awning, porchLantern);
    cabin.position.set(0, LOBBY_SPOTS.highDeckY, 0);
    group.add(cabin);

    // Decorative wildflowers scattered softly across the expanded glade
    const flowerCount = 84;
    const flowerGeo = track(new THREE.CylinderGeometry(0.24, 0.09, 0.16, 6));
    const flowerMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const fColors = [0xffcf5c, 0xf28b82, 0xf6efe4, 0x9cd9ff, 0xf7a4c4];
    const fDummy = new THREE.Object3D();
    const fCol = new THREE.Color();
    for (let i = 0; i < flowerCount; i++) {
      const a = (i / flowerCount) * Math.PI * 2 + (i % 5) * 0.12;
      const d = 17 + (i % 6) * 6.5;
      const fx = Math.cos(a) * d;
      const fz = Math.sin(a) * d;
      fDummy.position.set(fx, groundHeightAt(fx, fz, biome) + 0.12, fz);
      fDummy.scale.setScalar(0.75 + (i % 3) * 0.25);
      fDummy.rotation.set(0, a, 0);
      fDummy.updateMatrix();
      flowerInst.setMatrixAt(i, fDummy.matrix);
      fCol.set(fColors[i % fColors.length]);
      flowerInst.setColorAt(i, fCol);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    flowerInst.computeBoundingSphere();
    group.add(flowerInst);

    // Secondary west lookout hut on west_tower_deck
    const lookoutHut = new THREE.Group();
    const lhRoof = new THREE.Mesh(track(new THREE.ConeGeometry(4.8, 3.0, 6)), track(new THREE.MeshStandardMaterial({ color: 0x3b7a57, roughness: 0.72 })));
    lhRoof.position.y = 4.5;
    lookoutHut.add(lhRoof);
    for (let pi = 0; pi < 6; pi++) {
      const pa = (pi / 6) * Math.PI * 2;
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 3.6, 8)), darkWoodMat);
      post.position.set(Math.cos(pa) * 3.8, 1.8, Math.sin(pa) * 3.8);
      lookoutHut.add(post);
    }
    const lhLantern = new THREE.Mesh(track(new THREE.SphereGeometry(0.35, 10, 8)), lanternMat);
    lhLantern.position.y = 3.0;
    lanterns.push(lhLantern);
    lookoutHut.add(lhLantern);
    lookoutHut.position.set(-34, 9.0, -12);
    group.add(lookoutHut);

    // Cozy picnic blanket, basket & benches on SE deck (26, 0.3, 22)
    const blanket = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.6, 0.08, 4.4)),
      track(new THREE.MeshStandardMaterial({ color: 0xcf5948, roughness: 0.92 })),
    );
    blanket.position.set(26, 0.36, 22);
    const basket = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.65, 0.85)), woodMat);
    basket.position.set(26.4, 0.72, 22.1);
    const picnicLantern = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 10, 8)), lanternMat);
    picnicLantern.position.set(24.6, 0.68, 21.1);
    lanterns.push(picnicLantern);
    group.add(blanket, basket, picnicLantern);

    // Glowing string lights connecting main treehouse to side towers
    for (const [endX, endZ] of [[-34, -12], [34, -10], [0, -42]]) {
      for (let sIdx = 1; sIdx <= 6; sIdx++) {
        const t = sIdx / 7;
        const lx = endX * t;
        const lz = endZ * t;
        const ly = 12.2 - Math.sin(t * Math.PI) * 2.1;
        const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 8, 6)), lanternMat);
        bulb.position.set(lx, ly, lz);
        group.add(bulb);
      }
    }

    // Wooden boardwalk stepping stones from spawn toward campfire & portals
    for (let si = 0; si < 7; si++) {
      const stone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 0.95, 0.14, 10)), stoneMat);
      stone.position.set((si % 2 === 0 ? -0.35 : 0.35), 0.07, 23 - si * 1.1);
      stone.receiveShadow = true;
      group.add(stone);
    }

    // Campfire at (0, 0, 10)
    const cf = LOBBY_SPOTS.campfire;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.32, 0)), stoneMat);
      st.position.set(cf.x + Math.cos(a) * 1.15, 0.2, cf.z + Math.sin(a) * 1.15);
      group.add(st);
    }
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 1.9, 7)), darkWoodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i * Math.PI) / 4;
      log.position.set(cf.x, 0.22, cf.z);
      group.add(log);
    }
    const flameColors = [0xff6b2b, 0xffaa2b, 0xffe47a];
    flameColors.forEach((fc, idx) => {
      const f = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.65 - idx * 0.17, 1.6 - idx * 0.3, 7)),
        track(new THREE.MeshBasicMaterial({ color: fc, transparent: true, opacity: 0.9 - idx * 0.12 })),
      );
      f.position.set(cf.x, 0.85 + idx * 0.14, cf.z);
      group.add(f);
      fireFlames.push(f);
    });
    fireLight = new THREE.PointLight(0xffa44a, 14, 18);
    fireLight.position.set(cf.x, 2.2, cf.z);
    group.add(fireLight);

    // Log seats around campfire
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const seat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.38, 2.2, 8)), woodMat);
      seat.rotation.z = Math.PI / 2;
      seat.rotation.y = a + Math.PI / 2;
      seat.position.set(cf.x + Math.cos(a) * 3.1, 0.34, cf.z + Math.sin(a) * 3.1);
      seat.castShadow = true;
      group.add(seat);
    }
    const cfLabel = createNameTagSprite('Fogata');
    cfLabel.position.set(cf.x, 2.9, cf.z);
    group.add(cfLabel);

    // Functional Swing Set at (14, 0, 12)
    const sw = LOBBY_SPOTS.swings;
    const swFrame = new THREE.Group();
    swFrame.position.set(sw.x, 0, sw.z);
    for (const side of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 5.4, 8)), darkWoodMat);
        leg.position.set(side * 2.2, 2.4, tilt * 1.1);
        leg.rotation.x = tilt * -0.4;
        leg.castShadow = true;
        swFrame.add(leg);
      }
    }
    const crossbar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 5.2, 8)), darkWoodMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.y = 4.6;
    swFrame.add(crossbar);

    swingPivot = new THREE.Group();
    swingPivot.position.set(0, 4.5, 0);
    const ropeMat = track(new THREE.MeshStandardMaterial({ color: 0xd4bb8d, roughness: 0.9 }));
    for (const rx of [-0.75, 0.75]) {
      const rope = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 3.2, 6)), ropeMat);
      rope.position.set(rx, -1.6, 0);
      swingPivot.add(rope);
    }
    const seatPlank = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.16, 0.8)), woodMat);
    seatPlank.position.y = -3.2;
    seatPlank.castShadow = true;
    swingPivot.add(seatPlank);
    swFrame.add(swingPivot);
    const swLabel = createNameTagSprite('Columpio [E]');
    swLabel.position.set(sw.x, 5.7, sw.z);
    group.add(swFrame, swLabel);

    // Functional Ping Pong Table at (14, 0, -2)
    const pp = LOBBY_SPOTS.pingPong;
    const ppTex = track(createPingPongTexture(maxAniso));
    const ppTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.0, 0.2, 7.2)),
      track(new THREE.MeshStandardMaterial({ map: ppTex, color: 0xffffff, roughness: 0.42 })),
    );
    ppTop.position.set(pp.x, 1.1, pp.z);
    ppTop.castShadow = true;
    ppTop.receiveShadow = true;
    group.add(ppTop);
    for (const lx of [-1.6, 1.6]) {
      for (const lz of [-3.0, 3.0]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 1.05, 8)), darkWoodMat);
        leg.position.set(pp.x + lx, 0.52, pp.z + lz);
        group.add(leg);
      }
    }
    const net = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.1, 0.4, 0.06)),
      track(new THREE.MeshStandardMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.78 })),
    );
    net.position.set(pp.x, 1.4, pp.z);
    group.add(net);
    pingPongBall = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.16, 12, 10)),
      track(new THREE.MeshStandardMaterial({ color: 0xffd25a, emissive: 0x6b4700, roughness: 0.2 })),
    );
    pingPongBall.position.set(pp.x, 2.0, pp.z);
    group.add(pingPongBall);
    // Decorative wooden paddles resting on each side of the table
    for (const side of [-1, 1]) {
      const paddle = new THREE.Group();
      const blade = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 14)),
        track(new THREE.MeshStandardMaterial({ color: side === 1 ? 0xc44336 : 0x2b2d34, roughness: 0.5 })),
      );
      const handle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.07, 0.38, 8)), woodMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0, 0, 0.42 * side);
      paddle.add(blade, handle);
      paddle.position.set(pp.x + side * 0.9, 1.24, pp.z + side * 2.8);
      paddle.rotation.y = side * 0.45;
      group.add(paddle);
    }
    const ppLabel = createNameTagSprite('Ping Pong [E]');
    ppLabel.position.set(pp.x, 3.1, pp.z);
    group.add(ppLabel);

    // Functional Chess Table at (-14, 0, -3)
    const ch = LOBBY_SPOTS.chess;
    const chTex = track(createChessBoardTexture(maxAniso));
    const chTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.8, 0.24, 3.8)),
      track(new THREE.MeshStandardMaterial({ map: chTex, color: 0xffffff, roughness: 0.55 })),
    );
    chTop.position.set(ch.x, 0.9, ch.z);
    chTop.castShadow = true;
    chTop.receiveShadow = true;
    const chPed = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.85, 0.85, 10)), darkWoodMat);
    chPed.position.set(ch.x, 0.42, ch.z);
    group.add(chTop, chPed);
    chessPiecesGroup = new THREE.Group();
    chessPiecesGroup.position.set(ch.x, 1.04, ch.z);
    group.add(chessPiecesGroup);
    const chLabel = createNameTagSprite('Ajedrez [E]');
    chLabel.position.set(ch.x, 2.8, ch.z);
    group.add(chLabel);

    // Musical Marimba at (0, 0, -13)
    const mb = LOBBY_SPOTS.marimba;
    const mbFrame = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.3, 3.2)), darkWoodMat);
    mbFrame.position.set(mb.x, 0.15, mb.z);
    mbFrame.receiveShadow = true;
    group.add(mbFrame);
    MARIMBA_NOTES.forEach((n, idx) => {
      const bx = mb.x - 4.9 + idx * 1.4;
      const barLen = 2.6 - idx * 0.12;
      const bar = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.12, 0.28, barLen)),
        track(new THREE.MeshStandardMaterial({ color: n.color, roughness: 0.38, emissive: n.color, emissiveIntensity: 0.1 })),
      );
      bar.position.set(bx, 0.42, mb.z);
      bar.castShadow = true;
      group.add(bar);
      marimbaBars.push({ mesh: bar, x: bx, y: 0.42, z: mb.z, freq: n.freq, baseY: 0.42, pressTimer: 0 });
    });
    const mbLabel = createNameTagSprite('Marimba Musical');
    mbLabel.position.set(mb.x, 2.2, mb.z);
    group.add(mbLabel);

    // Cozy Rest Hammocks with wooden posts & fabric sling on main canopy deck
    [LOBBY_SPOTS.hammockA, LOBBY_SPOTS.hammockB].forEach((hm, idx) => {
      const hGrp = new THREE.Group();
      const fabricColor = idx === 0 ? 0xd98a5f : 0x5c9b8a;
      const fabricMat = track(new THREE.MeshStandardMaterial({ color: fabricColor, roughness: 0.88, side: THREE.DoubleSide }));
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 1.8, 8)), darkWoodMat);
        post.position.set(side * 1.8, 0.88, 0);
        post.castShadow = true;
        hGrp.add(post);
      }
      // Curved woven hammock sling hanging downward between posts
      const sling = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.95, 2.8, 14, 1, true, Math.PI * 0.22, Math.PI * 0.56)), fabricMat);
      sling.rotation.z = -Math.PI / 2;
      sling.position.y = 1.48;
      sling.castShadow = true;
      // Soft head cushion resting inside sling
      const pillow = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.22, 0.58, 6, 10)),
        track(new THREE.MeshStandardMaterial({ color: 0xf4ead6, roughness: 0.9 })),
      );
      pillow.rotation.x = Math.PI / 2;
      pillow.position.set(-0.92, 0.82, 0);
      hGrp.add(sling, pillow);
      hGrp.position.set(hm.x, hm.y, hm.z);
      hGrp.rotation.y = idx === 0 ? 0.45 : -0.45;
      group.add(hGrp);

      const lbl = createNameTagSprite('Descanso [E]');
      lbl.position.set(hm.x, hm.y + 2.35, hm.z);
      group.add(lbl);
    });

    // PHYSICAL CUSTOMIZATION GLADE (Glider walks onto buttons, bowls, coat racks & lever!)
    const mir = LOBBY_SPOTS.mirror;
    const mirrorFrame = new THREE.Group();
    mirrorFrame.position.set(mir.x, 0, mir.z);
    mirrorFrame.rotation.y = Math.PI * 0.42;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 4.4, 0.35)), darkWoodMat);
    frame.position.y = 2.2;
    frame.castShadow = true;
    const glass = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.15, 3.7)),
      track(new THREE.MeshStandardMaterial({ color: 0xdbeff5, metalness: 0.92, roughness: 0.06 })),
    );
    glass.position.set(0, 2.2, 0.19);
    mirrorFrame.add(frame, glass);
    group.add(mirrorFrame);
    const mirLabel = createNameTagSprite('Estación de Estilo');
    mirLabel.position.set(mir.x, 5.1, mir.z);
    group.add(mirLabel);

    CUSTOM_STATIONS.forEach((st) => {
      if (st.kind === 'mirror') return;
      if (st.kind === 'fur' || st.kind === 'belly' || st.kind === 'eye') {
        const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.78, 0.24, 14)), woodMat);
        rim.position.set(st.x, 0.12, st.z);
        const pad = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.54, 0.54, 0.18, 14)),
          track(new THREE.MeshStandardMaterial({ color: st.color || '#ffffff', roughness: st.kind === 'eye' ? 0.12 : 0.6 })),
        );
        pad.position.set(st.x, 0.25, st.z);
        group.add(rim, pad);
        stationMeshes.set(st.id, pad);
      } else if (st.kind === 'pattern') {
        const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.85, 0.28, 12)), stoneMat);
        base.position.set(st.x, 0.14, st.z);
        patternLever = new THREE.Group();
        patternLever.position.set(st.x, 0.3, st.z);
        const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8)), goldMat);
        rod.position.y = 0.6;
        const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), goldMat);
        knob.position.y = 1.25;
        patternLever.add(rod, knob);
        patternLever.rotation.z = -0.35;
        group.add(base, patternLever);
        const lbl = createNameTagSprite('Patrón');
        lbl.position.set(st.x, 2.2, st.z);
        group.add(lbl);
        stationMeshes.set(st.id, base);
      } else if (st.kind === 'ear') {
        const pad = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.72, 0.82, 0.28, 12)),
          track(new THREE.MeshStandardMaterial({ color: 0xe69e97, roughness: 0.6 })),
        );
        pad.position.set(st.x, 0.14, st.z);
        group.add(pad);
        const lbl = createNameTagSprite('Orejas');
        lbl.position.set(st.x, 1.8, st.z);
        group.add(lbl);
        stationMeshes.set(st.id, pad);
      } else if (st.kind === 'accessory') {
        const pad = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.68, 0.74, 0.22, 12)),
          track(new THREE.MeshStandardMaterial({ color: st.color || '#888888', roughness: 0.55 })),
        );
        pad.position.set(st.x, 0.11, st.z);
        const preview = makeMiniAccessory(st.value);
        preview.position.set(st.x, 1.15, st.z);
        group.add(pad, preview);
        stationMeshes.set(st.id, pad);
      }
    });

    // Giant Biome Portals Arc at north edge
    BIOME_PORTALS.forEach((pt) => {
      const arch = new THREE.Group();
      arch.position.set(pt.x, 0, pt.z);
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(2.3, 0.34, 10, 26)),
        track(new THREE.MeshStandardMaterial({ color: 0x676b69, roughness: 0.85 })),
      );
      ring.position.y = 2.6;
      const swirl = new THREE.Mesh(
        track(new THREE.CircleGeometry(2.0, 24)),
        track(new THREE.MeshBasicMaterial({ color: pt.color, transparent: true, opacity: 0.68, side: THREE.DoubleSide })),
      );
      swirl.position.y = 2.6;
      arch.add(ring, swirl);
      const lbl = createNameTagSprite(pt.name);
      lbl.position.set(0, 5.6, 0);
      arch.add(lbl);
      group.add(arch);
      portalRings.push(swirl);
    });
  } else {
    // Return Portal to Treehouse Lobby in every biome
    const ret = new THREE.Group();
    ret.position.set(0, groundHeightAt(0, 14, biome), 14);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(2.2, 0.3, 10, 22)), stoneMat);
    ring.position.y = 2.5;
    const swirl = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.9, 20)),
      track(new THREE.MeshBasicMaterial({ color: 0x68c474, transparent: true, opacity: 0.7, side: THREE.DoubleSide })),
    );
    swirl.position.y = 2.5;
    const lbl = createNameTagSprite('Volver a Casa del Árbol');
    lbl.position.set(0, 5.3, 0);
    ret.add(ring, swirl, lbl);
    group.add(ret);
    portalRings.push(swirl);

    // Rich biome-specific landmarks in every forest map
    if (biome === 'tropical') {
      // Turquoise lagoon & lily pads
      const lagoon = new THREE.Mesh(
        track(new THREE.CircleGeometry(11.5, 28)),
        track(new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.12, metalness: 0.25 })),
      );
      lagoon.rotation.x = -Math.PI / 2;
      lagoon.position.set(-18, -0.02, -14);
      group.add(lagoon);
      for (let lp = 0; lp < 8; lp++) {
        const la = (lp / 8) * Math.PI * 2;
        const pad = new THREE.Mesh(track(new THREE.CircleGeometry(0.95, 12)), leafMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(-18 + Math.cos(la) * 6.2, 0.04, -14 + Math.sin(la) * 5.8);
        group.add(pad);
      }
      // Ancient stone temple arch
      const arch = new THREE.Group();
      for (const side of [-4.2, 4.2]) {
        const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 8.5, 1.6)), stoneMat);
        pillar.position.set(side, 4.25, 0);
        arch.add(pillar);
      }
      const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(11.2, 1.5, 2.1)), stoneMat);
      lintel.position.set(0, 8.8, 0);
      arch.add(lintel);
      arch.position.set(0, 0, -34);
      group.add(arch);
    } else if (biome === 'nocturnal') {
      // Starlight glowing pond
      const pond = new THREE.Mesh(
        track(new THREE.CircleGeometry(9.5, 26)),
        track(new THREE.MeshBasicMaterial({ color: 0x2f5f9e, transparent: true, opacity: 0.85 })),
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(16, -0.02, 6);
      group.add(pond);
      // Bioluminescent mushroom groves (22 clusters)
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const d = 14 + (i % 4) * 10.5;
        const mx = Math.cos(a) * d;
        const mz = Math.sin(a) * d;
        const my = groundHeightAt(mx, mz, biome);
        const cap = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.95 + (i % 3) * 0.38, 12, 8)),
          track(new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x5af2d6 : 0x8ea4ff })),
        );
        cap.scale.y = 0.45;
        cap.position.set(mx, my + 1.35, mz);
        const st = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.3, 1.35, 8)), mushStemMat);
        st.position.set(mx, my + 0.68, mz);
        group.add(cap, st);
      }
    } else if (biome === 'autumn') {
      // Pumpkin patch & warm rustic lanterns
      const pumpkinMat = track(new THREE.MeshStandardMaterial({ color: 0xe67222, roughness: 0.65 }));
      for (let i = 0; i < 14; i++) {
        const px = 14 + (i % 5) * 3.1;
        const pz = 14 + Math.floor(i / 5) * 3.2;
        const pk = new THREE.Mesh(track(new THREE.SphereGeometry(0.68 + (i % 2) * 0.24, 10, 8)), pumpkinMat);
        pk.scale.y = 0.72;
        pk.position.set(px, groundHeightAt(px, pz, biome) + 0.45, pz);
        group.add(pk);
      }
      // Rustic wooden windmill tower landmark
      const millBase = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 3.8, 12, 8)), woodMat);
      millBase.position.set(-22, 6, 18);
      const millRoof = new THREE.Mesh(track(new THREE.ConeGeometry(3.2, 3.2, 8)), track(new THREE.MeshStandardMaterial({ color: 0x993e2e, roughness: 0.75 })));
      millRoof.position.set(-22, 13.5, 18);
      group.add(millBase, millRoof);
    } else if (biome === 'snowy') {
      // Cozy glowing igloo & 3 charming snowmen
      const snowMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f9fc, roughness: 0.85 }));
      const igloo = new THREE.Mesh(track(new THREE.SphereGeometry(4.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), snowMat);
      igloo.position.set(-22, groundHeightAt(-22, 12, biome), 12);
      const iglooDoor = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 2.1, 2.2)), lanternMat);
      iglooDoor.position.set(-18.2, groundHeightAt(-18.2, 12, biome) + 1.0, 12);
      group.add(igloo, iglooDoor);
      [[-8, 6], [28, 10], [-14, -22]].forEach(([sx, sz]) => {
        const sy = groundHeightAt(sx, sz, biome);
        const s1 = new THREE.Mesh(track(new THREE.SphereGeometry(0.95, 10, 8)), snowMat);
        s1.position.set(sx, sy + 0.85, sz);
        const s2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 10, 8)), snowMat);
        s2.position.set(sx, sy + 2.1, sz);
        const s3 = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 10, 8)), snowMat);
        s3.position.set(sx, sy + 3.0, sz);
        const scarf = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.5, 0.12, 6, 12)),
          track(new THREE.MeshStandardMaterial({ color: 0xcf4a3d })),
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.position.set(sx, sy + 2.6, sz);
        group.add(s1, s2, s3, scarf);
      });
      // Ice arch spanning the frozen pond
      const iceArch = new THREE.Mesh(track(new THREE.TorusGeometry(8.5, 0.85, 8, 22, Math.PI)), iceMat);
      iceArch.position.set(14, 0, -10);
      group.add(iceArch);
    }
  }

  // Collectible Fruits across the larger map (24 fruits)
  const fruits: FruitItem[] = [];
  const fruitCount = 24;
  const redFruitMat = track(new THREE.MeshStandardMaterial({ color: 0xe3543d, roughness: 0.35, emissive: 0x3b0f05 }));
  const goldFruitMat = track(new THREE.MeshStandardMaterial({ color: 0xf4c14e, roughness: 0.25, metalness: 0.55, emissive: 0x4d3400 }));
  for (let i = 0; i < fruitCount; i++) {
    const a = (i / fruitCount) * Math.PI * 2;
    const d = 10 + (i % 5) * 9.2;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const golden = i % 4 === 0;
    const fg = new THREE.Group();
    const berry = new THREE.Mesh(track(new THREE.SphereGeometry(0.38, 12, 10)), golden ? goldFruitMat : redFruitMat);
    const leaf = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.06, 0.28)), leafMat);
    leaf.position.set(0.1, 0.36, 0);
    fg.add(berry, leaf);
    const baseY = groundHeightAt(x, z, biome) + 1.2 + (i % 3 === 0 ? 2.4 : 0);
    fg.position.set(x, baseY, z);
    group.add(fg);
    fruits.push({ mesh: fg, x, y: baseY, z, golden, collected: false, respawnTimer: 0, baseY });
  }

  // Floating soap bubbles to chase and pop (16 bubbles)
  const bubbles: BubbleItem[] = [];
  const bubbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8f5ff,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      emissive: 0x4c9cb8,
      emissiveIntensity: 0.25,
    }),
  );
  for (let i = 0; i < 16; i++) {
    const bx = Math.sin(i * 1.9) * 28;
    const bz = Math.cos(i * 1.4) * 26;
    const by = 1.9 + (i % 5) * 1.8;
    const b = new THREE.Mesh(track(new THREE.SphereGeometry(0.45 + (i % 3) * 0.14, 14, 12)), bubbleMat);
    b.position.set(bx, by, bz);
    group.add(b);
    bubbles.push({ mesh: b, x: bx, y: by, z: bz, vy: 0.35, driftPhase: i * 0.9, popped: false, respawnTimer: 0 });
  }

  // Atmospheric particles (fireflies / autumn leaves / snow / pollen)
  let weatherParticles: THREE.Points | null = null;
  const pCount = 120;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 76;
    pPos[i * 3 + 1] = 0.8 + Math.random() * 20;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 76;
  }
  const pGeo = track(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pColor =
    biome === 'nocturnal' ? 0x9ef7b0 : biome === 'autumn' ? 0xe88b35 : biome === 'snowy' ? 0xffffff : 0xf7e39c;
  const pMat = track(
    new THREE.PointsMaterial({
      color: pColor,
      size: biome === 'snowy' ? 0.32 : biome === 'nocturnal' ? 0.28 : 0.22,
      transparent: true,
      opacity: 0.82,
    }),
  );
  weatherParticles = new THREE.Points(pGeo, pMat);
  group.add(weatherParticles);

  scene.add(group);

  return {
    group,
    fruits,
    bubbles,
    marimbaBars,
    swingPivot,
    vines,
    fireFlames,
    fireLight,
    pingPongBall,
    chessPiecesGroup,
    portalRings,
    patternLever,
    weatherParticles,
    lanterns,
    stationMeshes,
    objectives: [],
    dispose: () => {
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}

function createChessPieceGeometry(type: ChessPieceType): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  if (type === 'p') {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0.11, 0.04), new THREE.Vector2(0.06, 0.18), new THREE.Vector2(0.075, 0.24), new THREE.Vector2(0.06, 0.29), new THREE.Vector2(0, 0.32));
  } else if (type === 'r') {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.125, 0), new THREE.Vector2(0.12, 0.06), new THREE.Vector2(0.085, 0.28), new THREE.Vector2(0.115, 0.34), new THREE.Vector2(0.115, 0.42), new THREE.Vector2(0, 0.42));
  } else if (type === 'n') {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.125, 0), new THREE.Vector2(0.11, 0.07), new THREE.Vector2(0.075, 0.22), new THREE.Vector2(0.09, 0.34), new THREE.Vector2(0.04, 0.42), new THREE.Vector2(0, 0.42));
  } else if (type === 'b') {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0), new THREE.Vector2(0.1, 0.06), new THREE.Vector2(0.06, 0.24), new THREE.Vector2(0.09, 0.35), new THREE.Vector2(0.04, 0.45), new THREE.Vector2(0, 0.48));
  } else if (type === 'q') {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.135, 0), new THREE.Vector2(0.12, 0.07), new THREE.Vector2(0.07, 0.32), new THREE.Vector2(0.115, 0.46), new THREE.Vector2(0.05, 0.54), new THREE.Vector2(0, 0.56));
  } else {
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.125, 0.08), new THREE.Vector2(0.075, 0.34), new THREE.Vector2(0.115, 0.48), new THREE.Vector2(0.06, 0.56), new THREE.Vector2(0.025, 0.62), new THREE.Vector2(0, 0.62));
  }
  return new THREE.LatheGeometry(pts, 12);
}

const sharedChessGeos: Record<string, THREE.BufferGeometry> = {};

export function rebuildChessPieces3D(container: THREE.Group, chess: ChessState) {
  while (container.children.length > 0) {
    container.remove(container.children[0]);
  }
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6ecd8, roughness: 0.38, metalness: 0.05 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x2e231c, roughness: 0.35, metalness: 0.1 });
  const cell = 3.4 / 8;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = chess.board[r][c];
      if (!piece) continue;
      if (!sharedChessGeos[piece.type]) {
        sharedChessGeos[piece.type] = createChessPieceGeometry(piece.type);
      }
      const mat = piece.color === 'w' ? whiteMat : blackMat;
      const m = new THREE.Mesh(sharedChessGeos[piece.type], mat);
      m.position.set((c - 3.5) * cell, 0, (r - 3.5) * cell);
      m.castShadow = true;
      container.add(m);
    }
  }
}

export function spawnMinigameObjectives(world: WorldRefs, id: MinigameId, biome: BiomeType) {
  // Clear previous objectives
  world.objectives.forEach((o) => world.group.remove(o.mesh));
  world.objectives = [];

  if (id === 'tag') {
    // Tag uses dynamic player/bot gliders rather than static pickup orbs
    return;
  }

  const mkGroup = (kind: MinigameObjective['kind'], color: number): THREE.Group => {
    const g = new THREE.Group();
    if (kind === 'hoop') {
      const t = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.24, 10, 24),
        new THREE.MeshBasicMaterial({ color }),
      );
      g.add(t);
    } else if (kind === 'totem') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x62666c, roughness: 0.85 }));
      base.position.y = 1.4;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color }));
      gem.position.y = 3.2;
      gem.name = 'gem';
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 18, 8, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
      );
      beam.position.y = 11.5;
      g.add(base, gem, beam);
    } else if (kind === 'hider') {
      // Adorable hiding sugar glider silhouette peeking out!
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 6, 10), new THREE.MeshStandardMaterial({ color: 0x9aa4b8, emissive: 0x1a2842, roughness: 0.6 }));
      body.position.y = 0.65;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf4e9d6 }));
      belly.position.set(0, 0.62, 0.24);
      const earMat = new THREE.MeshStandardMaterial({ color: 0x707b91 });
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), earMat);
      earL.position.set(-0.24, 1.32, 0);
      earL.rotation.z = 0.28;
      const earR = earL.clone();
      earR.position.x = 0.24;
      earR.rotation.z = -0.28;
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
      eL.position.set(-0.14, 1.0, 0.34);
      const eR = eL.clone();
      eR.position.x = 0.14;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.06, 6, 18),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.15;
      g.add(body, belly, earL, earR, eL, eR, halo);
    } else {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.68), new THREE.MeshBasicMaterial({ color }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.09, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      g.add(orb, ring);
    }
    return g;
  };

  const count =
    id === 'glide_race'
      ? 10
      : id === 'fruit_frenzy'
        ? 15
        : id === 'vine_relay'
          ? 7
          : id === 'hide_seek' || id === 'group_explore'
            ? 6
            : 8;
  const kind: MinigameObjective['kind'] =
    id === 'glide_race' || id === 'vine_relay'
      ? 'hoop'
      : id === 'hide_seek'
        ? 'hider'
        : id === 'fruit_frenzy'
          ? 'fruit'
          : id === 'obstacle_course'
            ? 'checkpoint'
            : id === 'climb_race'
              ? 'nectar'
              : id === 'coop_survival'
                ? 'ember'
                : 'totem';
  const color =
    id === 'glide_race'
      ? 0x5af2b8
      : id === 'vine_relay'
        ? 0x9bf556
        : id === 'hide_seek'
          ? 0x7fd8ff
          : id === 'fruit_frenzy'
            ? 0xffcf4d
            : id === 'obstacle_course'
              ? 0xff8a4c
              : id === 'climb_race'
                ? 0xe9d460
                : id === 'coop_survival'
                  ? 0xff703d
                  : 0x8be9ff;

  const vines = BIOME_SWING_VINES[biome] || [];
  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 2;
    let z = 0;
    if (id === 'vine_relay' && vines.length > 0) {
      const vn = vines[i % vines.length];
      x = vn.anchorX;
      z = vn.anchorZ;
      y = vn.anchorY - vn.length + 0.5;
    } else {
      const a = (i / count) * Math.PI * 2;
      const dist = id === 'climb_race' ? 4.8 + (i % 2) * 1.4 : id === 'hide_seek' ? 18 + (i % 3) * 11 : 14 + (i % 4) * 9.5;
      x = Math.cos(a) * dist;
      z = Math.sin(a) * dist - (id === 'glide_race' ? 8 : 0);
      y =
        id === 'glide_race'
          ? 4.6 + (i % 4) * 2.8
          : id === 'climb_race'
            ? 2.6 + i * 2.5
            : groundHeightAt(x, z, biome) + (id === 'obstacle_course' ? 3.5 + (i % 3) * 3.0 : id === 'hide_seek' ? 0.15 : 1.6);
    }
    const mesh = mkGroup(kind, color);
    mesh.position.set(x, y, z);
    if (kind === 'hoop') mesh.lookAt(0, y, 0);
    world.group.add(mesh);
    world.objectives.push({ id: `obj_${i}`, mesh, x, y, z, done: false, radius: kind === 'hoop' ? 3.8 : 2.6, kind });
  }
}
