import * as THREE from 'three';
import { OutfitSpec } from '../types/game';
import { TextureLibrary } from './textures';

export interface MascotRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  jacketMaterials: THREE.MeshStandardMaterial[];
  trimPrimaryMaterials: THREE.MeshStandardMaterial[];
  trimSecondaryMaterials: THREE.MeshStandardMaterial[];
  applyOutfit: (outfit: OutfitSpec) => void;
}

/**
 * Builds the official Optimum Mascot as an articulated 3D character rig:
 * - White rounded head with soft lavender underside tint & cute smile
 * - Wide curved light-periwinkle ski-goggle visor with dark strap & Optimum infinity symbol
 * - Dark tech jacket with cyan collar/sleeve stripes & neon lime pocket/cuff accents
 * - Articulated arms & legs for walking, running, jumping, and driving
 */
export function buildOptimumMascot(
  textures: TextureLibrary,
  initialOutfit: OutfitSpec
): MascotRig {
  const root = new THREE.Group();

  // Contact shadow disc grounded at y = 0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials
  const headWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6ff,
    roughness: 0.34,
    metalness: 0.04,
  });
  const headShadowTintMat = new THREE.MeshStandardMaterial({
    color: 0xbcc4f5,
    roughness: 0.42,
    metalness: 0.04,
  });
  const darkStrapMat = new THREE.MeshStandardMaterial({
    color: 0x141824,
    roughness: 0.48,
    metalness: 0.25,
  });
  const visorLensMat = new THREE.MeshPhysicalMaterial({
    map: textures.visorFaceMap,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x26325e,
    emissiveIntensity: 0.2,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: initialOutfit.jacketColor,
    roughness: 0.52,
    metalness: 0.18,
  });
  const innerTeeMat = new THREE.MeshStandardMaterial({
    color: 0x252c3f,
    roughness: 0.72,
    metalness: 0.08,
  });
  const trimPrimaryMat = new THREE.MeshStandardMaterial({
    color: initialOutfit.trimPrimary,
    roughness: 0.28,
    metalness: 0.35,
    emissive: initialOutfit.trimPrimary,
    emissiveIntensity: 0.45,
  });
  const trimSecondaryMat = new THREE.MeshStandardMaterial({
    color: initialOutfit.trimSecondary,
    roughness: 0.28,
    metalness: 0.35,
    emissive: initialOutfit.trimSecondary,
    emissiveIntensity: 0.55,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x121722,
    roughness: 0.75,
    metalness: 0.1,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xeff3ff,
    roughness: 0.4,
    metalness: 0.15,
  });

  // --- LEGS (pivot at hip y = 0.78) ---
  const createLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.19, 0.78, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.34, 6, 12),
      pantsMat
    );
    thigh.position.y = -0.28;
    thigh.castShadow = true;
    hip.add(thigh);

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.145, 0.31),
      shoeMat
    );
    shoe.position.set(0, -0.68, 0.04);
    shoe.castShadow = true;
    hip.add(shoe);

    const toeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      shoeMat
    );
    toeCap.scale.set(0.98, 0.65, 1.05);
    toeCap.position.set(0, -0.7, 0.17);
    toeCap.castShadow = true;
    hip.add(toeCap);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.235, 0.048, 0.38),
      trimPrimaryMat
    );
    sole.position.set(0, -0.755, 0.07);
    hip.add(sole);

    return hip;
  };

  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // --- TORSO (dark bomber jacket + cyan collar + neon lime pockets + back emblem) ---
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.31, 0.68, 16),
    jacketMat
  );
  torso.position.y = 1.1;
  torso.scale.set(1.08, 1, 0.84);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Inner front shirt panel
  const frontPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.62, 0.08),
    innerTeeMat
  );
  frontPanel.position.set(0, 1.09, 0.23);
  bodyGroup.add(frontPanel);

  // Vertical jacket zipper trim
  [-0.13, 0.13].forEach((x) => {
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.6, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.6 })
    );
    zip.position.set(x, 1.09, 0.255);
    bodyGroup.add(zip);
  });

  // Cyan high collar & shoulder piping
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.045, 10, 24, Math.PI * 1.45),
    trimPrimaryMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.rotation.z = Math.PI * 0.78;
  collar.position.set(0, 1.43, -0.02);
  bodyGroup.add(collar);

  // Lime-green angled pocket stripes on front jacket
  [-0.22, 0.22].forEach((x, idx) => {
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.16, 0.04),
      trimSecondaryMat
    );
    pocket.position.set(x, 0.88, 0.23);
    pocket.rotation.z = idx === 0 ? 0.55 : -0.55;
    bodyGroup.add(pocket);
  });

  // Official Optimum Logo plate on the back of the jacket
  const backEmblem = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshBasicMaterial({ map: textures.optimumLogoMap })
  );
  backEmblem.position.set(0, 1.14, -0.27);
  backEmblem.rotation.y = Math.PI;
  bodyGroup.add(backEmblem);

  // --- ARMS (pivot at shoulders y = 1.35) ---
  const createArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.37, 1.34, 0);

    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.095, 0.34, 6, 12),
      jacketMat
    );
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Cyan sleeve stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.28, 0.04),
      trimPrimaryMat
    );
    stripe.position.set(side * 0.09, -0.18, 0);
    shoulder.add(stripe);

    // Lime-green wrist cuff
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.09, 0.055, 12),
      trimSecondaryMat
    );
    cuff.position.y = -0.39;
    shoulder.add(cuff);

    // White hand
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 12),
      headWhiteMat
    );
    hand.position.y = -0.47;
    hand.castShadow = true;
    shoulder.add(hand);

    return shoulder;
  };

  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  // --- HEAD (White rounded mascot head, periwinkle-blue visor with black Optimum symbol, cute smile) ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.84, 0);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 24, 24),
    headWhiteMat
  );
  headMesh.scale.set(1.06, 0.98, 0.98);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle lower-face lavender-blue cheek shadow bowl
  const lowerShade = new THREE.Mesh(
    new THREE.SphereGeometry(0.422, 20, 16, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38),
    headShadowTintMat
  );
  lowerShade.scale.set(1.06, 0.98, 0.98);
  headGroup.add(lowerShade);

  // Dark goggle strap wrapping smoothly around the head
  const strap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.448, 0.448, 0.15, 28, 1, false),
    darkStrapMat
  );
  strap.scale.set(1.04, 1, 0.96);
  strap.position.y = 0.045;
  headGroup.add(strap);

  // Sculpted side strap clips
  [-1, 1].forEach((side) => {
    const clip = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.19, 0.14),
      trimPrimaryMat
    );
    clip.position.set(side * 0.44, 0.045, 0.06);
    headGroup.add(clip);
  });

  // Curved 3D ski-goggle frame (wraps naturally around front of head)
  const visorFrameMat = new THREE.MeshStandardMaterial({
    color: 0x121622,
    roughness: 0.42,
    metalness: 0.3,
    side: THREE.DoubleSide,
  });
  const visorFrameArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.468, 0.468, 0.34, 24, 1, true, -0.82, 1.64),
    visorFrameMat
  );
  visorFrameArc.scale.set(1.06, 1, 0.99);
  visorFrameArc.position.set(0, 0.045, 0.03);
  headGroup.add(visorFrameArc);

  // Curved brow & lower goggle rim caps
  [-0.165, 0.165].forEach((ry) => {
    const rimBar = new THREE.Mesh(
      new THREE.TorusGeometry(0.468, 0.024, 8, 22, 1.64),
      darkStrapMat
    );
    rimBar.rotation.x = Math.PI / 2;
    rimBar.rotation.z = Math.PI * 0.5 - 0.82;
    rimBar.scale.set(1.06, 0.99, 1);
    rimBar.position.set(0, 0.045 + ry, 0.03);
    headGroup.add(rimBar);
  });

  // Curved goggle lens surface carrying the Optimum infinity symbol
  const visorLensGeo = new THREE.CylinderGeometry(0.478, 0.478, 0.285, 24, 1, true, -0.74, 1.48);
  const visorLens = new THREE.Mesh(visorLensGeo, visorLensMat);
  visorLens.scale.set(1.055, 1, 1.0);
  visorLens.position.set(0, 0.045, 0.038);
  headGroup.add(visorLens);

  // Cute smile arc on lower face
  const smileGeo = new THREE.TorusGeometry(0.065, 0.015, 8, 16, Math.PI * 0.85);
  const smile = new THREE.Mesh(smileGeo, darkStrapMat);
  smile.position.set(0, -0.22, 0.395);
  smile.rotation.z = Math.PI * 1.07;
  headGroup.add(smile);

  const applyOutfit = (outfit: OutfitSpec) => {
    jacketMat.color.setHex(outfit.jacketColor);
    trimPrimaryMat.color.setHex(outfit.trimPrimary);
    trimPrimaryMat.emissive.setHex(outfit.trimPrimary);
    trimSecondaryMat.color.setHex(outfit.trimSecondary);
    trimSecondaryMat.emissive.setHex(outfit.trimSecondary);
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    jacketMaterials: [jacketMat],
    trimPrimaryMaterials: [trimPrimaryMat],
    trimSecondaryMaterials: [trimSecondaryMat],
    applyOutfit,
  };
}

export type MascotAnimMode = 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'sit';

export function updateMascotAnimation(
  rig: MascotRig,
  mode: MascotAnimMode,
  time: number,
  dt: number,
  steerInput = 0,
  isBike = false,
  throttleInput = 0
) {
  const damp = (cur: number, target: number, speed = 14) =>
    THREE.MathUtils.damp(cur, target, speed, dt);

  if (mode === 'sit') {
    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, -0.32, 14);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, 0.04, 12);
    rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, 0, 12);
    rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, -1.42, 14);
    rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, -1.42, 14);
    rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, -0.82, 12);
    rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, -0.82, 12);
    rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, 0.12, 12);
    rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, -0.12, 12);
    rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, -0.04, 8);
    rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, Math.sin(time * 0.6) * 0.08, 6);
    return;
  }

  if (mode === 'drive') {
    if (isBike) {
      // Authentic sport-motorcycle riding posture: tucked forward, wide handlebar grip, tucked pegs
      const speedTuck = Math.max(0, throttleInput) * 0.14;
      rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, -0.32, 16);
      rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, 0.28 + speedTuck, 12);
      rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, -steerInput * 0.14, 12);
      rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, -0.78, 14);
      rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, -0.78, 14);
      rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, -1.28 + steerInput * 0.22, 14);
      rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, -1.28 - steerInput * 0.22, 14);
      rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, -0.26, 14);
      rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, 0.26, 14);
      rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, -0.18 - speedTuck * 0.5, 12);
      rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, steerInput * 0.3, 10);
      return;
    }

    // Seated car driving pose with steering wheel lean & head glance
    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, -0.35, 16);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, 0.1, 14);
    rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, 0, 12);
    rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, -1.25, 14);
    rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, -1.25, 14);
    rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, -1.1 + steerInput * 0.18, 14);
    rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, -1.1 - steerInput * 0.18, 14);
    rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, -0.18, 14);
    rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, 0.18, 14);
    rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, -0.05, 12);
    rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, steerInput * 0.24, 10);
    return;
  }

  if (mode === 'jump') {
    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, 0, 16);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, 0.14, 12);
    rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, 0, 12);
    rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, -0.58, 12);
    rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, 0.4, 12);
    rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, -2.05, 12);
    rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, -2.05, 12);
    rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, 0.36, 12);
    rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, -0.36, 12);
    rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, 0, 10);
    return;
  }

  if (mode === 'walk' || mode === 'run') {
    const freq = mode === 'run' ? 12.5 : 7.5;
    const amp = mode === 'run' ? 0.94 : 0.56;
    const bob = Math.abs(Math.sin(time * freq)) * (mode === 'run' ? 0.105 : 0.048);
    const lean = mode === 'run' ? 0.19 : 0.075;
    const twist = Math.sin(time * freq) * (mode === 'run' ? 0.1 : 0.055);

    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, bob, 18);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, lean, 12);
    rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, twist, 14);

    const swing = Math.sin(time * freq) * amp;
    rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, swing, 18);
    rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, -swing, 18);
    rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, -swing * 0.92, 18);
    rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, swing * 0.92, 18);
    rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, 0.13, 14);
    rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, -0.13, 14);
    rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, -lean * 0.52, 12);
    rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, -twist * 0.7, 12);
    return;
  }

  // Idle breathing & natural micro look
  const breath = Math.sin(time * 2.4) * 0.022;
  rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, breath, 10);
  rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, 0, 10);
  rig.bodyGroup.rotation.y = damp(rig.bodyGroup.rotation.y, 0, 10);
  rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, 0, 12);
  rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, 0, 12);
  rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, Math.sin(time * 2.4) * 0.04, 10);
  rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, -Math.sin(time * 2.4) * 0.04, 10);
  rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, 0.14, 10);
  rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, -0.14, 10);
  rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, Math.sin(time * 1.4) * 0.025, 8);
  rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, Math.sin(time * 0.7) * 0.1, 6);
}
