import * as THREE from 'three';

export interface StoryNpcRig {
  missionId: string;
  name: string;
  role: string;
  group: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  marker: THREE.Mesh;
  x: number;
  z: number;
}

export function buildStoryNpc(
  missionId: string,
  name: string,
  role: string,
  x: number,
  z: number,
  yaw: number,
  accentColor: string
): StoryNpcRig {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const col = new THREE.Color(accentColor);

  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.6,
    metalness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.45,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.78,
  });

  // Legs
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.2), pantsMat);
    leg.position.set(lx, 0.39, 0);
    leg.castShadow = true;
    group.add(leg);
  });

  // Coat / Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.32), coatMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  group.add(torso);

  // Glowing collar / shoulder trim
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.34), trimMat);
  collar.position.y = 1.48;
  group.add(collar);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.15, 0.62, 0.16);
  const leftArm = new THREE.Mesh(armGeo, coatMat);
  leftArm.position.set(-0.37, 1.16, 0);
  const rightArm = new THREE.Mesh(armGeo, coatMat);
  rightArm.position.set(0.37, 1.16, 0);
  group.add(leftArm, rightArm);

  // Head + Visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.14), trimMat);
  visor.position.set(0, 1.8, 0.18);
  group.add(visor);

  // Floating Story Quest Diamond above NPC
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.5,
    })
  );
  marker.position.y = 2.55;
  group.add(marker);

  return {
    missionId,
    name,
    role,
    group,
    head,
    leftArm,
    rightArm,
    marker,
    x,
    z,
  };
}
