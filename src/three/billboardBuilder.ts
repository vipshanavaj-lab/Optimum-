import * as THREE from 'three';
import type { BoxCollider } from './cityBuilder';
import type { TextureLibrary } from './textures';

export interface AnimatedBillboard {
  screenMats: THREE.MeshStandardMaterial[];
  accentMats: THREE.MeshStandardMaterial[];
  phase: number;
  speed: number;
  baseEmissive: number;
}

export interface BillboardBuilderContext {
  cityGroup: THREE.Group;
  colliders: BoxCollider[];
  cameraOccluders: THREE.Object3D[];
  animatedBillboards: AnimatedBillboard[];
  textures: TextureLibrary;
  towerTrimMat: THREE.MeshStandardMaterial;
  steelTrussMat: THREE.MeshStandardMaterial;
  concreteTrimMat: THREE.MeshStandardMaterial;
}

function createLedFace(
  _ctx: BillboardBuilderContext,
  tex: THREE.Texture,
  bw: number,
  bh: number,
  zOffset: number,
  rotY: number,
  accentA: number,
  accentB: number,
  phase: number,
  baseEmissive = 0.44,
  sideNeon = false
): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  accentMats: THREE.MeshStandardMaterial[];
} {
  const faceGroup = new THREE.Group();
  faceGroup.position.z = zOffset;
  faceGroup.rotation.y = rotY;

  const screenMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: baseEmissive,
    roughness: 0.44,
    metalness: 0.05,
  });

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), screenMat);
  faceGroup.add(screen);

  // Top & bottom subtle LED frame bezel strips outside the screen
  const topMat = new THREE.MeshStandardMaterial({
    color: accentA,
    emissive: accentA,
    emissiveIntensity: sideNeon ? 1.25 : 1.05,
    roughness: 0.25,
  });
  const botMat = new THREE.MeshStandardMaterial({
    color: accentB,
    emissive: accentB,
    emissiveIntensity: sideNeon ? 1.25 : 1.05,
    roughness: 0.25,
  });

  const stripH = Math.max(0.11, Math.min(0.22, bh * 0.028));
  const topStrip = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.36, stripH, 0.14),
    topMat
  );
  topStrip.position.set(0, bh * 0.5 + stripH * 0.9, -0.02);
  faceGroup.add(topStrip);

  const botStrip = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.36, stripH, 0.14),
    botMat
  );
  botStrip.position.set(0, -bh * 0.5 - stripH * 0.9, -0.02);
  faceGroup.add(botStrip);

  if (sideNeon) {
    const sideW = Math.max(0.09, Math.min(0.18, bw * 0.024));
    const leftStrip = new THREE.Mesh(
      new THREE.BoxGeometry(sideW, bh + stripH * 2.2, 0.14),
      topMat
    );
    leftStrip.position.set(-bw * 0.5 - sideW * 1.15, 0, -0.02);
    faceGroup.add(leftStrip);

    const rightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(sideW, bh + stripH * 2.2, 0.14),
      botMat
    );
    rightStrip.position.set(bw * 0.5 + sideW * 1.15, 0, -0.02);
    faceGroup.add(rightStrip);
  }

  void phase;

  return {
    group: faceGroup,
    screenMat,
    accentMats: [topMat, botMat],
  };
}

/**
 * Mounts an illuminated LED billboard directly onto a skyscraper facade with steel brackets anchored into the wall.
 */
export function mountBuildingFacadeAd(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  x: number,
  y: number,
  z: number,
  ry: number,
  bw = 11.4,
  bh = 5.7,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0,
  baseEmissive = 0.44,
  sideNeon = false
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = ry;

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.85, bh + 0.8, 0.5),
    ctx.towerTrimMat
  );
  cabinet.castShadow = true;
  group.add(cabinet);

  // Steel wall mounting brackets extending into building shaft (-Z local)
  [
    [-bw * 0.36, bh * 0.32],
    [bw * 0.36, bh * 0.32],
    [-bw * 0.36, -bh * 0.32],
    [bw * 0.36, -bh * 0.32],
  ].forEach(([bx, by]) => {
    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 1.35),
      ctx.steelTrussMat
    );
    bracket.position.set(bx, by, -0.68);
    group.add(bracket);
  });

  if (sideNeon) {
    const floodHood = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.95, 0.14, 0.72),
      ctx.steelTrussMat
    );
    floodHood.position.set(0, bh * 0.5 + 0.46, 0.28);
    floodHood.rotation.x = 0.12;
    group.add(floodHood);
  }

  const face = createLedFace(ctx, tex, bw, bh, 0.27, 0, accentA, accentB, phase, baseEmissive, sideNeon);
  group.add(face.group);

  ctx.cityGroup.add(group);
  ctx.animatedBillboards.push({
    screenMats: [face.screenMat],
    accentMats: face.accentMats,
    phase,
    speed: 0.45,
    baseEmissive,
  });
}

/**
 * Mounts a large, high-visibility futuristic technology name LED billboard directly onto a skyscraper facade,
 * complete with heavy steel truss brackets, upper tie-rods, neon perimeter pillars, and an architectural light hood.
 */
export function mountTechNameBillboard(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  x: number,
  y: number,
  z: number,
  ry: number,
  bw = 14.8,
  bh = 5.2,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = ry;

  // Heavy dark architectural LED chassis
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.1, bh + 0.96, 0.62),
    ctx.towerTrimMat
  );
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  group.add(cabinet);

  // Brushed steel outer frame perimeter bars (top, bottom, left, right)
  const topFrame = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.38, 0.28, 0.78),
    ctx.steelTrussMat
  );
  topFrame.position.set(0, bh * 0.5 + 0.48, 0.06);
  group.add(topFrame);

  const botFrame = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.38, 0.28, 0.78),
    ctx.steelTrussMat
  );
  botFrame.position.set(0, -bh * 0.5 - 0.48, 0.06);
  group.add(botFrame);

  // Top cantilevered LED floodlight visor hood
  const floodHood = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.6, 0.14, 0.85),
    ctx.towerTrimMat
  );
  floodHood.position.set(0, bh * 0.5 + 0.64, 0.44);
  floodHood.rotation.x = 0.12;
  group.add(floodHood);

  // Heavy I-beam mounting cleats & upper tension tie-rods anchored into skyscraper wall (-Z)
  [-bw * 0.4, -bw * 0.14, bw * 0.14, bw * 0.4].forEach((bx) => {
    [-bh * 0.34, bh * 0.34].forEach((by) => {
      const cleat = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.45, 1.45),
        ctx.steelTrussMat
      );
      cleat.position.set(bx, by, -0.72);
      group.add(cleat);
    });
  });

  [-bw * 0.35, bw * 0.35].forEach((bx) => {
    const tieRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8),
      ctx.steelTrussMat
    );
    tieRod.position.set(bx, bh * 0.5 + 0.72, -0.58);
    tieRod.rotation.x = -0.68;
    group.add(tieRod);
  });

  // Self-illuminated high-contrast LED display screen
  const screenMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.84,
    roughness: 0.34,
    metalness: 0.05,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), screenMat);
  screen.position.z = 0.33;
  group.add(screen);

  // Vertical glowing side neon pillars + top/bottom neon light bars
  const sideMatA = new THREE.MeshStandardMaterial({
    color: accentA,
    emissive: accentA,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const sideMatB = new THREE.MeshStandardMaterial({
    color: accentB,
    emissive: accentB,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  [-1, 1].forEach((side) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, bh + 0.76, 0.22),
      side < 0 ? sideMatA : sideMatB
    );
    pillar.position.set(side * (bw * 0.5 + 0.42), 0, 0.34);
    group.add(pillar);

    // Glowing corner beacons on top hood
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      side < 0 ? sideMatA : sideMatB
    );
    beacon.position.set(side * (bw * 0.5 + 0.42), bh * 0.5 + 0.74, 0.36);
    group.add(beacon);
  });

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.65, 0.16, 0.18), sideMatA);
  topBar.position.set(0, bh * 0.5 + 0.32, 0.34);
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.65, 0.16, 0.18), sideMatB);
  botBar.position.set(0, -bh * 0.5 - 0.32, 0.34);
  group.add(botBar);

  ctx.cityGroup.add(group);
  ctx.cameraOccluders.push(cabinet);
  ctx.animatedBillboards.push({
    screenMats: [screenMat],
    accentMats: [sideMatA, sideMatB],
    phase,
    speed: 0.52,
    baseEmissive: 0.84,
  });
}

/**
 * Mounts a massive double-sided technology name LED billboard atop a skyscraper roof, anchored via twin H-beam columns and diagonal braces.
 */
export function mountTechNameRooftop(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  roofX: number,
  roofY: number,
  roofZ: number,
  ry: number,
  bw = 12.2,
  bh = 4.5,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(roofX, roofY, roofZ);
  group.rotation.y = ry;

  const legHeight = 2.8;
  const boardCenterY = legHeight + bh * 0.5 + 0.4;

  // Heavy steel truss support legs + concrete base plates flush on roof deck
  [-bw * 0.34, bw * 0.34].forEach((lx) => {
    const basePlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.28, 1.9),
      ctx.concreteTrimMat
    );
    basePlate.position.set(lx, 0.14, 0);
    group.add(basePlate);

    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, legHeight + bh * 0.72, 0.58),
      ctx.steelTrussMat
    );
    leg.position.set(lx, (legHeight + bh * 0.72) * 0.5, 0);
    leg.castShadow = true;
    group.add(leg);

    [-1, 1].forEach((dir) => {
      const brace = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 2.8, 0.28),
        ctx.steelTrussMat
      );
      brace.position.set(lx, 1.3, dir * 0.72);
      brace.rotation.x = dir * -0.45;
      group.add(brace);
    });
  });

  // Lower horizontal structural gantry beam
  const gantryBeam = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.4, 0.44, 1.2),
    ctx.steelTrussMat
  );
  gantryBeam.position.set(0, legHeight, 0);
  group.add(gantryBeam);

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.0, bh + 0.9, 0.68),
    ctx.towerTrimMat
  );
  cabinet.position.set(0, boardCenterY, 0);
  cabinet.castShadow = true;
  group.add(cabinet);

  // Double-sided high-visibility LED faces
  const screenMats: THREE.MeshStandardMaterial[] = [];
  const sideMatA = new THREE.MeshStandardMaterial({
    color: accentA,
    emissive: accentA,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const sideMatB = new THREE.MeshStandardMaterial({
    color: accentB,
    emissive: accentB,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  [0, Math.PI].forEach((rotY) => {
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.86,
      roughness: 0.34,
      metalness: 0.05,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), faceMat);
    screen.position.set(0, boardCenterY, rotY === 0 ? 0.36 : -0.36);
    screen.rotation.y = rotY;
    group.add(screen);
    screenMats.push(faceMat);
  });

  [-1, 1].forEach((side) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, bh + 0.8, 0.82),
      side < 0 ? sideMatA : sideMatB
    );
    pillar.position.set(side * (bw * 0.5 + 0.42), boardCenterY, 0);
    group.add(pillar);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      side < 0 ? sideMatA : sideMatB
    );
    beacon.position.set(side * (bw * 0.5 + 0.42), boardCenterY + bh * 0.5 + 0.62, 0);
    group.add(beacon);
  });

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.8, 0.18, 0.82), sideMatA);
  topBar.position.set(0, boardCenterY + bh * 0.5 + 0.36, 0);
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.8, 0.18, 0.82), sideMatB);
  botBar.position.set(0, boardCenterY - bh * 0.5 - 0.36, 0);
  group.add(botBar);

  ctx.cityGroup.add(group);
  ctx.cameraOccluders.push(cabinet);
  ctx.animatedBillboards.push({
    screenMats,
    accentMats: [sideMatA, sideMatB],
    phase,
    speed: 0.48,
    baseEmissive: 0.86,
  });
}

/**
 * Builds a massive rooftop billboard physically anchored onto a skyscraper roof via twin steel truss columns & crossbeams.
 */
export function mountRooftopBillboard(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  roofX: number,
  roofY: number,
  roofZ: number,
  ry: number,
  bw = 12.6,
  bh = 6.2,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0,
  doubleSided = true,
  baseEmissive = 0.46,
  sideNeon = false
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(roofX, roofY, roofZ);
  group.rotation.y = ry;

  const legHeight = 2.6;
  const boardCenterY = legHeight + bh * 0.5 + 0.35;

  // Steel base plates & H-column support legs resting flush on skyscraper roofY
  [-bw * 0.34, bw * 0.34].forEach((lx) => {
    const basePlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.25, 1.8),
      ctx.concreteTrimMat
    );
    basePlate.position.set(lx, 0.125, 0);
    group.add(basePlate);

    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, legHeight + bh * 0.72, 0.55),
      ctx.steelTrussMat
    );
    leg.position.set(lx, (legHeight + bh * 0.72) * 0.5, -0.18);
    leg.castShadow = true;
    group.add(leg);

    const rearBrace = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 3.2, 0.32),
      ctx.steelTrussMat
    );
    rearBrace.position.set(lx, 1.5, -0.95);
    rearBrace.rotation.x = 0.48;
    group.add(rearBrace);
  });

  // Horizontal steel truss catwalk beam beneath billboard
  const catwalk = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 1.2, 0.38, 1.25),
    ctx.steelTrussMat
  );
  catwalk.position.set(0, legHeight, 0.12);
  group.add(catwalk);

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.9, bh + 0.85, 0.65),
    ctx.towerTrimMat
  );
  cabinet.position.set(0, boardCenterY, 0);
  cabinet.castShadow = true;
  group.add(cabinet);

  const screenMats: THREE.MeshStandardMaterial[] = [];
  const accentMats: THREE.MeshStandardMaterial[] = [];

  const front = createLedFace(ctx, tex, bw, bh, 0.35, 0, accentA, accentB, phase, baseEmissive, sideNeon);
  front.group.position.y = boardCenterY;
  group.add(front.group);
  screenMats.push(front.screenMat);
  accentMats.push(...front.accentMats);

  if (doubleSided) {
    const back = createLedFace(ctx, tex, bw, bh, -0.35, Math.PI, accentA, accentB, phase + 1.2, baseEmissive, sideNeon);
    back.group.position.y = boardCenterY;
    group.add(back.group);
    screenMats.push(back.screenMat);
    accentMats.push(...back.accentMats);
  }

  ctx.cityGroup.add(group);
  ctx.animatedBillboards.push({
    screenMats,
    accentMats,
    phase,
    speed: 0.4,
    baseEmissive,
  });
}

/**
 * Mounts a vertical illuminated tower LED banner flush onto a skyscraper facade.
 */
export function mountVerticalBuildingAd(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  x: number,
  y: number,
  z: number,
  ry: number,
  bw = 4.4,
  bh = 9.2,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = ry;

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.65, bh + 0.7, 0.45),
    ctx.towerTrimMat
  );
  group.add(cabinet);

  // Vertical side mounting cleats anchored into skyscraper facade
  [-bh * 0.35, 0, bh * 0.35].forEach((by) => {
    [-bw * 0.36, bw * 0.36].forEach((bx) => {
      const cleat = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.38, 1.2),
        ctx.steelTrussMat
      );
      cleat.position.set(bx, by, -0.6);
      group.add(cleat);
    });
  });

  const face = createLedFace(ctx, tex, bw, bh, 0.25, 0, accentA, accentB, phase, 0.44);
  group.add(face.group);

  ctx.cityGroup.add(group);
  ctx.animatedBillboards.push({
    screenMats: [face.screenMat],
    accentMats: face.accentMats,
    phase,
    speed: 0.36,
    baseEmissive: 0.44,
  });
}

/**
 * Mounts a compact shopfront / research-facility marquee ad directly atop a building's podium awning.
 */
export function mountShopfrontMarquee(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  x: number,
  y: number,
  z: number,
  ry: number,
  bw = 7.4,
  bh = 2.45,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = ry;

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(bw + 0.45, bh + 0.42, 0.38),
    ctx.towerTrimMat
  );
  group.add(cabinet);

  // Support brackets anchoring downward onto podium awning & backward into wall
  [-bw * 0.34, bw * 0.34].forEach((bx) => {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.75, 0.45),
      ctx.steelTrussMat
    );
    leg.position.set(bx, -bh * 0.5 - 0.35, -0.15);
    group.add(leg);
  });

  const face = createLedFace(ctx, tex, bw, bh, 0.21, 0, accentA, accentB, phase, 0.42);
  group.add(face.group);

  ctx.cityGroup.add(group);
  ctx.animatedBillboards.push({
    screenMats: [face.screenMat],
    accentMats: face.accentMats,
    phase,
    speed: 0.5,
    baseEmissive: 0.42,
  });
}

/**
 * Builds a grounded double-sided digital street advertising kiosk on sidewalks near intersections.
 */
export function buildStreetDigitalKiosk(
  ctx: BillboardBuilderContext,
  tex: THREE.Texture | undefined,
  x: number,
  groundY: number,
  z: number,
  ry: number,
  accentA = 0x22d3ee,
  accentB = 0xa855f7,
  phase = 0,
  kw = 2.4,
  kh = 3.6,
  baseEmissive = 0.44
) {
  if (!tex) return;

  const group = new THREE.Group();
  group.position.set(x, groundY, z);
  group.rotation.y = ry;

  // Grounded concrete plinth + dark steel architectural frame
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(kw + 0.5, 0.36, 0.95),
    ctx.concreteTrimMat
  );
  plinth.position.y = 0.18;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Twin side structural uprights
  [-kw * 0.5 - 0.14, kw * 0.5 + 0.14].forEach((px) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, kh + 0.65, 0.52),
      ctx.steelTrussMat
    );
    pillar.position.set(px, 0.36 + (kh + 0.65) * 0.5, 0);
    pillar.castShadow = true;
    group.add(pillar);
  });

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(kw + 0.16, kh + 0.24, 0.42),
    ctx.towerTrimMat
  );
  cabinet.position.set(0, 0.72 + kh * 0.5, 0);
  cabinet.castShadow = true;
  group.add(cabinet);

  // Top weather cap
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(kw + 0.66, 0.2, 0.68),
    ctx.towerTrimMat
  );
  cap.position.set(0, 0.72 + kh + 0.22, 0);
  group.add(cap);

  const front = createLedFace(ctx, tex, kw, kh, 0.23, 0, accentA, accentB, phase, baseEmissive, true);
  front.group.position.y = 0.72 + kh * 0.5;
  group.add(front.group);

  const back = createLedFace(ctx, tex, kw, kh, -0.23, Math.PI, accentA, accentB, phase + 1.0, baseEmissive, true);
  back.group.position.y = 0.72 + kh * 0.5;
  group.add(back.group);

  ctx.cityGroup.add(group);
  ctx.cameraOccluders.push(cabinet, plinth);

  // Rotated AABB bounds for accurate solid collider
  const cosR = Math.abs(Math.cos(ry));
  const sinR = Math.abs(Math.sin(ry));
  const halfSpan = kw * 0.5 + 0.35;
  const halfX = halfSpan * cosR + 0.55 * sinR;
  const halfZ = halfSpan * sinR + 0.55 * cosR;
  ctx.colliders.push({
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    maxY: groundY + 0.72 + kh + 0.48,
  });

  ctx.animatedBillboards.push({
    screenMats: [front.screenMat, back.screenMat],
    accentMats: [...front.accentMats, ...back.accentMats],
    phase,
    speed: 0.48,
    baseEmissive,
  });
}
