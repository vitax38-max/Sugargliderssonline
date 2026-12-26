import * as THREE from 'three';
import type { Customization, GliderAnim } from '../types';
import { createContactShadowTexture, createFurPatternTexture, createNameTagSprite } from './textures';

let sharedShadowTex: THREE.CanvasTexture | null = null;

export interface GliderRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  tailPivot: THREE.Group;
  tailMid: THREE.Group;
  tailTipGroup: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyelids: THREE.Mesh[];
  accessoryGroup: THREE.Group;
  heldFruit: THREE.Group;
  nameTag: THREE.Sprite | null;
  furMat: THREE.MeshStandardMaterial;
  bellyMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  wingMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
  currentPatternTex: THREE.CanvasTexture | null;
  emoteRing: THREE.Mesh;
  lastCustomizationKey: string;
  poseState: {
    bodyY: number;
    bodyX: number;
    bodyZ: number;
    headX: number;
    headY: number;
    headZ: number;
    armL: number;
    armR: number;
    legL: number;
    legR: number;
    tailX: number;
    tailY: number;
    tailMidX: number;
    tailTipX: number;
    wingSpread: number;
    earTwitch: number;
    blinkTimer: number;
    blinkOpen: number;
    lastTime: number;
  };
}

function makePaw(furMat: THREE.MeshStandardMaterial, pinkMat: THREE.MeshStandardMaterial): THREE.Group {
  const grp = new THREE.Group();
  const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.21, 6, 10), furMat);
  limb.position.y = -0.11;
  limb.castShadow = true;
  const paw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), pinkMat);
  paw.scale.set(1.05, 0.62, 1.25);
  paw.position.set(0, -0.25, 0.03);
  grp.add(limb, paw);
  return grp;
}

export function createGliderRig(customization: Customization, label?: string): GliderRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.58;
  root.add(bodyPivot);

  const patternTex = createFurPatternTexture(customization.furColor, customization.pattern);
  const furMat = new THREE.MeshStandardMaterial({
    map: patternTex,
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.0,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.bellyColor),
    roughness: 0.86,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.eyeColor),
    roughness: 0.08,
    metalness: 0.12,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.bellyColor),
    roughness: 0.78,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.furColor),
    roughness: 0.88,
  });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xe69f98, roughness: 0.62 });
  const darkTipMat = new THREE.MeshStandardMaterial({ color: 0x35251a, roughness: 0.85 });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: 0x2b221c });

  // Torso (plush rounded silhouette)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.52, 10, 18), furMat);
  torso.rotation.x = Math.PI / 2 - 0.16;
  torso.scale.set(1.04, 1.0, 0.96);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Cream belly patch extending smoothly into chest
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12), bellyMat);
  belly.scale.set(0.96, 0.68, 1.38);
  belly.position.set(0, -0.15, 0.08);
  bodyPivot.add(belly);

  // Soft dorsal stripe running from crown toward tail
  const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.64, 5, 10), darkTipMat);
  stripe.rotation.x = Math.PI / 2 - 0.16;
  stripe.position.set(0, 0.33, -0.05);
  bodyPivot.add(stripe);

  // Fluffy shoulder collar ruff
  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), bellyMat);
  ruff.scale.set(1.18, 0.62, 0.85);
  ruff.position.set(0, 0.02, 0.35);
  bodyPivot.add(ruff);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.25, 0.44);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 16), furMat);
  head.scale.set(1.1, 0.94, 1.0);
  head.castShadow = true;
  headPivot.add(head);

  // Dark forehead racing stripe characteristic of sugar gliders
  const headStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.26, 4, 8), darkTipMat);
  headStripe.rotation.x = Math.PI / 2 - 0.38;
  headStripe.position.set(0, 0.28, 0.12);
  headPivot.add(headStripe);

  // Soft sculpted cheeks
  const cheekGeo = new THREE.SphereGeometry(0.125, 12, 10);
  const cheekL = new THREE.Mesh(cheekGeo, bellyMat);
  cheekL.scale.set(1.12, 0.88, 0.95);
  cheekL.position.set(0.23, -0.06, 0.19);
  const cheekR = cheekL.clone();
  cheekR.position.x = -0.23;
  headPivot.add(cheekL, cheekR);

  // Sculpted snout / muzzle
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), bellyMat);
  snout.scale.set(1.18, 0.82, 1.05);
  snout.position.set(0, -0.075, 0.295);
  headPivot.add(snout);

  // Expressive oversized eyes + glossy dual catchlights
  const eyeGeo = new THREE.SphereGeometry(0.095, 16, 14);
  const shineGeoBig = new THREE.SphereGeometry(0.028, 8, 8);
  const shineGeoSmall = new THREE.SphereGeometry(0.013, 6, 6);
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const eyeRingGeo = new THREE.TorusGeometry(0.092, 0.016, 6, 16);
  const eyeRingL = new THREE.Mesh(eyeRingGeo, darkTipMat);
  eyeRingL.position.set(0.16, 0.062, 0.268);
  eyeRingL.rotation.y = 0.28;
  const eyeRingR = new THREE.Mesh(eyeRingGeo, darkTipMat);
  eyeRingR.position.set(-0.16, 0.062, 0.268);
  eyeRingR.rotation.y = -0.28;
  headPivot.add(eyeRingL, eyeRingR);

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(0.16, 0.062, 0.278);
  const leftShine1 = new THREE.Mesh(shineGeoBig, shineMat);
  leftShine1.position.set(0.028, 0.036, 0.078);
  const leftShine2 = new THREE.Mesh(shineGeoSmall, shineMat);
  leftShine2.position.set(-0.022, -0.02, 0.084);
  leftEye.add(leftShine1, leftShine2);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(-0.16, 0.062, 0.278);
  const rightShine1 = new THREE.Mesh(shineGeoBig, shineMat);
  rightShine1.position.set(-0.028, 0.036, 0.078);
  const rightShine2 = new THREE.Mesh(shineGeoSmall, shineMat);
  rightShine2.position.set(0.022, -0.02, 0.084);
  rightEye.add(rightShine1, rightShine2);
  headPivot.add(leftEye, rightEye);

  // Eyelids for smooth blinking & sleep
  const lidGeo = new THREE.SphereGeometry(0.102, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const lidL = new THREE.Mesh(lidGeo, furMat);
  lidL.position.copy(leftEye.position);
  lidL.rotation.x = -Math.PI * 0.6;
  lidL.visible = false;
  const lidR = lidL.clone();
  lidR.position.copy(rightEye.position);
  headPivot.add(lidL, lidR);

  // Cute glossy pink nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), pinkMat);
  nose.scale.set(1.25, 0.82, 0.9);
  nose.position.set(0, -0.042, 0.39);
  headPivot.add(nose);

  // Delicate whiskers
  const whiskerGeo = new THREE.CylinderGeometry(0.004, 0.002, 0.22, 4);
  whiskerGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const w = new THREE.Mesh(whiskerGeo, whiskerMat);
      w.position.set(side * 0.16, -0.065 - i * 0.026, 0.33);
      w.rotation.y = side * (-0.25 + i * 0.1);
      w.rotation.z = side * (i === 0 ? 0.1 : -0.14);
      headPivot.add(w);
    }
  }

  // Cupped layered ears
  const buildEar = (side: 1 | -1) => {
    const grp = new THREE.Group();
    grp.position.set(side * 0.255, 0.23, -0.01);
    grp.rotation.z = side * -0.42;
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), furMat);
    outer.scale.set(0.76, 1.18, 0.36);
    outer.position.y = 0.105;
    outer.castShadow = true;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), pinkMat);
    inner.scale.set(0.66, 1.02, 0.22);
    inner.position.set(0, 0.098, 0.048);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.15, 8), darkTipMat);
    tuft.position.set(0, 0.28, 0.0);
    tuft.name = 'tuft';
    grp.add(outer, inner, tuft);
    return grp;
  };
  const leftEar = buildEar(1);
  const rightEar = buildEar(-1);
  headPivot.add(leftEar, rightEar);

  // Accessory container on head/neck
  const accessoryGroup = new THREE.Group();
  headPivot.add(accessoryGroup);

  // Smooth rounded patagium gliding membrane
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.28);
  wingShape.bezierCurveTo(0.28, 0.34, 0.62, 0.28, 0.84, 0.08);
  wingShape.bezierCurveTo(0.76, -0.18, 0.56, -0.34, 0.34, -0.36);
  wingShape.quadraticCurveTo(0.16, -0.35, 0, -0.28);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape, 12);
  wingGeo.rotateX(-Math.PI / 2);

  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(0.22, 0.05, 0.02);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.scale.x = -1;
  rightWing.position.set(-0.22, 0.05, 0.02);
  bodyPivot.add(leftWing, rightWing);

  // Articulated limbs with cute rounded paws
  const leftArm = makePaw(furMat, pinkMat);
  leftArm.position.set(0.29, -0.02, 0.28);
  const rightArm = makePaw(furMat, pinkMat);
  rightArm.position.set(-0.29, -0.02, 0.28);
  const leftLeg = makePaw(furMat, pinkMat);
  leftLeg.position.set(0.25, -0.18, -0.23);
  const rightLeg = makePaw(furMat, pinkMat);
  rightLeg.position.set(-0.25, -0.18, -0.23);
  bodyPivot.add(leftArm, rightArm, leftLeg, rightLeg);

  // Fluffy multi-segment articulated tail that curls & sways
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.04, -0.42);
  bodyPivot.add(tailPivot);

  const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 6, 12), tailMat);
  seg1.rotation.x = -Math.PI / 2 + 0.32;
  seg1.position.set(0, 0.06, -0.18);
  seg1.castShadow = true;
  tailPivot.add(seg1);

  const tailMid = new THREE.Group();
  tailMid.position.set(0, 0.14, -0.34);
  tailPivot.add(tailMid);
  const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.28, 6, 12), tailMat);
  seg2.rotation.x = -Math.PI / 2 + 0.45;
  seg2.position.set(0, 0.08, -0.18);
  seg2.castShadow = true;
  tailMid.add(seg2);

  const tailTipGroup = new THREE.Group();
  tailTipGroup.position.set(0, 0.19, -0.35);
  tailMid.add(tailTipGroup);
  const seg3 = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), darkTipMat);
  seg3.scale.set(0.95, 0.92, 1.38);
  seg3.position.set(0, 0.06, -0.12);
  seg3.castShadow = true;
  tailTipGroup.add(seg3);

  // Held fruit indicator with tiny leaf
  const heldFruit = new THREE.Group();
  const fruitBerry = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xe3543d, roughness: 0.32, emissive: 0x451208 }),
  );
  const fruitLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.03, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x5aa34a, roughness: 0.6 }),
  );
  fruitLeaf.position.set(0.05, 0.18, 0);
  heldFruit.add(fruitBerry, fruitLeaf);
  heldFruit.position.set(0, 0.14, 0.68);
  heldFruit.visible = false;
  bodyPivot.add(heldFruit);

  // Subtle emote ring under feet
  const emoteRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 24),
    new THREE.MeshBasicMaterial({ color: 0xf4c15d, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
  );
  emoteRing.rotation.x = -Math.PI / 2;
  emoteRing.position.y = 0.05;
  root.add(emoteRing);

  // Soft radial contact shadow disc
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.76, 18),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  let nameTag: THREE.Sprite | null = null;
  if (label) {
    nameTag = createNameTagSprite(label, false);
    nameTag.position.y = 1.68;
    root.add(nameTag);
  }

  const rig: GliderRig = {
    root,
    bodyPivot,
    headPivot,
    leftEar,
    rightEar,
    tailPivot,
    tailMid,
    tailTipGroup,
    leftWing,
    rightWing,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyelids: [lidL, lidR],
    accessoryGroup,
    heldFruit,
    nameTag,
    furMat,
    bellyMat,
    eyeMat,
    wingMat,
    tailMat,
    shadowDisc,
    currentPatternTex: patternTex,
    emoteRing,
    lastCustomizationKey: '',
    poseState: {
      bodyY: 0.58,
      bodyX: 0,
      bodyZ: 0,
      headX: 0,
      headY: 0,
      headZ: 0,
      armL: 0,
      armR: 0,
      legL: 0,
      legR: 0,
      tailX: 0.14,
      tailY: 0,
      tailMidX: 0.12,
      tailTipX: 0.1,
      wingSpread: 0.15,
      earTwitch: 0,
      blinkTimer: 2.5,
      blinkOpen: 1,
      lastTime: 0,
    },
  };

  applyGliderCustomization(rig, customization);
  return rig;
}

export function applyGliderCustomization(rig: GliderRig, c: Customization) {
  const key = JSON.stringify(c);
  if (rig.lastCustomizationKey === key) return;
  rig.lastCustomizationKey = key;

  if (rig.currentPatternTex) rig.currentPatternTex.dispose();
  const newTex = createFurPatternTexture(c.furColor, c.pattern);
  rig.currentPatternTex = newTex;
  rig.furMat.map = newTex;
  rig.furMat.needsUpdate = true;
  rig.bellyMat.color.set(c.bellyColor);
  rig.wingMat.color.set(c.bellyColor);
  rig.eyeMat.color.set(c.eyeColor);
  rig.tailMat.color.set(c.furColor);

  // Ear styles
  const earScaleY = c.earStyle === 'rounded' ? 0.85 : c.earStyle === 'tufted' ? 1.08 : 1.22;
  const earScaleX = c.earStyle === 'rounded' ? 1.18 : 0.92;
  [rig.leftEar, rig.rightEar].forEach((ear) => {
    ear.scale.set(earScaleX, earScaleY, 1);
    const tuft = ear.getObjectByName('tuft');
    if (tuft) tuft.visible = c.earStyle === 'tufted';
  });

  // Rebuild accessory meshes cleanly
  while (rig.accessoryGroup.children.length > 0) {
    rig.accessoryGroup.remove(rig.accessoryGroup.children[0]);
  }
  if (c.accessory === 'leaf') {
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5da949, roughness: 0.5 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.85 });
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), leafMat);
    leaf.scale.set(0.62, 0.18, 1.38);
    leaf.position.set(0.06, 0.37, 0.04);
    leaf.rotation.set(-0.22, 0.38, -0.25);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.15, 6), stemMat);
    stem.position.set(0, 0.34, 0);
    rig.accessoryGroup.add(leaf, stem);
  } else if (c.accessory === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xebc052, roughness: 0.24, metalness: 0.85 });
    const rubyMat = new THREE.MeshStandardMaterial({ color: 0xd94b4b, roughness: 0.2, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.15, 0.11, 14, 1, false), goldMat);
    base.position.set(0, 0.35, 0.02);
    rig.accessoryGroup.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 6), goldMat);
      spike.position.set(Math.sin(a) * 0.145, 0.44, Math.cos(a) * 0.145 + 0.02);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), rubyMat);
      gem.position.set(Math.sin(a) * 0.17, 0.35, Math.cos(a) * 0.17 + 0.02);
      rig.accessoryGroup.add(spike, gem);
    }
  } else if (c.accessory === 'scarf') {
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xcf5244, roughness: 0.8 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4d8a2, roughness: 0.8 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 10, 18), scarfMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.24, -0.09);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.05), scarfMat);
    tail.position.set(0.19, -0.32, -0.28);
    tail.rotation.set(0.4, 0, -0.24);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.06, 0.055), stripeMat);
    trim.position.set(0.22, -0.44, -0.34);
    trim.rotation.set(0.4, 0, -0.24);
    rig.accessoryGroup.add(ring, tail, trim);
  } else if (c.accessory === 'goggles') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x694526, roughness: 0.5 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a652, roughness: 0.3, metalness: 0.78 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x62c5eb, roughness: 0.08, metalness: 0.48 });
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.028, 8, 22), frameMat);
    strap.rotation.x = Math.PI / 2 - 0.35;
    strap.position.set(0, 0.13, 0.02);
    const lFrame = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), brassMat);
    lFrame.position.set(0.13, 0.19, 0.255);
    const lLens = new THREE.Mesh(new THREE.CircleGeometry(0.088, 14), lensMat);
    lLens.position.set(0.13, 0.19, 0.264);
    const rFrame = lFrame.clone();
    rFrame.position.x = -0.13;
    const rLens = lLens.clone();
    rLens.position.x = -0.13;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.025), brassMat);
    bridge.position.set(0, 0.19, 0.27);
    rig.accessoryGroup.add(strap, lFrame, lLens, rFrame, rLens, bridge);
  } else if (c.accessory === 'acorn') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x6a4326, roughness: 0.85 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
    cap.position.set(0, 0.21, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.028, 6, 16), capMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.2, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.14, 6), capMat);
    stem.position.set(0, 0.48, 0);
    rig.accessoryGroup.add(cap, rim, stem);
  } else if (c.accessory === 'cape') {
    const capeMat = new THREE.MeshStandardMaterial({ color: 0x614a9b, roughness: 0.68, side: THREE.DoubleSide });
    const claspMat = new THREE.MeshStandardMaterial({ color: 0xebc052, roughness: 0.25, metalness: 0.82 });
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.82, 4, 4), capeMat);
    cape.position.set(0, -0.05, -0.52);
    cape.rotation.x = 1.15;
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), claspMat);
    clasp.position.set(0, -0.2, 0.22);
    rig.accessoryGroup.add(cape, clasp);
  }
}

export function animateGliderRig(
  rig: GliderRig,
  anim: GliderAnim,
  time: number,
  speedNorm: number,
  squashX = 1,
  squashY = 1,
  groundDeltaY = 0,
) {
  const ps = rig.poseState;
  const rawDt = ps.lastTime > 0 ? time - ps.lastTime : 0.016;
  ps.lastTime = time;
  const dt = Math.min(Math.max(rawDt, 0.004), 0.08);
  const lerp = (k: number) => 1 - Math.exp(-k * dt);

  // Target poses per animation state
  let wingTarget = 0.16;
  let bodyX = 0;
  let bodyZ = 0;
  let bodyY = 0.58;
  let headX = 0;
  let headY = 0;
  let headZ = 0;
  let armL = 0;
  let armR = 0;
  let legL = 0;
  let legR = 0;
  let tailX = 0.12 + Math.sin(time * 2.5) * 0.1;
  let tailY = Math.sin(time * 1.9) * 0.15;
  let tailMidX = 0.14 + Math.sin(time * 2.5 - 0.6) * 0.1;
  let tailTipX = 0.12 + Math.cos(time * 2.2) * 0.1;
  let eyesClosed = false;

  if (anim === 'idle') {
    bodyY = 0.58 + Math.sin(time * 2.8) * 0.032;
    headY = Math.sin(time * 0.85) * 0.18;
    headX = Math.sin(time * 1.2) * 0.04;
    tailMidX = 0.25 + Math.sin(time * 2.0) * 0.08;
    tailTipX = 0.28 + Math.sin(time * 2.0 - 0.5) * 0.09;
    // Natural periodic blink
    const blinkCycle = time % 4.6;
    eyesClosed = blinkCycle > 4.44;
  } else if (anim === 'walk' || anim === 'run') {
    const freq = anim === 'run' ? 14.5 : 9.2;
    const amp = anim === 'run' ? 0.82 : 0.48;
    bodyY = 0.58 + Math.abs(Math.sin(time * freq)) * (0.08 + speedNorm * 0.09);
    bodyX = 0.15 + speedNorm * 0.14;
    bodyZ = Math.sin(time * freq) * 0.06;
    headX = -0.1;
    armL = Math.sin(time * freq) * amp;
    armR = -armL;
    legL = -armL * 0.9;
    legR = armL * 0.9;
    tailX = -0.14 + Math.sin(time * freq * 0.5) * 0.14;
    tailMidX = 0.08 + Math.sin(time * freq * 0.5 - 0.4) * 0.1;
    tailTipX = 0.12;
  } else if (anim === 'jump') {
    wingTarget = 0.42;
    bodyX = -0.24;
    armL = -0.95;
    armR = -0.95;
    legL = 0.55;
    legR = 0.55;
    tailX = -0.2;
    tailMidX = -0.12;
    tailTipX = -0.08;
  } else if (anim === 'glide') {
    wingTarget = 1.2;
    bodyX = 0.24;
    bodyY = 0.55 + Math.sin(time * 4.2) * 0.035;
    bodyZ = Math.sin(time * 2.3) * 0.12;
    headX = -0.18;
    armL = -1.25;
    armR = -1.25;
    legL = 1.15;
    legR = 1.15;
    tailX = -0.34 + Math.sin(time * 6.5) * 0.06;
    tailMidX = -0.12;
    tailTipX = -0.05;
  } else if (anim === 'climb') {
    bodyX = -1.1;
    bodyY = 0.62;
    armL = Math.sin(time * 13) * 0.85;
    armR = -armL;
    legL = -armL;
    legR = armL;
    headX = -0.3;
    tailX = 0.25;
  } else if (anim === 'hang') {
    bodyY = 0.42;
    bodyX = 0.18;
    bodyZ = Math.sin(time * 2.4) * 0.15;
    armL = -2.35;
    armR = -2.35;
    legL = 0.45 + Math.sin(time * 2.4) * 0.18;
    legR = 0.45 - Math.sin(time * 2.4) * 0.18;
    tailX = 0.35 + Math.sin(time * 2.2) * 0.12;
    tailMidX = 0.38;
  } else if (anim === 'sleep') {
    bodyY = 0.33 + Math.sin(time * 1.4) * 0.025;
    bodyX = 0.22;
    headX = 0.32;
    headZ = 0.32;
    armL = 0.35;
    armR = 0.35;
    legL = -0.35;
    legR = -0.35;
    tailX = 0.72;
    tailY = 0.65;
    tailMidX = 0.52;
    tailTipX = 0.45;
    eyesClosed = true;
  } else if (anim === 'scratch') {
    bodyZ = 0.12;
    headZ = -0.26;
    headY = 0.22;
    armR = -1.55 + Math.sin(time * 18) * 0.42;
  } else if (anim === 'stretch') {
    bodyX = 0.34;
    bodyY = 0.44;
    armL = -1.48;
    armR = -1.48;
    headX = -0.25;
    tailX = 0.62;
    tailMidX = 0.45;
  } else if (anim === 'wave') {
    armL = -2.18 + Math.sin(time * 12) * 0.45;
    headZ = -0.14;
    bodyY = 0.6 + Math.sin(time * 3.5) * 0.03;
  } else if (anim === 'cheer') {
    wingTarget = 0.7;
    bodyY = 0.66 + Math.abs(Math.sin(time * 9)) * 0.36;
    armL = -2.05;
    armR = -2.05;
    headX = -0.22;
    tailX = 0.32 + Math.sin(time * 9) * 0.15;
  } else if (anim === 'swing') {
    bodyY = 0.5;
    bodyX = -0.06;
    armL = -1.55;
    armR = -1.55;
    legL = 0.6 + Math.sin(time * 2.8) * 0.45;
    legR = legL;
    headX = -0.08;
    tailX = -0.1;
  }

  // Smoothly damp every joint (no snapping!)
  const k = anim === 'run' || anim === 'climb' || anim === 'scratch' ? 18 : 11;
  const a = lerp(k);
  ps.bodyY += (bodyY - ps.bodyY) * a;
  ps.bodyX += (bodyX - ps.bodyX) * a;
  ps.bodyZ += (bodyZ - ps.bodyZ) * a;
  ps.headX += (headX - ps.headX) * a;
  ps.headY += (headY - ps.headY) * a;
  ps.headZ += (headZ - ps.headZ) * a;
  ps.armL += (armL - ps.armL) * a;
  ps.armR += (armR - ps.armR) * a;
  ps.legL += (legL - ps.legL) * a;
  ps.legR += (legR - ps.legR) * a;
  ps.tailX += (tailX - ps.tailX) * lerp(9);
  ps.tailY += (tailY - ps.tailY) * lerp(9);
  ps.tailMidX += (tailMidX - ps.tailMidX) * lerp(8);
  ps.tailTipX += (tailTipX - ps.tailTipX) * lerp(7);
  ps.wingSpread += (wingTarget - ps.wingSpread) * lerp(10);

  // Expressive ear twitch
  const twitchTarget = Math.sin(time * 6.8) > 0.945 ? 0.24 : 0;
  ps.earTwitch += (twitchTarget - ps.earTwitch) * lerp(16);
  rig.leftEar.rotation.z = -0.42 + ps.earTwitch;
  rig.rightEar.rotation.z = 0.42 - ps.earTwitch * 0.72;

  // Apply wing spread
  rig.leftWing.scale.x = ps.wingSpread;
  rig.rightWing.scale.x = -ps.wingSpread;
  rig.leftWing.visible = ps.wingSpread > 0.17;
  rig.rightWing.visible = ps.wingSpread > 0.17;

  // Apply body, head, limbs, multi-segment tail
  rig.bodyPivot.position.y = ps.bodyY;
  rig.bodyPivot.rotation.set(ps.bodyX, 0, ps.bodyZ);
  rig.bodyPivot.scale.set(squashX, squashY, squashX);
  rig.headPivot.rotation.set(ps.headX, ps.headY, ps.headZ);
  rig.leftArm.rotation.x = ps.armL;
  rig.rightArm.rotation.x = ps.armR;
  rig.leftLeg.rotation.x = ps.legL;
  rig.rightLeg.rotation.x = ps.legR;
  rig.tailPivot.rotation.set(ps.tailX, ps.tailY, 0);
  rig.tailMid.rotation.x = ps.tailMidX;
  rig.tailTipGroup.rotation.x = ps.tailTipX;

  rig.eyelids.forEach((l) => {
    l.visible = eyesClosed;
  });

  // Ground contact shadow stays flush below glider and fades with height
  const h = Math.max(0, groundDeltaY);
  rig.shadowDisc.position.y = -h + 0.03;
  const s = Math.max(0.35, 1 - h * 0.055);
  rig.shadowDisc.scale.set(s, s, 1);
  (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.55 - h * 0.035);
}
