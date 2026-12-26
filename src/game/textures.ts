import * as THREE from 'three';
import type { BiomeType, PatternType } from '../types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function configureColorTex(tex: THREE.CanvasTexture, repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createWoodTexture(baseHex = '#8c5e3a', lineHex = '#5d3b21', repeatX = 4, repeatY = 4, maxAniso = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let y = 0; y < 256; y += plankH) {
    const shade = (Math.sin(y * 0.7) * 0.06);
    ctx.fillStyle = shade > 0 ? 'rgba(255,240,210,0.06)' : 'rgba(25,12,5,0.08)';
    ctx.fillRect(0, y, 256, plankH - 2);
    ctx.fillStyle = lineHex;
    ctx.fillRect(0, y + plankH - 2, 256, 2);
    // grain lines
    ctx.strokeStyle = 'rgba(45,25,10,0.12)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const gy = y + 4 + g * 4.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + Math.sin(g + y) * 2.5, 170, gy - Math.cos(g) * 2.5, 256, gy);
      ctx.stroke();
    }
    const seamX = ((y * 5) % 220) + 18;
    ctx.fillStyle = lineHex;
    ctx.fillRect(seamX, y, 2, plankH);
  }
  return configureColorTex(new THREE.CanvasTexture(c), repeatX, repeatY, maxAniso);
}

export function createBarkTexture(baseHex = '#694731', maxAniso = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = (i * 29) % 256;
    const w = 3 + (i % 6);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(25,15,8,0.22)' : 'rgba(220,185,145,0.09)';
    ctx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 40; i++) {
    const x = (i * 41) % 256;
    const y = (i * 73) % 256;
    ctx.fillStyle = 'rgba(20,12,6,0.26)';
    ctx.fillRect(x, y, 4, 28 + (i % 24));
  }
  return configureColorTex(new THREE.CanvasTexture(c), 2, 4, maxAniso);
}

export function createGroundTexture(biome: BiomeType, maxAniso = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const palettes: Record<BiomeType, [string, string, string]> = {
    lobby: ['#568d4c', '#4b7f42', '#6ea456'],
    tropical: ['#2e7d47', '#256b3b', '#419c53'],
    nocturnal: ['#1f3a44', '#182e37', '#2f5d66'],
    autumn: ['#9b6a35', '#87572b', '#c47b35'],
    snowy: ['#e8f1f7', '#d8e6f0', '#f6fafd'],
  };
  const [bg, dark, light] = palettes[biome];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = (i * 67 + 13) % 256;
    const y = (i * 43 + 7) % 256;
    const r = 4 + (i % 10);
    ctx.fillStyle = i % 3 === 0 ? light : dark;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Subtle blades / leaf speckles / snow crystals
  for (let i = 0; i < 160; i++) {
    const x = (i * 97 + 29) % 256;
    const y = (i * 53 + 17) % 256;
    ctx.fillStyle = biome === 'autumn' && i % 5 === 0 ? '#d95b2b' : biome === 'snowy' ? '#ffffff' : light;
    ctx.globalAlpha = biome === 'nocturnal' ? 0.2 : 0.36;
    ctx.fillRect(x, y, 2, biome === 'snowy' ? 2 : 5);
  }
  ctx.globalAlpha = 1;
  return configureColorTex(new THREE.CanvasTexture(c), 18, 18, maxAniso);
}

export function createChessBoardTexture(maxAniso = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const cell = 32;
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f0dfc0' : '#6b472d';
      ctx.fillRect(col * cell, r * cell, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

export function createPingPongTexture(maxAniso = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#236477';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#f4efe6';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 500);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 6);
  ctx.lineTo(128, 506);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 256);
  ctx.lineTo(250, 256);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(12, 20, 14, 0.55)');
  g.addColorStop(0.55, 'rgba(12, 20, 14, 0.22)');
  g.addColorStop(1, 'rgba(12, 20, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createSkyGradientTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex);
  g.addColorStop(0.58, horizonHex);
  g.addColorStop(1, horizonHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFurPatternTexture(baseHex: string, pattern: PatternType): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  if (pattern === 'classic') {
    ctx.fillStyle = 'rgba(28, 18, 12, 0.45)';
    ctx.fillRect(54, 0, 20, 128);
  } else if (pattern === 'frosted') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 65; i++) {
      ctx.beginPath();
      ctx.arc((i * 37) % 128, (i * 53) % 128, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'creamino') {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,244,218,0.45)');
    g.addColorStop(1, 'rgba(180,140,95,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else if (pattern === 'mosaic') {
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath(); ctx.ellipse(28, 36, 20, 14, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(98, 86, 22, 16, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,22,18,0.28)';
    ctx.beginPath(); ctx.ellipse(92, 32, 16, 12, 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (pattern === 'starry') {
    ctx.fillStyle = 'rgba(248, 224, 140, 0.72)';
    for (let i = 0; i < 24; i++) {
      const x = (i * 41 + 11) % 128;
      const y = (i * 67 + 19) % 128;
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 3.2 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameTagSprite(text: string, speaking = false): THREE.Sprite {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = speaking ? 'rgba(63, 143, 86, 0.92)' : 'rgba(24, 38, 29, 0.8)';
  const w = Math.min(240, Math.max(100, text.length * 14 + 34));
  const x = (256 - w) / 2;
  ctx.beginPath();
  ctx.roundRect(x, 12, w, 40, 20);
  ctx.fill();
  ctx.strokeStyle = speaking ? '#f4d36a' : 'rgba(246, 239, 228, 0.35)';
  ctx.lineWidth = speaking ? 3 : 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8f2e7';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.57, 1);
  return sprite;
}
