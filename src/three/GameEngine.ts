import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { ACADEMY_CHAPTERS, TeacherFocusTarget } from '../data/academyData';
import { ACADEMY_LOCATION, CITY_HALF_EXTENT, DISTRICTS, MISSIONS, OUTFITS, VEHICLES, WORLD_COLLECTIBLES } from '../data/gameData';
import {
  AcademyChapterId,
  CutscenePayload,
  GraphicsQuality,
  HudState,
  InputState,
  MinimapEntity,
  MissionDefinition,
  MissionId,
  PlayerProgress,
  PuzzleKind,
  VoiceLanguage,
  WeatherMode,
} from '../types/game';
import { AcademySeatSpot } from './academyBuilder';
import { AcademyDemoController } from './academyDemoBuilder';
import { BoxCollider, buildFuturisticCity, CityBuildResult } from './cityBuilder';
import { buildOptimumMascot, MascotRig, updateMascotAnimation } from './mascotBuilder';
import { buildStoryNpc, StoryNpcRig } from './npcBuilder';
import { createTextureLibrary, TextureLibrary } from './textures';
import { buildVehicle, VehicleRig } from './vehicleBuilder';

interface ParkedVehicle {
  id: string;
  rig: VehicleRig;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  isPersonal?: boolean;
}

interface TrafficCar {
  mesh: THREE.Group;
  wheels: THREE.Mesh[];
  axis: 'x' | 'z';
  laneCoord: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  currentSpeed: number;
  stopTimer: number;
}

interface PedestrianNpc {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  minBound: number;
  maxBound: number;
  speed: number;
  phase: number;
}

interface CollectibleMesh {
  id: string;
  kind: 'coin' | 'key';
  value: number;
  mesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
}

interface MissionStartBeacon {
  missionId: MissionId;
  group: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  z: number;
}

export interface CustomDestination {
  x: number;
  z: number;
  label: string;
  color: string;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudState) => void;
  onCollectiblePicked: (id: string, kind: 'coin' | 'key', value: number) => void;
  onMissionCompleted: (mission: MissionDefinition) => void;
  onMissionFailed: (missionId: MissionId, reason: string) => void;
  onOpenPuzzle: (puzzle: PuzzleKind) => void;
  onPlayCutscene: (cutscene: CutscenePayload) => void;
  onOpenAcademy: () => void;
}

const RIVAL_LOOP: Array<{ x: number; z: number }> = [
  { x: 84, z: -42 },
  { x: 84, z: 0 },
  { x: 168, z: 0 },
  { x: 168, z: -168 },
  { x: 84, z: -168 },
  { x: 84, z: -84 },
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();
const _safeCam = new THREE.Vector3();
const _sunDirVec = new THREE.Vector3(0.4, 0.7, 0.4).normalize();
const _dayBg = new THREE.Color(0x5b9bd5);
const _duskBg = new THREE.Color(0x1f2547);
const _nightBg = new THREE.Color(0x060b17);
const _rainBg = new THREE.Color(0x283548);
const _snowBg = new THREE.Color(0x4c5e78);
const _skyColor = new THREE.Color();

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: TextureLibrary;
  private city: CityBuildResult;

  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Sky Dome & Weather
  private skyDome!: THREE.Mesh;
  private skyUniforms!: {
    uSunDir: { value: THREE.Vector3 };
    uDayFactor: { value: number };
    uDuskFactor: { value: number };
    uOvercast: { value: number };
    uTime: { value: number };
  };
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private readonly maxRainCount = 1600;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowPhases!: Float32Array;
  private readonly maxSnowCount = 1100;
  private rainSplashMesh!: THREE.InstancedMesh;
  private rainSplashRings: Array<{
    active: boolean;
    x: number;
    y: number;
    z: number;
    age: number;
    maxAge: number;
    scale: number;
  }> = [];
  private readonly maxSplashCount = 48;
  private splashDummy = new THREE.Object3D();
  private weatherMode: WeatherMode = 'auto';
  private weatherCycleStage = 0;
  private weatherTimer = 0;
  private weatherRainTarget = 0;
  private weatherRainLevel = 0;
  private weatherSnowTarget = 0;
  private weatherSnowLevel = 0;
  private puddleLevel = 0;
  private snowAccumulation = 0;
  private indoorShelterFactor = 0;
  private wasPlayerIndoors = false;
  private graphicsQuality: GraphicsQuality = 'high';
  private signalTimer = 0;

  // Player state
  private mascot: MascotRig;
  private playerPos = new THREE.Vector3(0, 0.4, 26);
  private playerVelY = 0;
  private playerYaw = Math.PI;
  private playerGrounded = true;
  private health = 100;
  private readonly maxHealth = 100;
  private damageCooldown = 0;
  private beaconCooldown = 0;
  private footstepTimer = 0;

  // 360-Degree Spherical Camera & Cutscene state
  private camYaw = Math.PI;
  private camPitch = 0.34;
  private camZoomOnFoot = 6.8;
  private camZoomDriving = 11.5;
  private camCurrentDist = 6.8;
  private camFreeLook = false;
  private camSensitivity = 1.0;
  private camManualCooldown = 0;
  private camCurrentPos = new THREE.Vector3(0, 5, 36);
  private camCurrentLook = new THREE.Vector3(0, 1.5, 26);
  private camRaycaster = new THREE.Raycaster();
  private camVehicleOccluders: THREE.Object3D[] = [];
  private cinematicMode = false;
  private cinematicAngle = 0;
  private activeCutscene: CutscenePayload | null = null;
  private cutsceneElapsed = 0;
  private modalPaused = false;
  private seatedChair: AcademySeatSpot | null = null;
  private academyTeacherFocus: TeacherFocusTarget = 'player';
  private classroomCamYawOffset = 0;
  private classroomCamPitchOffset = 0.08;
  private classroomCamZoom = 2.85;
  private academyLessonFocus: {
    active: boolean;
    focusMode: 'lecture' | 'lab' | 'quiz';
    chapterId: AcademyChapterId;
    segmentIdx: number;
  } | null = null;
  private academyRaycaster = new THREE.Raycaster();

  // Vehicles, Door Transitions & Rival Chase Car
  private vehicles: ParkedVehicle[] = [];
  private activeVehicle: ParkedVehicle | null = null;
  private vehicleTransition: {
    mode: 'enter' | 'exit';
    vehicle: ParkedVehicle;
    elapsed: number;
    duration: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startYaw: number;
    endYaw: number;
  } | null = null;
  private rivalRig: VehicleRig;
  private rivalActive = false;
  private rivalPos = new THREE.Vector3(84, 0, -56);
  private rivalYaw = 0;
  private rivalWaypointIdx = 1;
  private rivalFarTimer = 0;

  // World entities
  private npcs: StoryNpcRig[] = [];
  private traffic: TrafficCar[] = [];
  private pedestrians: PedestrianNpc[] = [];
  private collectibles: CollectibleMesh[] = [];
  private startBeacons: MissionStartBeacon[] = [];

  // Active mission & GPS state
  private pendingMission: MissionDefinition | null = null;
  private activeMission: MissionDefinition | null = null;
  private missionStepIndex = 0;
  private missionTimerSec: number | null = null;
  private checkpointGroup: THREE.Group;
  private checkpointRing: THREE.Mesh;
  private checkpointCore: THREE.Mesh;

  private customDestination: CustomDestination | null = null;
  private customDestGroup: THREE.Group;
  private gpsArrowGroup: THREE.Group;
  private gpsArrowMat: THREE.MeshStandardMaterial;

  // Day/Night cycle
  private dayTime = 0.28;
  private autoCycle = true;

  public input: InputState = {
    moveX: 0,
    moveY: 0,
    jump: false,
    sprint: false,
    interact: false,
    brake: false,
    boost: false,
    cameraYawDelta: 0,
    cameraPitchDelta: 0,
    cameraZoomDelta: 0,
    cameraRotateDir: 0,
    cameraPitchDir: 0,
  };
  private prevInteract = false;
  private prevJump = false;

  private callbacks: EngineCallbacks;
  private progress: PlayerProgress;
  private hudAccumulator = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  constructor(
    container: HTMLElement,
    initialProgress: PlayerProgress,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.progress = initialProgress;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.userSelect = 'none';
    (this.renderer.domElement.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c162b);
    this.scene.fog = new THREE.FogExp2(0x0c162b, 0.0038);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 480);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x9bd4ff, 0x1e293b, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(
      this.isSoftwareGl ? 1024 : 2048,
      this.isSoftwareGl ? 1024 : 2048
    );
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 280;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    this.rimLight.position.set(-70, 55, -80);
    this.scene.add(this.rimLight);

    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.city = buildFuturisticCity(this.scene, this.textures);
    this.createSkyDome();
    this.createWeatherSystems();

    const outfit =
      OUTFITS.find((o) => o.id === initialProgress.equippedOutfit) ?? OUTFITS[0];
    this.mascot = buildOptimumMascot(this.textures, outfit);
    this.mascot.root.position.copy(this.playerPos);
    this.scene.add(this.mascot.root);

    this.spawnWorldVehicles();
    this.spawnStoryNpcs();
    this.spawnTraffic();
    this.spawnPedestrians();
    this.spawnCollectibles();
    this.spawnMissionBeacons();
    this.rebuildCameraVehicleOccluders();

    // Rival Rogue Interceptor Car (for Mission 2 chase)
    this.rivalRig = buildVehicle(
      {
        id: 'coupe',
        name: 'Rogue Interceptor',
        category: 'Car',
        primaryColor: 0x7f1d1d,
        accentColor: 0xff2d55,
        maxSpeed: 40,
        accel: 25,
        turnSpeed: 2.5,
        unlockCostCoins: 0,
        description: '',
      },
      this.textures,
      this.isSoftwareGl
    );
    const siren = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.16, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xff2d55 })
    );
    siren.position.set(0, 1.48, -0.2);
    this.rivalRig.chassisGroup.add(siren);
    this.rivalRig.root.visible = false;
    this.scene.add(this.rivalRig.root);

    // Active Mission Checkpoint Beacon
    this.checkpointGroup = new THREE.Group();
    this.checkpointGroup.visible = false;
    this.checkpointRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.16, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    this.checkpointRing.rotation.x = Math.PI / 2;
    this.checkpointRing.position.y = 0.25;
    this.checkpointGroup.add(this.checkpointRing);

    const beamCol = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beamCol.position.y = 12;
    this.checkpointGroup.add(beamCol);

    this.checkpointCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
      })
    );
    this.checkpointCore.position.y = 2.0;
    this.checkpointGroup.add(this.checkpointCore);
    this.scene.add(this.checkpointGroup);

    // Custom Map GPS Destination Pillar
    this.customDestGroup = new THREE.Group();
    this.customDestGroup.visible = false;
    const destRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.14, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    destRing.rotation.x = Math.PI / 2;
    destRing.position.y = 0.24;
    this.customDestGroup.add(destRing);
    const destBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 30, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    destBeam.position.y = 15;
    this.customDestGroup.add(destBeam);
    this.scene.add(this.customDestGroup);

    // Floating 3D GPS Directional Chevron
    this.gpsArrowGroup = new THREE.Group();
    this.gpsArrowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 4), this.gpsArrowMat);
    cone.rotation.x = Math.PI / 2;
    this.gpsArrowGroup.add(cone);
    this.gpsArrowGroup.visible = false;
    this.scene.add(this.gpsArrowGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('wheel', this.handleWheelZoom, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.setGraphicsQuality(this.graphicsQuality, false);
    this.applyDayNightVisuals();
    this.startLoop();
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWheelZoom = (e: WheelEvent) => {
    if (this.modalPaused || this.activeCutscene || this.cinematicMode) return;
    e.preventDefault();
    this.applyZoomDelta(e.deltaY * 0.008);
  };

  private handleContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private disposeObjectTree(root: THREE.Object3D, disposeTextures = false) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          if (disposeTextures) {
            const std = m as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.normalMap?.dispose();
            std.roughnessMap?.dispose();
            std.emissiveMap?.dispose();
          }
          m.dispose();
        });
      } else if (mat) {
        if (disposeTextures) {
          const std = mat as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          std.emissiveMap?.dispose();
        }
        mat.dispose();
      }
    });
  }

  private createSkyDome() {
    this.skyUniforms = {
      uSunDir: { value: _sunDirVec.clone() },
      uDayFactor: { value: 0.9 },
      uDuskFactor: { value: 0.1 },
      uOvercast: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uDayFactor;
        uniform float uDuskFactor;
        uniform float uOvercast;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.1, 1.0);

          vec3 dayZenith = vec3(0.11, 0.36, 0.72);
          vec3 dayHorizon = vec3(0.55, 0.78, 0.96);
          vec3 duskHorizon = vec3(0.95, 0.45, 0.25);
          vec3 nightZenith = vec3(0.015, 0.03, 0.08);
          vec3 nightHorizon = vec3(0.05, 0.10, 0.20);

          vec3 zenith = mix(nightZenith, dayZenith, uDayFactor);
          vec3 horizon = mix(nightHorizon, dayHorizon, uDayFactor);
          horizon = mix(horizon, duskHorizon, uDuskFactor * 0.68);

          vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.55));

          // Sun disc & glow
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.92, 0.75) * pow(sunAmt, 140.0) * (1.2 - uOvercast * 0.85) * uDayFactor;
          col += vec3(1.0, 0.7, 0.45) * pow(sunAmt, 12.0) * 0.28 * (1.0 - uOvercast * 0.7);

          // Procedural drifting clouds
          if (h > 0.02) {
            vec2 uv = dir.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.012, uTime * 0.006);
            float c = noise(uv * 2.2) * 0.6 + noise(uv * 4.8) * 0.4;
            float cloudMask = smoothstep(0.52 - uOvercast * 0.24, 0.86, c) * smoothstep(0.02, 0.22, h);
            vec3 cloudCol = mix(vec3(0.14, 0.20, 0.32), vec3(0.92, 0.96, 1.0), uDayFactor);
            cloudCol = mix(cloudCol, vec3(0.28, 0.34, 0.44), uOvercast * 0.75);
            col = mix(col, cloudCol, cloudMask * mix(0.45, 0.82, uOvercast));
          }

          // Twinkling stars at night
          float nightStrength = (1.0 - uDayFactor) * (1.0 - uOvercast);
          if (nightStrength > 0.1 && h > 0.12) {
            vec2 starCell = floor(dir.xz / (dir.y + 0.3) * 90.0);
            float s = hash(starCell);
            if (s > 0.992) {
              float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + s * 60.0);
              col += vec3(0.85, 0.92, 1.0) * nightStrength * twinkle;
            }
          }

          // Overcast storm slate blend
          col = mix(col, vec3(0.15, 0.20, 0.28), uOvercast * 0.55);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 20), skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
  }

  private createWeatherSystems() {
    // 1. World-space Rain System (never penetrates roofs, closed doors/windows, or indoor ceilings)
    this.rainPositions = new Float32Array(this.maxRainCount * 3);
    for (let i = 0; i < this.maxRainCount; i++) {
      this.respawnWeatherParticle(this.rainPositions, i * 3, false, true);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.2,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.frustumCulled = false;
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // 2. World-space Snow System (soft radial flake sprite, outdoor-only)
    this.snowPositions = new Float32Array(this.maxSnowCount * 3);
    this.snowPhases = new Float32Array(this.maxSnowCount);
    for (let i = 0; i < this.maxSnowCount; i++) {
      this.snowPhases[i] = Math.random() * Math.PI * 2;
      this.respawnWeatherParticle(this.snowPositions, i * 3, true, true);
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf1f5f9,
      map: this.textures.snowFlakeMap,
      size: 0.44,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      alphaTest: 0.02,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    // 3. Outdoor Raindrop Splash Rings (InstancedMesh, zero allocations in update loop)
    const splashGeo = new THREE.RingGeometry(0.12, 0.22, 12);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainSplashMesh = new THREE.InstancedMesh(splashGeo, splashMat, this.maxSplashCount);
    this.rainSplashMesh.frustumCulled = false;
    this.rainSplashMesh.visible = false;
    this.rainSplashRings = [];
    for (let i = 0; i < this.maxSplashCount; i++) {
      this.rainSplashRings.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        age: 0,
        maxAge: 0.32,
        scale: 1,
      });
      this.splashDummy.position.set(0, -10, 0);
      this.splashDummy.scale.set(0, 0, 0);
      this.splashDummy.updateMatrix();
      this.rainSplashMesh.setMatrixAt(i, this.splashDummy.matrix);
    }
    this.rainSplashMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rainSplashMesh);
  }

  private getWeatherGroundY(x: number, z: number): number {
    if (Math.hypot(x, z) <= 28.5) return 0.4;
    if (Math.abs(x - 42) <= 26 && Math.abs(z - 126) <= 26) return 0.27;
    if (Math.abs(x + 42) <= 26 && Math.abs(z - 126) <= 26) return 0.27;
    const blocks = [-126, -42, 42, 126];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(x - blocks[i]) <= 31) {
        for (let j = 0; j < 4; j++) {
          if (Math.abs(z - blocks[j]) <= 31) return 0.19;
        }
      }
    }
    return 0.02;
  }

  private isInsideEnclosedRoofFootprint(x: number, z: number): boolean {
    const shelters = this.city.weatherShelters;
    for (let i = 0; i < shelters.length; i++) {
      const s = shelters[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        return true;
      }
    }
    return false;
  }

  private resolveWeatherStep(
    wx: number,
    wy: number,
    wz: number,
    isSnow: boolean
  ): { hit: boolean; hitType: 'none' | 'ground' | 'roof' | 'wall'; surfaceY: number } {
    const shelters = this.city.weatherShelters;
    for (let i = 0; i < shelters.length; i++) {
      const s = shelters[i];
      if (wx >= s.minX && wx <= s.maxX && wz >= s.minZ && wz <= s.maxZ) {
        // Check Optimum Academy main sliding door threshold:
        // Closed doors block 100%; open doors allow sparse wind-blown mist strictly within <= 1.5m inside entrance.
        if (s.isEnterable && s.roofY > 8.0) {
          const dz = this.city.academy.doorZone;
          const doorOpen = dz.getOpenAmount();
          const lipDepth = isSnow ? 1.05 : 1.55;
          if (
            doorOpen > 0.15 &&
            Math.abs(wx - dz.cx) <= dz.halfWidth * doorOpen &&
            wz >= s.minZ &&
            wz <= dz.cz + lipDepth * doorOpen &&
            wy < dz.ceilingY
          ) {
            const floorY = s.floorY ?? 0.3;
            if (wy <= floorY) {
              return { hit: true, hitType: 'ground', surfaceY: floorY };
            }
            return { hit: false, hitType: 'none', surfaceY: floorY };
          }
        }

        // Particle blew horizontally through an exterior wall, closed window, closed door, or under a canopy
        if (wy < s.roofY - 0.14) {
          return { hit: true, hitType: 'wall', surfaceY: s.roofY + 0.04 };
        }
        // Particle landed on top of the building roof, skylight, or entrance canopy
        if (wy <= s.roofY + 0.06) {
          return { hit: true, hitType: 'roof', surfaceY: s.roofY + 0.04 };
        }
        return { hit: false, hitType: 'none', surfaceY: s.roofY + 0.04 };
      }
    }

    const groundY = this.getWeatherGroundY(wx, wz);
    if (wy <= groundY) {
      return { hit: true, hitType: 'ground', surfaceY: groundY };
    }
    return { hit: false, hitType: 'none', surfaceY: groundY };
  }

  private respawnWeatherParticle(
    arr: Float32Array,
    idx: number,
    isSnow: boolean,
    initial: boolean
  ) {
    const radius = isSnow ? 62 : 68;
    const minSkyY = isSnow ? 24 : 26;
    const skySpan = isSnow ? 8 : 6;
    const indoors = this.isPlayerIndoors();

    let wx = this.playerPos.x + (Math.random() - 0.5) * radius;
    let wz = this.playerPos.z + (Math.random() - 0.5) * radius;
    // Try up to 4 times to bias spawns outside enclosed roofs so outdoor weather density stays crisp
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!this.isInsideEnclosedRoofFootprint(wx, wz)) break;
      if (!indoors && attempt >= 2) break; // Rooftop rain/snow outside still lands cleanly on roofs
      wx = this.playerPos.x + (Math.random() - 0.5) * radius;
      wz = this.playerPos.z + (Math.random() - 0.5) * radius;
    }

    let wy = initial ? 1.5 + Math.random() * 27 : minSkyY + Math.random() * skySpan;
    if (initial) {
      const check = this.resolveWeatherStep(wx, wy, wz, isSnow);
      if (check.hit) {
        wy = Math.max(wy, check.surfaceY + 2 + Math.random() * 14);
      }
    }

    arr[idx] = wx;
    arr[idx + 1] = wy;
    arr[idx + 2] = wz;
  }

  private spawnRainSplash(x: number, y: number, z: number) {
    if (this.graphicsQuality === 'low') return;
    if (Math.hypot(x - this.playerPos.x, z - this.playerPos.z) > 28) return;
    for (let i = 0; i < this.maxSplashCount; i++) {
      const r = this.rainSplashRings[i];
      if (!r.active) {
        r.active = true;
        r.x = x;
        r.y = y + 0.03;
        r.z = z;
        r.age = 0;
        r.maxAge = 0.24 + Math.random() * 0.14;
        r.scale = 0.8 + Math.random() * 0.65;
        return;
      }
    }
  }

  private rebuildCameraVehicleOccluders() {
    this.camVehicleOccluders = [];
    for (const v of this.vehicles) {
      if (v !== this.activeVehicle) {
        this.camVehicleOccluders.push(v.rig.chassisGroup);
      }
    }
    if (this.rivalActive) {
      this.camVehicleOccluders.push(this.rivalRig.chassisGroup);
    }
    for (const t of this.traffic) {
      this.camVehicleOccluders.push(t.mesh);
    }
  }

  private spawnWorldVehicles() {
    const equippedSpec =
      VEHICLES.find((v) => v.id === this.progress.equippedVehicle) ?? VEHICLES[0];
    const bikeSpec = VEHICLES.find((v) => v.id === 'bike')!;
    const superbikeSpec = VEHICLES.find((v) => v.id === 'superbike')!;
    const streetfighterSpec = VEHICLES.find((v) => v.id === 'streetfighter')!;
    const coupeSpec = VEHICLES.find((v) => v.id === 'coupe')!;
    const suvSpec = VEHICLES.find((v) => v.id === 'suv')!;
    const hyperSpec = VEHICLES.find((v) => v.id === 'hyper')!;

    const placements: Array<{
      id: string;
      spec: typeof equippedSpec;
      x: number;
      z: number;
      yaw: number;
      isPersonal?: boolean;
    }> = [
      { id: 'personal', spec: equippedSpec, x: 10, z: 30, yaw: -Math.PI / 2, isPersonal: true },
      { id: 'hq_bike', spec: bikeSpec, x: -10, z: 30, yaw: Math.PI / 2 },
      { id: 'rlnc_superbike', spec: superbikeSpec, x: -92, z: -76, yaw: 0 },
      { id: 'derom_streetfighter', spec: streetfighterSpec, x: 92, z: 76, yaw: Math.PI },
      { id: 'mp_car', spec: coupeSpec, x: 80, z: -76, yaw: 0 },
      { id: 'mp_bike', spec: bikeSpec, x: 88, z: -76, yaw: 0 },
      { id: 'rlnc_coupe', spec: coupeSpec, x: -78, z: -78, yaw: Math.PI },
      { id: 'deram_suv', spec: suvSpec, x: -78, z: 78, yaw: 0 },
      { id: 'ml_hyper', spec: hyperSpec, x: 12, z: -84, yaw: -Math.PI / 2 },
    ];

    placements.forEach((p) => {
      const rig = buildVehicle(p.spec, this.textures, this.isSoftwareGl);
      const gy = this.getGroundHeightAt(p.x, p.z);
      rig.root.position.set(p.x, gy, p.z);
      rig.root.rotation.y = p.yaw;
      this.scene.add(rig.root);
      this.vehicles.push({
        id: p.id,
        rig,
        x: p.x,
        z: p.z,
        yaw: p.yaw,
        speed: 0,
        steerAngle: 0,
        isPersonal: p.isPersonal,
      });
    });
  }

  private spawnStoryNpcs() {
    MISSIONS.forEach((m) => {
      const npc = buildStoryNpc(
        m.id,
        m.npcName,
        m.npcRole,
        m.npcPos.x,
        m.npcPos.z,
        m.npcPos.yaw,
        m.accentColor
      );
      this.scene.add(npc.group);
      this.npcs.push(npc);
    });
  }

  private spawnTraffic() {
    const colors = [0x334155, 0x1e3a5f, 0x3b2f4a, 0x1f3a34, 0x475569];
    const roads = [-168, -84, 84, 168];
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
    const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.26, 10);
    const chassisGeo = new THREE.BoxGeometry(1.88, 0.56, 4.18);
    const frontBumperGeo = new THREE.BoxGeometry(1.9, 0.22, 0.22);
    const rearBumperGeo = new THREE.BoxGeometry(1.9, 0.24, 0.22);
    const cabinGeo = new THREE.BoxGeometry(1.52, 0.52, 1.92);
    const roofCapGeo = new THREE.BoxGeometry(1.48, 0.08, 1.56);
    const hlGeo = new THREE.BoxGeometry(1.48, 0.13, 0.08);
    const tlGeo = new THREE.BoxGeometry(1.52, 0.11, 0.08);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111319, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0b0f18, roughness: 0.5 });
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2d55 });
    const bodyMats = colors.map(
      (c) =>
        new THREE.MeshPhysicalMaterial({
          color: c,
          roughness: 0.24,
          metalness: 0.76,
          clearcoat: 0.9,
        })
    );

    for (let i = 0; i < 12; i++) {
      const axis = i % 2 === 0 ? 'x' : 'z';
      const road = roads[i % roads.length];
      const dir = i % 4 < 2 ? 1 : -1;
      const laneOffset = dir === 1 ? 4.3 : -4.3;
      const laneCoord = road + laneOffset;
      const pos = -170 + ((i * 34) % 340);

      const group = new THREE.Group();
      const bodyMat = bodyMats[i % bodyMats.length];
      const chassis = new THREE.Mesh(chassisGeo, bodyMat);
      chassis.position.y = 0.56;
      chassis.castShadow = true;
      group.add(chassis);

      const frontBumper = new THREE.Mesh(frontBumperGeo, trimMat);
      frontBumper.position.set(0, 0.34, 2.08);
      group.add(frontBumper);

      const rearBumper = new THREE.Mesh(rearBumperGeo, trimMat);
      rearBumper.position.set(0, 0.35, -2.08);
      group.add(rearBumper);

      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 1.08, -0.18);
      group.add(cabin);

      const roofCap = new THREE.Mesh(roofCapGeo, bodyMat);
      roofCap.position.set(0, 1.35, -0.2);
      group.add(roofCap);

      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(0, 0.64, 2.1);
      group.add(hl);

      const tl = new THREE.Mesh(tlGeo, tlMat);
      tl.position.set(0, 0.68, -2.1);
      group.add(tl);

      const wheels: THREE.Mesh[] = [];
      [
        [-0.94, 1.32],
        [0.94, 1.32],
        [-0.94, -1.32],
        [0.94, -1.32],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        const hub = new THREE.Mesh(hubGeo, rimMat);
        w.add(hub);
        group.add(w);
        wheels.push(w);
      });

      this.scene.add(group);
      const speed = 9.5 + (i % 4) * 2.4;
      this.traffic.push({
        mesh: group,
        wheels,
        axis,
        laneCoord,
        pos,
        dir,
        speed,
        currentSpeed: speed,
        stopTimer: 0,
      });
    }
  }

  private spawnPedestrians() {
    const jacketCols = [0x1e293b, 0x0f4c5c, 0x3f2e56, 0x1b4332, 0x475569];
    const hairCols = [0x0f172a, 0x451a03, 0x334155, 0x78350f];
    const paths: Array<{ x: number; z: number; axis: 'x' | 'z'; min: number; max: number }> = [
      { x: -24, z: 24, axis: 'x', min: -30, max: 30 },
      { x: 24, z: -24, axis: 'x', min: -30, max: 30 },
      { x: -72, z: -60, axis: 'z', min: -74, max: -14 },
      { x: 72, z: -60, axis: 'z', min: -74, max: -14 },
      { x: -72, z: 60, axis: 'z', min: 14, max: 74 },
      { x: 72, z: 60, axis: 'z', min: 14, max: 74 },
      { x: -102, z: -72, axis: 'x', min: -156, max: -94 },
      { x: 102, z: 72, axis: 'x', min: 94, max: 156 },
      { x: -102, z: 72, axis: 'x', min: -156, max: -94 },
      { x: 12, z: -115, axis: 'z', min: -156, max: -96 },
      { x: -12, z: -115, axis: 'z', min: -156, max: -96 },
      { x: 22, z: 54, axis: 'x', min: 14, max: 70 },
      { x: -42, z: 102, axis: 'x', min: -64, max: -20 },
      { x: 42, z: 102, axis: 'x', min: 20, max: 64 },
    ];

    const torsoGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.65, 10);
    const packGeo = new THREE.BoxGeometry(0.32, 0.38, 0.14);
    const headGeo = new THREE.SphereGeometry(0.2, 12, 10);
    const hairCapGeo = new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const armGeo = new THREE.CapsuleGeometry(0.065, 0.42, 4, 8);
    const legGeo = new THREE.CapsuleGeometry(0.08, 0.52, 4, 8);

    const headMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    const jacketMats = jacketCols.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0.15 })
    );
    const hairMats = hairCols.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })
    );

    paths.forEach((p, idx) => {
      const g = new THREE.Group();
      const mat = jacketMats[idx % jacketMats.length];
      const hairMat = hairMats[idx % hairMats.length];

      const torso = new THREE.Mesh(torsoGeo, mat);
      torso.scale.set(1.05, 1, 0.72);
      torso.position.y = 1.08;
      torso.castShadow = true;
      g.add(torso);

      const pack = new THREE.Mesh(packGeo, hairMat);
      pack.position.set(0, 1.12, -0.19);
      g.add(pack);

      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 1.6;
      head.castShadow = true;
      g.add(head);

      const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
      hairCap.position.y = 1.62;
      g.add(hairCap);

      const leftArm = new THREE.Mesh(armGeo, mat);
      leftArm.position.set(-0.31, 1.08, 0);
      const rightArm = new THREE.Mesh(armGeo, mat);
      rightArm.position.set(0.31, 1.08, 0);
      g.add(leftArm, rightArm);

      const leftLeg = new THREE.Mesh(legGeo, legMat);
      leftLeg.position.set(-0.12, 0.38, 0);
      const rightLeg = new THREE.Mesh(legGeo, legMat);
      rightLeg.position.set(0.12, 0.38, 0);
      g.add(leftLeg, rightLeg);

      g.position.set(p.x, 0, p.z);
      this.scene.add(g);

      this.pedestrians.push({
        group: g,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        x: p.x,
        z: p.z,
        axis: p.axis,
        dir: idx % 2 === 0 ? 1 : -1,
        minBound: p.min,
        maxBound: p.max,
        speed: 2.1 + (idx % 3) * 0.4,
        phase: idx * 0.9,
      });
    });
  }

  private spawnCollectibles() {
    WORLD_COLLECTIBLES.forEach((c) => {
      const already = this.progress.collectedItemIds.includes(c.id);
      const group = new THREE.Group();
      group.position.set(c.x, c.y, c.z);
      group.visible = !already;

      if (c.kind === 'coin') {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16),
          new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xeab308,
            emissiveIntensity: 0.85,
            metalness: 0.8,
            roughness: 0.2,
          })
        );
        coin.rotation.x = Math.PI / 2;
        group.add(coin);
      } else {
        const keyGem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.65, 0),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 1.25,
            metalness: 0.6,
            roughness: 0.15,
          })
        );
        group.add(keyGem);
      }

      this.scene.add(group);
      this.collectibles.push({
        id: c.id,
        kind: c.kind,
        value: c.value,
        mesh: group,
        x: c.x,
        z: c.z,
        collected: already,
      });
    });
  }

  private spawnMissionBeacons() {
    MISSIONS.forEach((m) => {
      const group = new THREE.Group();
      group.position.set(m.startPos.x, 0, m.startPos.z);

      const col = new THREE.Color(m.accentColor);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.2, 0.15, 8, 28),
        new THREE.MeshBasicMaterial({ color: col })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      group.add(ring);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 18, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      pillar.position.y = 9;
      group.add(pillar);

      const icon = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 1.0, 1.0),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.25,
        })
      );
      icon.position.y = 1.9;
      group.add(icon);

      this.scene.add(group);
      this.startBeacons.push({
        missionId: m.id,
        group,
        ring,
        x: m.startPos.x,
        z: m.startPos.z,
      });
    });
    this.refreshBeaconVisibility();
  }

  private refreshBeaconVisibility() {
    this.startBeacons.forEach((b) => {
      b.group.visible = !this.activeMission && !this.pendingMission;
    });
  }

  public updateProgress(progress: PlayerProgress) {
    this.progress = progress;
    const outfit =
      OUTFITS.find((o) => o.id === progress.equippedOutfit) ?? OUTFITS[0];
    this.mascot.applyOutfit(outfit);

    const personalIdx = this.vehicles.findIndex((v) => v.isPersonal);
    if (personalIdx >= 0) {
      const old = this.vehicles[personalIdx];
      if (old.rig.kind !== progress.equippedVehicle && this.activeVehicle !== old) {
        const spec =
          VEHICLES.find((v) => v.id === progress.equippedVehicle) ?? VEHICLES[0];
        const newRig = buildVehicle(spec, this.textures, this.isSoftwareGl);
        const gy = this.getGroundHeightAt(old.x, old.z);
        newRig.root.position.set(old.x, gy, old.z);
        newRig.root.rotation.y = old.yaw;
        this.scene.remove(old.rig.root);
        this.disposeObjectTree(old.rig.root, false);
        this.scene.add(newRig.root);
        this.vehicles[personalIdx] = {
          ...old,
          rig: newRig,
        };
        this.rebuildCameraVehicleOccluders();
      }
    }

    this.refreshBeaconVisibility();
  }

  public setModalPaused(paused: boolean) {
    this.modalPaused = paused;
  }

  public setCustomDestination(x: number, z: number, label: string, color = '#f43f5e') {
    const cx = THREE.MathUtils.clamp(x, -CITY_HALF_EXTENT + 6, CITY_HALF_EXTENT - 6);
    const cz = THREE.MathUtils.clamp(z, -CITY_HALF_EXTENT + 6, CITY_HALF_EXTENT - 6);
    this.customDestination = { x: cx, z: cz, label, color };
    this.customDestGroup.position.set(cx, 0, cz);
    this.customDestGroup.visible = true;
    soundEngine.playCheckpoint();
    this.showToast(`GPS Route Set: ${label}`);
  }

  public clearCustomDestination() {
    this.customDestination = null;
    this.customDestGroup.visible = false;
  }

  public resetCameraBehindPlayer() {
    this.camYaw = this.playerYaw + Math.PI;
    this.camPitch = 0.34;
    this.camZoomOnFoot = 6.8;
    this.camZoomDriving = 11.5;
    this.camManualCooldown = 0;
  }

  public toggleFreeLook(): boolean {
    this.camFreeLook = !this.camFreeLook;
    this.showToast(
      this.camFreeLook ? 'Free-Look Camera Enabled' : 'Follow Camera Enabled'
    );
    return this.camFreeLook;
  }

  public setFreeLook(enabled: boolean) {
    this.camFreeLook = enabled;
  }

  public setCameraSensitivity(sens: number) {
    this.camSensitivity = THREE.MathUtils.clamp(sens, 0.4, 2.2);
  }

  public applyZoomDelta(delta: number) {
    if (this.academyLessonFocus?.active) {
      this.classroomCamZoom = THREE.MathUtils.clamp(this.classroomCamZoom + delta, 1.5, 6.0);
    } else if (this.activeVehicle) {
      this.camZoomDriving = THREE.MathUtils.clamp(this.camZoomDriving + delta, 5.2, 18.5);
    } else {
      this.camZoomOnFoot = THREE.MathUtils.clamp(this.camZoomOnFoot + delta, 2.8, 13.5);
    }
  }

  public setWeatherMode(mode: WeatherMode) {
    this.weatherMode = mode;
    if (mode === 'clear') {
      this.weatherRainTarget = 0;
      this.weatherSnowTarget = 0;
      this.showToast('Weather Set: Clear Sky');
    } else if (mode === 'rain') {
      this.weatherRainTarget = 1;
      this.weatherSnowTarget = 0;
      this.showToast('Weather Set: Rain & Puddles');
    } else if (mode === 'snow') {
      this.weatherRainTarget = 0;
      this.weatherSnowTarget = 1;
      this.showToast('Weather Set: Snowfall');
    } else {
      this.weatherTimer = 0;
      this.showToast('Weather Set: Auto Cycle');
    }
  }

  public setGraphicsQuality(preset: GraphicsQuality, announce = true) {
    this.graphicsQuality = preset;
    const baseDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      let shadowBounds = 88;
      switch (preset) {
        case 'low':
          this.renderer.setPixelRatio(1);
          this.renderer.shadowMap.enabled = false;
          this.sunLight.castShadow = false;
          this.camera.far = 250;
          this.scene.environmentIntensity = 0.72;
          break;
        case 'medium':
          this.renderer.setPixelRatio(Math.min(baseDpr, 1.3));
          this.renderer.shadowMap.enabled = true;
          this.sunLight.castShadow = true;
          this.sunLight.shadow.mapSize.set(1024, 1024);
          shadowBounds = 68;
          this.camera.far = 350;
          this.scene.environmentIntensity = 0.92;
          break;
        case 'high':
          this.renderer.setPixelRatio(Math.min(baseDpr, 1.75));
          this.renderer.shadowMap.enabled = true;
          this.sunLight.castShadow = true;
          this.sunLight.shadow.mapSize.set(2048, 2048);
          shadowBounds = 88;
          this.camera.far = 520;
          this.scene.environmentIntensity = 1.08;
          break;
        case 'ultra':
          this.renderer.setPixelRatio(Math.min(baseDpr, 2.0));
          this.renderer.shadowMap.enabled = true;
          this.sunLight.castShadow = true;
          this.sunLight.shadow.mapSize.set(2048, 2048);
          shadowBounds = 112;
          this.camera.far = 720;
          this.scene.environmentIntensity = 1.28;
          break;
      }
      this.sunLight.shadow.camera.left = -shadowBounds;
      this.sunLight.shadow.camera.right = shadowBounds;
      this.sunLight.shadow.camera.top = shadowBounds;
      this.sunLight.shadow.camera.bottom = -shadowBounds;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.camera.updateProjectionMatrix();
    }

    if (announce) {
      this.showToast(`Graphics Preset: ${preset.toUpperCase()}`);
    }
  }

  public startMission(missionId: MissionId) {
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;

    this.clearCustomDestination();
    this.pendingMission = mission;
    this.activeMission = null;
    this.missionStepIndex = 0;
    this.missionTimerSec = null;
    this.rivalActive = false;
    this.rivalRig.root.visible = false;
    this.health = this.maxHealth;
    this.refreshBeaconVisibility();

    // Teleport player cleanly to mission start briefing spot if far away
    if (Math.hypot(this.playerPos.x - mission.startPos.x, this.playerPos.z - mission.startPos.z) > 22) {
      if (this.activeVehicle) {
        this.activeVehicle.speed = 0;
        this.activeVehicle = null;
        this.mascot.root.visible = true;
      }
      this.playerPos.set(mission.startPos.x + 2.5, 0, mission.startPos.z + 2.5);
    }

    if (missionId === 'm2_mump2p') {
      const nearVeh = this.vehicles.some(
        (v) => Math.hypot(v.x - 84, v.z + 84) < 18
      );
      if (!nearVeh) {
        const mpCar = this.vehicles.find((v) => v.id === 'mp_car');
        if (mpCar && this.activeVehicle !== mpCar) {
          mpCar.x = 80;
          mpCar.z = -76;
          mpCar.yaw = 0;
          mpCar.speed = 0;
          mpCar.rig.root.position.set(80, 0, -76);
          mpCar.rig.root.rotation.y = 0;
        }
      }
    }

    this.beginCutscene({
      ...mission.introCutscene,
      onFinishAction: 'begin_mission',
    });
  }

  private beginCutscene(payload: CutscenePayload) {
    this.activeCutscene = payload;
    this.cutsceneElapsed = 0;
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.callbacks.onPlayCutscene(payload);
  }

  public finishCutscene() {
    const c = this.activeCutscene;
    this.activeCutscene = null;
    if (!c) return;

    if (c.onFinishAction === 'begin_mission' && this.pendingMission) {
      this.activeMission = this.pendingMission;
      this.pendingMission = null;
      this.missionStepIndex = 0;
      this.missionTimerSec = this.activeMission.timeLimitSec ?? null;
      if (this.activeMission.id === 'm2_mump2p') {
        this.activateRivalChase();
      }
      this.updateCheckpointVisual();
      soundEngine.playCheckpoint();
      voiceEngine.playMissionBriefing(this.activeMission.id);
      this.showToast(`Mission Active: ${this.activeMission.title}`);
    } else if (c.onFinishAction === 'advance_step') {
      this.advanceMissionStepImmediate();
    } else if (c.onFinishAction === 'complete_mission' && this.pendingMission) {
      const done = this.pendingMission;
      this.pendingMission = null;
      if (done.id === 'm5_memory_layer') {
        this.city.finalBeamsGroup.visible = true;
      }
      voiceEngine.announceMissionComplete(done.title);
      this.callbacks.onMissionCompleted(done);
      this.refreshBeaconVisibility();
    }
  }

  private activateRivalChase() {
    this.rivalActive = true;
    this.rivalPos.set(84, 0, -56);
    this.rivalYaw = 0;
    this.rivalWaypointIdx = 1;
    this.rivalFarTimer = 0;
    this.rivalRig.root.position.copy(this.rivalPos);
    this.rivalRig.root.visible = true;
  }

  public completeActivePuzzle() {
    this.modalPaused = false;
    if (!this.activeMission) return;
    const step = this.activeMission.steps[this.missionStepIndex];
    if (step?.triggersCutscene) {
      this.beginCutscene({
        ...step.triggersCutscene,
        onFinishAction: 'advance_step',
      });
    } else {
      this.advanceMissionStepImmediate();
    }
  }

  public abandonMission() {
    this.activeMission = null;
    this.pendingMission = null;
    this.activeCutscene = null;
    this.missionStepIndex = 0;
    this.missionTimerSec = null;
    this.rivalActive = false;
    this.rivalRig.root.visible = false;
    this.beaconCooldown = 3.0;
    this.checkpointGroup.visible = false;
    this.refreshBeaconVisibility();
    this.showToast('Mission cancelled — Free Roam active');
  }

  private failMission(reason: string) {
    if (!this.activeMission) return;
    const id = this.activeMission.id;
    this.activeMission = null;
    this.pendingMission = null;
    this.missionStepIndex = 0;
    this.missionTimerSec = null;
    this.rivalActive = false;
    this.rivalRig.root.visible = false;
    this.beaconCooldown = 3.0;
    this.checkpointGroup.visible = false;
    soundEngine.playDamage();
    voiceEngine.announceMissionFailed(reason);
    this.refreshBeaconVisibility();
    this.callbacks.onMissionFailed(id, reason);
  }

  public teleportToMissionStart(missionId: MissionId) {
    this.seatedChair = null;
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    this.beaconCooldown = 2.0;
    if (this.activeVehicle) {
      this.activeVehicle.x = mission.startPos.x + 5;
      this.activeVehicle.z = mission.startPos.z + 5;
      this.activeVehicle.speed = 0;
    } else {
      this.playerPos.set(mission.startPos.x + 4, 0, mission.startPos.z + 4);
      this.playerVelY = 0;
    }
    this.showToast(`Fast-traveled to ${mission.districtName}`);
  }

  public teleportToAcademy(insideClassroom = false) {
    this.seatedChair = null;
    if (this.activeVehicle) {
      this.activeVehicle.speed = 0;
      this.activeVehicle = null;
      this.mascot.root.visible = true;
      this.rebuildCameraVehicleOccluders();
    }
    if (insideClassroom) {
      this.playerPos.set(30.0, 0.3, 130.0);
      this.playerYaw = 0;
      this.camYaw = Math.PI;
      this.camPitch = 0.25;
      this.showToast('Entered Optimum Academy Classroom!');
    } else {
      this.playerPos.set(ACADEMY_LOCATION.entranceX, 0.27, ACADEMY_LOCATION.entranceZ - 1.5);
      this.playerYaw = 0;
      this.camYaw = Math.PI;
      this.camPitch = 0.32;
      this.showToast('Arrived at Optimum Academy!');
    }
    this.playerVelY = 0;
    this.playerGrounded = true;
  }

  public resetClassroomCamera() {
    this.classroomCamYawOffset = 0;
    this.classroomCamPitchOffset = 0.08;
    this.classroomCamZoom = 2.85;
  }

  public sitAtNearestClassroomSeat(targetSeat?: AcademySeatSpot | null) {
    const seats = this.city.academy.seats;
    if (seats.length === 0) return;
    let best = targetSeat ?? seats[0];
    if (!targetSeat) {
      let bestDist = Infinity;
      for (const s of seats) {
        const d = Math.hypot(s.seatX - this.playerPos.x, s.seatZ - this.playerPos.z);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      // If coming from outside classroom, pick front-center desk (seats[0])
      if (bestDist > 8.5) {
        best = seats[0];
      }
    }
    this.seatedChair = best;
    this.playerPos.set(best.seatX, best.seatY - 0.14, best.seatZ);
    this.playerYaw = best.yaw;
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.resetClassroomCamera();
  }

  public standUpFromChair() {
    if (!this.seatedChair) return;
    const seat = this.seatedChair;
    this.seatedChair = null;
    this.academyLessonFocus = null;
    this.playerPos.set(seat.standX, 0.3, seat.standZ);
    this.playerYaw = seat.yaw;
    this.camYaw = Math.PI;
    this.camPitch = 0.24;
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.showToast('Stood up — walk closer to Prof. Muriel Médard & Smart Board');
  }

  public getAcademyDemoController(): AcademyDemoController {
    return this.city.academy.demo;
  }

  public setAcademyLessonFocus(
    active: boolean,
    chapterId: AcademyChapterId = 'optimum',
    focusMode: 'lecture' | 'lab' | 'quiz' = 'lecture',
    segmentIdx = 0,
    lang: VoiceLanguage = 'en'
  ) {
    if (!active) {
      this.academyLessonFocus = null;
      this.academyTeacherFocus = 'player';
      return;
    }

    const wasInactive = !this.academyLessonFocus?.active;
    const prevChapter = this.academyLessonFocus?.chapterId;
    const prevSeg = this.academyLessonFocus?.segmentIdx;

    if (wasInactive) {
      if (!this.isInsideAcademyBuilding()) {
        this.teleportToAcademy(true);
      }
      if (!this.seatedChair && this.playerPos.z < 138.5) {
        this.sitAtNearestClassroomSeat();
      } else {
        this.resetClassroomCamera();
      }
    }

    const chapter = ACADEMY_CHAPTERS.find((c) => c.id === chapterId) ?? ACADEMY_CHAPTERS[0];
    const seg = chapter.segments[Math.min(segmentIdx, chapter.segments.length - 1)] ?? chapter.segments[0];
    this.academyTeacherFocus = seg.teacherFocus ?? 'player';

    if (prevChapter !== chapterId || prevSeg !== segmentIdx) {
      this.city.academy.demo.syncToTeachingStep(chapterId, segmentIdx);
    }
    this.city.academy.updateSmartBoard(chapterId, segmentIdx, lang);
    this.academyLessonFocus = { active: true, focusMode, chapterId, segmentIdx };
  }

  public handleAcademyPointerTap(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.academyRaycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.academyRaycaster.intersectObjects(this.city.academy.demo.interactables, true);
    if (hits.length > 0) {
      let cur: THREE.Object3D | null = hits[0].object;
      while (cur) {
        const action = cur.userData?.demoAction as string | undefined;
        if (action) {
          this.city.academy.demo.triggerAction(action);
          soundEngine.playCheckpoint();
          return action;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  public isInsideAcademyBuilding(x = this.playerPos.x, z = this.playerPos.z): boolean {
    const b = this.city.academy.bounds;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  }

  public isPlayerIndoors(
    x = this.playerPos.x,
    y = this.playerPos.y,
    z = this.playerPos.z
  ): boolean {
    const b = this.city.academy.bounds;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y < 11.45;
  }

  public isPlayerUnderCover(
    x = this.playerPos.x,
    y = this.playerPos.y,
    z = this.playerPos.z
  ): boolean {
    const shelters = this.city.weatherShelters;
    for (let i = 0; i < shelters.length; i++) {
      const s = shelters[i];
      if (
        s.isEnterable &&
        x >= s.minX &&
        x <= s.maxX &&
        z >= s.minZ &&
        z <= s.maxZ &&
        y < s.roofY - 0.15
      ) {
        return true;
      }
    }
    return false;
  }

  public toggleDayNight() {
    this.autoCycle = false;
    this.dayTime = this.isNightNow() ? 0.28 : 0.78;
    this.applyDayNightVisuals();
    this.showToast(this.isNightNow() ? 'Night Mode Activated' : 'Daylight Mode Activated');
  }

  public setFinalCinematic(active: boolean) {
    this.cinematicMode = active;
    this.city.finalBeamsGroup.visible =
      active || this.progress.completedMissions.includes('m5_memory_layer');
  }

  public showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
  }

  private isNightNow(): boolean {
    return this.dayTime > 0.56 || this.dayTime < 0.08;
  }

  private applyDayNightVisuals() {
    const sunAngle = this.dayTime * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);

    _sunDirVec.set(sunX * 0.85, Math.max(-0.25, sunY), 0.45).normalize();

    const snapX = Math.round(this.playerPos.x / 4) * 4;
    const snapZ = Math.round(this.playerPos.z / 4) * 4;
    this.sunLight.position.set(
      snapX + sunX * 110,
      Math.max(18, sunY * 120 + 25),
      snapZ + 65
    );
    this.sunLight.target.position.set(snapX, 0, snapZ);

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.25) / 0.9, 0, 1);
    const duskFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 3.5, 0, 1);
    const indoorDamp = 1 - this.indoorShelterFactor * 0.86;
    const rainMix = this.weatherRainLevel * indoorDamp;
    const snowMix = this.weatherSnowLevel * indoorDamp;
    const overcastMix = Math.min(1, rainMix + snowMix * 0.65);

    _skyColor.copy(_nightBg).lerp(_dayBg, dayFactor).lerp(_duskBg, duskFactor * 0.65);
    _skyColor.lerp(_rainBg, rainMix * 0.55);
    _skyColor.lerp(_snowBg, snowMix * 0.45);
    (this.scene.background as THREE.Color).copy(_skyColor);
    (this.scene.fog as THREE.FogExp2).color.copy(_skyColor);
    const baseFog = THREE.MathUtils.lerp(0.0046, 0.0026, dayFactor);
    const qFogBoost = this.graphicsQuality === 'low' ? 0.0012 : 0;
    (this.scene.fog as THREE.FogExp2).density =
      baseFog + rainMix * 0.0024 + snowMix * 0.002 + qFogBoost;

    this.sunLight.intensity =
      THREE.MathUtils.lerp(0.55, 2.05, dayFactor) * (1 - overcastMix * 0.42);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.46, 0.92, dayFactor);

    const nightGlow = Math.max(1 - dayFactor, overcastMix * 0.32);
    this.city.windowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.22, 1.05, nightGlow);
    this.city.lampBulbMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.22, 1.9, nightGlow);

    // Wet reflective outdoor asphalt during rain & active puddles
    const wetRoadFactor = Math.max(this.weatherRainLevel, this.puddleLevel);
    this.city.asphaltMaterial.roughness = THREE.MathUtils.lerp(0.85, 0.19, wetRoadFactor);
    this.city.asphaltMaterial.metalness = THREE.MathUtils.lerp(0.18, 0.46, wetRoadFactor);

    if (this.skyUniforms) {
      this.skyUniforms.uSunDir.value.copy(_sunDirVec);
      this.skyUniforms.uDayFactor.value = dayFactor;
      this.skyUniforms.uDuskFactor.value = duskFactor;
      this.skyUniforms.uOvercast.value = Math.min(
        1,
        this.weatherRainLevel + this.weatherSnowLevel * 0.6
      );
    }
  }

  private updateCheckpointVisual() {
    if (!this.activeMission) {
      this.checkpointGroup.visible = false;
      return;
    }
    const step = this.activeMission.steps[this.missionStepIndex];
    if (!step) {
      this.checkpointGroup.visible = false;
      return;
    }
    this.checkpointGroup.visible = true;
    if (step.isChaseIntercept && this.rivalActive) {
      this.checkpointGroup.position.set(this.rivalPos.x, 0, this.rivalPos.z);
    } else {
      this.checkpointGroup.position.set(step.x, 0, step.z);
    }
    const col = new THREE.Color(this.activeMission.accentColor);
    (this.checkpointRing.material as THREE.MeshBasicMaterial).color.copy(col);
    const coreMat = this.checkpointCore.material as THREE.MeshStandardMaterial;
    coreMat.color.copy(col);
    coreMat.emissive.copy(col);
  }

  private getGroundHeightAt(x: number, z: number): number {
    if (Math.hypot(x, z) <= 28.5) return 0.4;
    if (Math.abs(x - 42) <= 26 && Math.abs(z - 126) <= 26) {
      return this.city.academy.getFloorHeight(x, z, this.playerPos.y);
    }
    if (Math.abs(x + 42) <= 26 && Math.abs(z - 126) <= 26) {
      return 0.27;
    }
    const blocks = [-126, -42, 42, 126];
    for (const bx of blocks) {
      if (Math.abs(x - bx) <= 31) {
        for (const bz of blocks) {
          if (Math.abs(z - bz) <= 31) return 0.19;
        }
      }
    }
    return 0;
  }

  private resolveVehicleObb(
    cx: number,
    cz: number,
    radius: number,
    vx: number,
    vz: number,
    vyaw: number,
    halfW: number,
    halfL: number
  ): { x: number; z: number; hit: boolean } {
    const cosY = Math.cos(vyaw);
    const sinY = Math.sin(vyaw);
    const dx = cx - vx;
    const dz = cz - vz;

    // Transform circle center into vehicle local coordinates
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;

    const clampedX = THREE.MathUtils.clamp(lx, -halfW, halfW);
    const clampedZ = THREE.MathUtils.clamp(lz, -halfL, halfL);

    const diffX = lx - clampedX;
    const diffZ = lz - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq >= radius * radius) {
      return { x: cx, z: cz, hit: false };
    }

    let pushLx = 0;
    let pushLz = 0;
    if (distSq > 0.00001) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pushLx = (diffX / dist) * push;
      pushLz = (diffZ / dist) * push;
    } else {
      const dLeft = Math.abs(lx + halfW);
      const dRight = Math.abs(halfW - lx);
      const dBack = Math.abs(lz + halfL);
      const dFront = Math.abs(halfL - lz);
      const minD = Math.min(dLeft, dRight, dBack, dFront);
      if (minD === dLeft) pushLx = -(halfW + radius + lx);
      else if (minD === dRight) pushLx = halfW + radius - lx;
      else if (minD === dBack) pushLz = -(halfL + radius + lz);
      else pushLz = halfL + radius - lz;
    }

    const worldPushX = pushLx * cosY + pushLz * sinY;
    const worldPushZ = -pushLx * sinY + pushLz * cosY;
    return { x: cx + worldPushX, z: cz + worldPushZ, hit: true };
  }

  private resolveCircleColliders(x: number, z: number, radius: number): [number, number] {
    let rx = THREE.MathUtils.clamp(x, -CITY_HALF_EXTENT + 2.2, CITY_HALF_EXTENT - 2.2);
    let rz = THREE.MathUtils.clamp(z, -CITY_HALF_EXTENT + 2.2, CITY_HALF_EXTENT - 2.2);

    for (let i = 0; i < this.city.colliders.length; i++) {
      const c: BoxCollider = this.city.colliders[i];
      const closestX = THREE.MathUtils.clamp(rx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(rz, c.minZ, c.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const dLeft = Math.abs(rx - c.minX);
          const dRight = Math.abs(c.maxX - rx);
          const dTop = Math.abs(rz - c.minZ);
          const dBottom = Math.abs(c.maxZ - rz);
          const minD = Math.min(dLeft, dRight, dTop, dBottom);
          if (minD === dLeft) rx = c.minX - radius;
          else if (minD === dRight) rx = c.maxX + radius;
          else if (minD === dTop) rz = c.minZ - radius;
          else rz = c.maxZ + radius;
        }
      }
    }
    return [rx, rz];
  }

  private resolveOnFootCollisions(
    x: number,
    z: number,
    radius = 0.56
  ): { x: number; z: number; hitTraffic: boolean } {
    let rx = x;
    let rz = z;
    let hitTraffic = false;

    for (let pass = 0; pass < 2; pass++) {
      [rx, rz] = this.resolveCircleColliders(rx, rz, radius);

      // All world vehicles (solid OBB hull)
      for (const v of this.vehicles) {
        if (v === this.activeVehicle) continue;
        const res = this.resolveVehicleObb(
          rx,
          rz,
          radius,
          v.x,
          v.z,
          v.yaw,
          v.rig.halfWidth + 0.06,
          v.rig.halfLength + 0.06
        );
        rx = res.x;
        rz = res.z;
      }

      // Rival Chase Vehicle
      if (this.rivalActive) {
        const res = this.resolveVehicleObb(
          rx,
          rz,
          radius,
          this.rivalPos.x,
          this.rivalPos.z,
          this.rivalYaw,
          this.rivalRig.halfWidth + 0.06,
          this.rivalRig.halfLength + 0.06
        );
        rx = res.x;
        rz = res.z;
      }

      // Moving AI Traffic Cars
      for (const t of this.traffic) {
        const tx = t.axis === 'x' ? t.pos : t.laneCoord;
        const tz = t.axis === 'x' ? t.laneCoord : t.pos;
        const tYaw = t.mesh.rotation.y;
        const res = this.resolveVehicleObb(rx, rz, radius, tx, tz, tYaw, 1.04, 2.16);
        if (res.hit) {
          rx = res.x;
          rz = res.z;
          hitTraffic = true;
        }
      }

      // Story NPCs
      for (const m of MISSIONS) {
        const dx = rx - m.npcPos.x;
        const dz = rz - m.npcPos.z;
        const dist = Math.hypot(dx, dz);
        const minD = radius + 0.45;
        if (dist < minD) {
          const push = minD - dist;
          if (dist > 0.001) {
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            rx += minD;
          }
        }
      }

      // Walking Pedestrians
      for (const p of this.pedestrians) {
        const dx = rx - p.x;
        const dz = rz - p.z;
        const dist = Math.hypot(dx, dz);
        const minD = radius + 0.36;
        if (dist < minD) {
          const push = minD - dist;
          if (dist > 0.001) {
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            rx += minD;
          }
        }
      }
    }

    return { x: rx, z: rz, hitTraffic };
  }

  private resolveDrivingVehicleCollisions(
    v: ParkedVehicle,
    nextX: number,
    nextZ: number
  ): { x: number; z: number; collided: boolean; impactStrength: number } {
    let rx = nextX;
    let rz = nextZ;
    let collided = false;
    let impactStrength = 0;

    const sinY = Math.sin(v.yaw);
    const cosY = Math.cos(v.yaw);
    const sampleR = v.rig.halfWidth + 0.08;
    const offsets = [-v.rig.halfLength * 0.56, 0, v.rig.halfLength * 0.56];

    for (let pass = 0; pass < 2; pass++) {
      // 1. City static colliders checked across front, middle, rear hull circles
      for (const off of offsets) {
        const sx = rx + sinY * off;
        const sz = rz + cosY * off;
        const [cx, cz] = this.resolveCircleColliders(sx, sz, sampleR);
        const dx = cx - sx;
        const dz = cz - sz;
        if (Math.abs(dx) > 0.001 || Math.abs(dz) > 0.001) {
          rx += dx;
          rz += dz;
          collided = true;
          impactStrength = Math.max(impactStrength, Math.hypot(dx, dz) * 3 + Math.abs(v.speed) / 32);
        }
      }

      // 2. Other parked vehicles
      for (const other of this.vehicles) {
        if (other === v) continue;
        for (const off of offsets) {
          const sx = rx + sinY * off;
          const sz = rz + cosY * off;
          const res = this.resolveVehicleObb(
            sx,
            sz,
            sampleR,
            other.x,
            other.z,
            other.yaw,
            other.rig.halfWidth,
            other.rig.halfLength
          );
          if (res.hit) {
            const pushX = res.x - sx;
            const pushZ = res.z - sz;
            rx += pushX * 0.85;
            rz += pushZ * 0.85;
            const [ox, oz] = this.resolveCircleColliders(
              other.x - pushX * 0.25,
              other.z - pushZ * 0.25,
              other.rig.halfWidth + 0.1
            );
            other.x = ox;
            other.z = oz;
            other.rig.root.position.set(other.x, this.getGroundHeightAt(other.x, other.z), other.z);
            collided = true;
            impactStrength = Math.max(impactStrength, Math.abs(v.speed) / 28);
          }
        }
      }

      // 3. AI Traffic cars
      for (const t of this.traffic) {
        const tx = t.axis === 'x' ? t.pos : t.laneCoord;
        const tz = t.axis === 'x' ? t.laneCoord : t.pos;
        const tYaw = t.mesh.rotation.y;
        for (const off of offsets) {
          const sx = rx + sinY * off;
          const sz = rz + cosY * off;
          const res = this.resolveVehicleObb(sx, sz, sampleR, tx, tz, tYaw, 1.0, 2.1);
          if (res.hit) {
            rx += res.x - sx;
            rz += res.z - sz;
            t.stopTimer = 1.6;
            t.currentSpeed = 0;
            collided = true;
            impactStrength = Math.max(impactStrength, Math.abs(v.speed) / 24);
          }
        }
      }

      // 4. Story NPCs (never clip through mission NPCs)
      for (const m of MISSIONS) {
        for (const off of offsets) {
          const sx = rx + sinY * off;
          const sz = rz + cosY * off;
          const dx = sx - m.npcPos.x;
          const dz = sz - m.npcPos.z;
          const dist = Math.hypot(dx, dz);
          const minD = sampleR + 0.55;
          if (dist < minD && dist > 0.001) {
            const push = minD - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
            collided = true;
          }
        }
      }
    }

    return { x: rx, z: rz, collided, impactStrength };
  }

  private getDoorWorldPosition(v: ParkedVehicle, doorIdx: number): { x: number; z: number } {
    const off = v.rig.doorOffsets[doorIdx] ?? v.rig.doorOffsets[0];
    const cosY = Math.cos(v.yaw);
    const sinY = Math.sin(v.yaw);
    return {
      x: v.x + off.x * cosY + off.z * sinY,
      z: v.z - off.x * sinY + off.z * cosY,
    };
  }

  private getSeatWorldPosition(v: ParkedVehicle): THREE.Vector3 {
    const cosY = Math.cos(v.yaw);
    const sinY = Math.sin(v.yaw);
    const groundY = this.getGroundHeightAt(v.x, v.z);
    return new THREE.Vector3(
      v.x + v.rig.seatOffset.x * cosY + v.rig.seatOffset.z * sinY,
      groundY + v.rig.seatOffset.y,
      v.z - v.rig.seatOffset.x * sinY + v.rig.seatOffset.z * cosY
    );
  }

  private beginEnterVehicle(v: ParkedVehicle) {
    if (this.vehicleTransition || this.activeVehicle) return;
    soundEngine.unlock();
    soundEngine.playDoorToggle();
    const endPos = this.getSeatWorldPosition(v);
    this.vehicleTransition = {
      mode: 'enter',
      vehicle: v,
      elapsed: 0,
      duration: 0.36,
      startPos: this.playerPos.clone(),
      endPos,
      startYaw: this.playerYaw,
      endYaw: v.yaw,
    };
  }

  private beginExitVehicle() {
    if (!this.activeVehicle || this.vehicleTransition) return;
    const v = this.activeVehicle;
    v.speed = 0;

    // Choose unobstructed left or right door ground point
    const leftDoor = this.getDoorWorldPosition(v, 0);
    const rightDoor = this.getDoorWorldPosition(v, 1);
    const leftResolved = this.resolveCircleColliders(leftDoor.x, leftDoor.z, 0.56);
    const rightResolved = this.resolveCircleColliders(rightDoor.x, rightDoor.z, 0.56);
    const leftBlocked = Math.hypot(leftResolved[0] - leftDoor.x, leftResolved[1] - leftDoor.z) > 0.35;
    const chosen = leftBlocked ? rightResolved : leftResolved;
    const groundY = this.getGroundHeightAt(chosen[0], chosen[1]);

    const seatPos = this.getSeatWorldPosition(v);
    this.activeVehicle = null;
    soundEngine.playDoorToggle();
    soundEngine.updateEngine(false, 0);

    this.vehicleTransition = {
      mode: 'exit',
      vehicle: v,
      elapsed: 0,
      duration: 0.34,
      startPos: seatPos,
      endPos: new THREE.Vector3(chosen[0], groundY, chosen[1]),
      startYaw: v.yaw,
      endYaw: v.yaw + (leftBlocked ? -Math.PI / 2 : Math.PI / 2),
    };
  }

  private rayIntersectsCollider(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    c: BoxCollider
  ): number | null {
    if (c.maxY < 1.8) return null; // Ignore low curbs/benches so camera glides freely
    const minY = 0;
    let tmin = 0;
    let tmax = maxDist;

    const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
    let t1 = (c.minX - origin.x) * invX;
    let t2 = (c.maxX - origin.x) * invX;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
    t1 = (minY - origin.y) * invY;
    t2 = (c.maxY - origin.y) * invY;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;
    t1 = (c.minZ - origin.z) * invZ;
    t2 = (c.maxZ - origin.z) * invZ;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    return tmin > 0.05 && tmin <= maxDist ? tmin : null;
  }

  private resolveCameraOcclusion(
    lookTarget: THREE.Vector3,
    desiredPos: THREE.Vector3,
    outPos: THREE.Vector3
  ): THREE.Vector3 {
    const dir = _v1.copy(desiredPos).sub(lookTarget);
    const maxDist = dir.length();
    if (maxDist < 0.5) return outPos.copy(desiredPos);
    dir.divideScalar(maxDist);

    let bestDist = maxDist;

    // 1. Fast analytical check against building/wall/pillar AABBs
    for (let i = 0; i < this.city.colliders.length; i++) {
      const hit = this.rayIntersectsCollider(lookTarget, dir, bestDist, this.city.colliders[i]);
      if (hit !== null && hit < bestDist) {
        bestDist = hit;
      }
    }

    // 2. Mesh raycast check against tree canopies, trunks, gantries & architecture
    this.camRaycaster.set(lookTarget, dir);
    this.camRaycaster.near = 0.35;
    this.camRaycaster.far = bestDist;
    const hits = this.camRaycaster.intersectObjects(this.city.cameraOccluders, true);
    if (hits.length > 0 && hits[0].distance < bestDist) {
      bestDist = hits[0].distance;
    }

    // 3. Vehicle mesh raycast (excludes activeVehicle so player's own vehicle doesn't clip camera!)
    if (this.camVehicleOccluders.length > 0) {
      this.camRaycaster.far = bestDist;
      const vehHits = this.camRaycaster.intersectObjects(this.camVehicleOccluders, true);
      if (vehHits.length > 0 && vehHits[0].distance < bestDist) {
        bestDist = vehHits[0].distance;
      }
    }

    if (bestDist < maxDist) {
      const minSafe = this.activeVehicle ? 2.8 : 1.65;
      const safeDist = Math.max(minSafe, bestDist - 0.55);
      return outPos.copy(lookTarget).addScaledVector(dir, safeDist);
    }
    return outPos.copy(desiredPos);
  }

  public enterNearestVehicleFromVoice(lang: VoiceLanguage): { ok: boolean; message: string } {
    if (this.activeVehicle) {
      return {
        ok: true,
        message:
          lang === 'hi'
            ? `आप पहले से ही ${this.activeVehicle.rig.spec.name} चला रहे हैं।`
            : `You are already driving the ${this.activeVehicle.rig.spec.name}.`,
      };
    }
    let doorReady: ParkedVehicle | null = null;
    let doorDistBest = 2.6;
    let nearestAny: ParkedVehicle | null = null;
    let nearestAnyDist = 12;

    for (const v of this.vehicles) {
      const cd = Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z);
      if (cd < nearestAnyDist) {
        nearestAnyDist = cd;
        nearestAny = v;
      }
      for (let d = 0; d < v.rig.doorOffsets.length; d++) {
        const dp = this.getDoorWorldPosition(v, d);
        const dd = Math.hypot(dp.x - this.playerPos.x, dp.z - this.playerPos.z);
        if (dd < doorDistBest) {
          doorDistBest = dd;
          doorReady = v;
        }
      }
    }

    if (doorReady) {
      this.beginEnterVehicle(doorReady);
      return {
        ok: true,
        message:
          lang === 'hi'
            ? `${doorReady.rig.spec.name} के दरवाज़े से अंदर जा रहे हैं।`
            : `Entering ${doorReady.rig.spec.name} through the door.`,
      };
    }
    if (nearestAny) {
      return {
        ok: false,
        message:
          lang === 'hi'
            ? `${nearestAny.rig.spec.name} पास में है — अंदर जाने के लिए वाहन के दरवाज़े के पास जाएँ।`
            : `Walk closer to the door of ${nearestAny.rig.spec.name} to enter.`,
      };
    }
    return {
      ok: false,
      message:
        lang === 'hi'
          ? 'आस-पास कोई वाहन नहीं है। सड़कों पर खड़ी कार या बाइक के दरवाज़े के पास जाएँ।'
          : 'No vehicle nearby. Walk up to a parked car or bike door first.',
    };
  }

  public exitActiveVehicleFromVoice(lang: VoiceLanguage): { ok: boolean; message: string } {
    if (!this.activeVehicle) {
      return {
        ok: false,
        message:
          lang === 'hi'
            ? 'आप अभी किसी वाहन के अंदर नहीं हैं।'
            : 'You are not currently inside a vehicle.',
      };
    }
    const name = this.activeVehicle.rig.spec.name;
    this.beginExitVehicle();
    return {
      ok: true,
      message:
        lang === 'hi'
          ? `${name} से बाहर निकल रहे हैं।`
          : `Stepping out of the ${name}.`,
    };
  }

  public getNextObjectiveSummary(lang: VoiceLanguage): string {
    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIndex];
      const tx = step?.isChaseIntercept && this.rivalActive ? this.rivalPos.x : step?.x ?? 0;
      const tz = step?.isChaseIntercept && this.rivalActive ? this.rivalPos.z : step?.z ?? 0;
      const dist = Math.round(Math.hypot(tx - this.playerPos.x, tz - this.playerPos.z));
      if (lang === 'hi') {
        return `मिशन ${this.activeMission.number} सक्रिय है। आपका अगला लक्ष्य है: ${step?.label ?? ''}, दूरी लगभग ${dist} मीटर।`;
      }
      return `Active mission ${this.activeMission.title}. Next objective: ${step?.label ?? ''}, ${dist} meters away.`;
    }
    const nextUnfinished = MISSIONS.find(
      (m) => !this.progress.completedMissions.includes(m.id)
    );
    if (nextUnfinished) {
      const dist = Math.round(
        Math.hypot(
          nextUnfinished.startPos.x - this.playerPos.x,
          nextUnfinished.startPos.z - this.playerPos.z
        )
      );
      if (lang === 'hi') {
        return `आपका अगला स्टोरी मिशन ${nextUnfinished.districtName} में है — ${nextUnfinished.npcName} से मिलें (${dist} मीटर दूर)।`;
      }
      return `Your next story mission is in ${nextUnfinished.districtName}. Meet ${nextUnfinished.npcName}, ${dist} meters away.`;
    }
    return lang === 'hi'
      ? 'आप सभी 5 स्टोरी मिशन पूरे कर चुके हैं! शहर में फ्री रोम का आनंद लें।'
      : 'All five story missions are complete! Enjoy free roam across Optimum City.';
  }

  public getActiveMissionId(): MissionId | null {
    return this.activeMission?.id ?? null;
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      this.update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number, elapsed: number) {
    if (this.autoCycle) {
      this.dayTime = (this.dayTime + dt * 0.0045) % 1;
    }

    // Weather state, accumulation, indoor shelter detection & outdoor-sealed rain/snow physics
    if (this.weatherMode === 'auto') {
      this.weatherTimer += dt;
      if (this.weatherTimer > 48) {
        this.weatherTimer = 0;
        this.weatherCycleStage = (this.weatherCycleStage + 1) % 4;
        this.weatherRainTarget = this.weatherCycleStage === 1 ? 1 : 0;
        this.weatherSnowTarget = this.weatherCycleStage === 3 ? 1 : 0;
      }
    }
    this.weatherRainLevel = THREE.MathUtils.damp(
      this.weatherRainLevel,
      this.weatherRainTarget,
      0.42,
      dt
    );
    this.weatherSnowLevel = THREE.MathUtils.damp(
      this.weatherSnowLevel,
      this.weatherSnowTarget,
      0.38,
      dt
    );

    // Outdoor rainwater puddle & snow surface accumulation (indoors strictly masked in shader)
    if (this.weatherRainLevel > 0.25) {
      this.puddleLevel = Math.min(1, this.puddleLevel + dt * 0.15 * this.weatherRainLevel);
      this.snowAccumulation = Math.max(0, this.snowAccumulation - dt * 0.14);
    } else {
      this.puddleLevel = Math.max(0, this.puddleLevel - dt * 0.045);
    }
    if (this.weatherSnowLevel > 0.25) {
      this.snowAccumulation = Math.min(1, this.snowAccumulation + dt * 0.12 * this.weatherSnowLevel);
    } else if (this.weatherRainLevel <= 0.25) {
      this.snowAccumulation = Math.max(0, this.snowAccumulation - dt * 0.032);
    }

    this.city.weatherUniforms.uTime.value = elapsed;
    this.city.weatherUniforms.uRainLevel.value = Math.max(this.weatherRainLevel, this.puddleLevel * 0.65);
    this.city.weatherUniforms.uSnowLevel.value = this.snowAccumulation;

    const puddleVis = Math.max(this.puddleLevel, this.weatherRainLevel * 0.65);
    this.city.puddleMesh.visible = puddleVis > 0.02;
    this.city.puddleMat.opacity = THREE.MathUtils.clamp(puddleVis * 0.88, 0, 0.88);

    // Indoor/Outdoor Detection: cleanly stop precipitation indoors and resume outdoors
    const indoorsNow = this.isPlayerIndoors();
    if (indoorsNow !== this.wasPlayerIndoors) {
      this.wasPlayerIndoors = indoorsNow;
      if (indoorsNow && (this.weatherRainLevel > 0.2 || this.weatherSnowLevel > 0.2)) {
        this.showToast('Inside Optimum Academy — Sheltered from weather');
      }
    }
    this.indoorShelterFactor = THREE.MathUtils.damp(
      this.indoorShelterFactor,
      indoorsNow ? 1 : 0,
      indoorsNow ? 6.5 : 4.2,
      dt
    );
    const outdoorParticleVis = Math.max(0, 1 - this.indoorShelterFactor);

    if (this.skyUniforms) {
      this.skyUniforms.uTime.value = elapsed;
    }
    this.skyDome.position.copy(this.playerPos);

    // Rain particle simulation with wall/roof/door/canopy collision
    const rainAllowed =
      this.graphicsQuality !== 'low' &&
      this.weatherRainLevel > 0.05 &&
      outdoorParticleVis > 0.04;
    this.rainPoints.visible = rainAllowed;
    if (rainAllowed) {
      const rainBudget =
        this.graphicsQuality === 'ultra'
          ? 1600
          : this.graphicsQuality === 'high'
          ? 950
          : 420;
      this.rainPoints.geometry.setDrawRange(0, rainBudget);
      this.rainPoints.position.set(0, 0, 0);
      (this.rainPoints.material as THREE.PointsMaterial).opacity =
        0.54 * this.weatherRainLevel * outdoorParticleVis;

      const arr = this.rainPositions;
      const px = this.playerPos.x;
      const pz = this.playerPos.z;
      for (let i = 0; i < rainBudget; i++) {
        const idx = i * 3;
        const wx = arr[idx] - 2.6 * dt;
        const wy = arr[idx + 1] - 34 * dt;
        const wz = arr[idx + 2];

        // Keep weather grid centered around moving player in world space
        if (Math.abs(wx - px) > 36 || Math.abs(wz - pz) > 36) {
          this.respawnWeatherParticle(arr, idx, false, false);
          continue;
        }

        const stepHit = this.resolveWeatherStep(wx, wy, wz, false);
        if (stepHit.hit) {
          if (stepHit.hitType !== 'wall' && Math.random() < 0.14) {
            this.spawnRainSplash(wx, stepHit.surfaceY, wz);
          }
          this.respawnWeatherParticle(arr, idx, false, false);
        } else {
          arr[idx] = wx;
          arr[idx + 1] = wy;
          arr[idx + 2] = wz;
        }
      }
      (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Snow particle simulation with wall/roof/door/canopy collision
    const snowAllowed =
      this.graphicsQuality !== 'low' &&
      this.weatherSnowLevel > 0.05 &&
      outdoorParticleVis > 0.04;
    this.snowPoints.visible = snowAllowed;
    if (snowAllowed) {
      const snowBudget =
        this.graphicsQuality === 'ultra'
          ? 1100
          : this.graphicsQuality === 'high'
          ? 700
          : 320;
      this.snowPoints.geometry.setDrawRange(0, snowBudget);
      this.snowPoints.position.set(0, 0, 0);
      (this.snowPoints.material as THREE.PointsMaterial).opacity =
        0.85 * this.weatherSnowLevel * outdoorParticleVis;

      const sArr = this.snowPositions;
      const sPhases = this.snowPhases;
      const px = this.playerPos.x;
      const pz = this.playerPos.z;
      for (let i = 0; i < snowBudget; i++) {
        const idx = i * 3;
        const ph = sPhases[i];
        const wx = sArr[idx] + (Math.sin(elapsed * 1.3 + ph) * 0.95 - 0.55) * dt;
        const wy = sArr[idx + 1] - (3.6 + (i % 5) * 0.35) * dt;
        const wz = sArr[idx + 2] + Math.cos(elapsed * 1.05 + ph) * 0.72 * dt;

        if (Math.abs(wx - px) > 34 || Math.abs(wz - pz) > 34) {
          this.respawnWeatherParticle(sArr, idx, true, false);
          continue;
        }

        const stepHit = this.resolveWeatherStep(wx, wy, wz, true);
        if (stepHit.hit) {
          this.respawnWeatherParticle(sArr, idx, true, false);
        } else {
          sArr[idx] = wx;
          sArr[idx + 1] = wy;
          sArr[idx + 2] = wz;
        }
      }
      (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Animate outdoor raindrop splash rings
    if (rainAllowed || this.rainSplashMesh.visible) {
      let anySplashActive = false;
      let splashDirty = false;
      for (let i = 0; i < this.maxSplashCount; i++) {
        const r = this.rainSplashRings[i];
        if (!r.active) continue;
        r.age += dt;
        if (r.age >= r.maxAge || !rainAllowed) {
          r.active = false;
          this.splashDummy.scale.set(0, 0, 0);
          this.splashDummy.updateMatrix();
          this.rainSplashMesh.setMatrixAt(i, this.splashDummy.matrix);
          splashDirty = true;
          continue;
        }
        anySplashActive = true;
        splashDirty = true;
        const t = r.age / r.maxAge;
        const s = r.scale * (0.45 + t * 1.65);
        this.splashDummy.position.set(r.x, r.y, r.z);
        this.splashDummy.scale.set(s, 1, s);
        this.splashDummy.updateMatrix();
        this.rainSplashMesh.setMatrixAt(i, this.splashDummy.matrix);
      }
      this.rainSplashMesh.visible = anySplashActive;
      if (anySplashActive) {
        (this.rainSplashMesh.material as THREE.MeshBasicMaterial).opacity =
          0.44 * this.weatherRainLevel * outdoorParticleVis;
      }
      if (splashDirty) {
        this.rainSplashMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Traffic intersection signal phasing (0..7s NS green, 7..9s NS amber, 9..16s EW green, 16..18s EW amber)
    this.signalTimer = (this.signalTimer + dt) % 18;
    const nsGreen = this.signalTimer < 7;
    const nsAmber = this.signalTimer >= 7 && this.signalTimer < 9;
    const ewGreen = this.signalTimer >= 9 && this.signalTimer < 16;
    const ewAmber = this.signalTimer >= 16;
    for (let i = 0; i < this.city.trafficSignals.length; i++) {
      const sig = this.city.trafficSignals[i];
      sig.greenNs.color.setHex(nsGreen ? 0x22c55e : 0x0c331c);
      sig.amberNs.color.setHex(nsAmber ? 0xf59e0b : 0x3a2606);
      sig.redNs.color.setHex(!nsGreen && !nsAmber ? 0xef4444 : 0x3b0d14);

      sig.greenEw.color.setHex(ewGreen ? 0x22c55e : 0x0c331c);
      sig.amberEw.color.setHex(ewAmber ? 0xf59e0b : 0x3a2606);
      sig.redEw.color.setHex(!ewGreen && !ewAmber ? 0xef4444 : 0x3b0d14);
    }

    // Spin rooftop HVAC cooling fans
    for (let i = 0; i < this.city.hvacFans.length; i++) {
      this.city.hvacFans[i].rotation.y += dt * (4.2 + (i % 3) * 0.8);
    }

    this.applyDayNightVisuals();

    this.city.hqLogoSculpture.rotation.y += dt * 0.7;
    this.city.rlncLattice.rotation.y += dt * 0.9;
    this.city.rlncLattice.rotation.x += dt * 0.4;
    this.city.memoryNexusOrb.rotation.y -= dt * 0.8;
    this.city.memoryNexusOrb.position.y = 5.5 + Math.sin(elapsed * 2.2) * 0.45;
    this.city.academy.update(
      dt,
      elapsed,
      this.playerPos,
      voiceEngine.isSpeaking(),
      this.academyTeacherFocus
    );

    // Balanced LED screen illumination day & night (keeps original photo colors crisp)
    const ledBrightness = this.isNightNow() ? 1.15 : 0.78;
    for (let i = 0; i < this.city.animatedBillboards.length; i++) {
      const bb = this.city.animatedBillboards[i];
      const pulse = 0.96 + Math.sin(elapsed * 1.4 + bb.phase) * 0.04;
      for (let m = 0; m < bb.screenMats.length; m++) {
        bb.screenMats[m].emissiveIntensity = bb.baseEmissive * pulse * ledBrightness;
      }
      const accentPulse = (1.0 + Math.sin(elapsed * 2.2 + bb.phase) * 0.28) * ledBrightness;
      for (let a = 0; a < bb.accentMats.length; a++) {
        bb.accentMats[a].emissiveIntensity = accentPulse;
      }
    }

    // Animate NPCs
    this.npcs.forEach((n, idx) => {
      n.marker.rotation.y += dt * 2.1;
      n.marker.position.y = 2.55 + Math.sin(elapsed * 3 + idx) * 0.12;
      n.leftArm.rotation.x = Math.sin(elapsed * 2.2 + idx) * 0.06;
      n.rightArm.rotation.x = -Math.sin(elapsed * 2.2 + idx) * 0.06;
    });

    // Cutscene Camera Mode
    if (this.activeCutscene) {
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(false, false, 0);
      this.cutsceneElapsed += dt;
      const c = this.activeCutscene;
      const orbit = (c.orbitSpeed ?? 0) * this.cutsceneElapsed;
      const dx = c.camPos.x - c.camLook.x;
      const dz = c.camPos.z - c.camLook.z;
      const rotX = dx * Math.cos(orbit) - dz * Math.sin(orbit);
      const rotZ = dx * Math.sin(orbit) + dz * Math.cos(orbit);
      this.camera.position.set(c.camLook.x + rotX, c.camPos.y, c.camLook.z + rotZ);
      this.camera.lookAt(c.camLook.x, c.camLook.y, c.camLook.z);
      return;
    }

    if (this.modalPaused) {
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(false, false, 0);
      return;
    }

    if (this.damageCooldown > 0) this.damageCooldown -= dt;
    if (this.beaconCooldown > 0) this.beaconCooldown -= dt;

    // DeROM Security scanner beams
    this.city.securityBeams.forEach((b) => {
      b.pivot.rotation.y = b.phase + elapsed * b.speed;
      if (!this.activeVehicle && this.damageCooldown <= 0) {
        const dx = this.playerPos.x - b.originX;
        const dz = this.playerPos.z - b.originZ;
        const dist = Math.hypot(dx, dz);
        if (dist < b.length && dist > 1.0) {
          const beamDirX = Math.cos(-b.pivot.rotation.y);
          const beamDirZ = Math.sin(-b.pivot.rotation.y);
          const proj = dx * beamDirX + dz * beamDirZ;
          const perp = Math.abs(dx * -beamDirZ + dz * beamDirX);
          if (proj > 0 && proj < b.length && perp < 0.78) {
            this.health = Math.max(0, this.health - 25);
            this.damageCooldown = 0.85;
            soundEngine.playDamage();
            this.showToast('DeROM Laser Sweep Hit! Dodge the purple beams!');
            if (this.health <= 0) {
              if (this.activeMission?.id === 'm4_derom') {
                this.health = 100;
                this.failMission('The DeROM Vault security lasers neutralized you.');
              } else {
                this.health = 100;
                this.playerPos.set(84, 0, 84);
              }
            }
          }
        }
      }
    });

    // Rival Chase Car AI (Mission 2)
    if (this.rivalActive && this.activeMission?.id === 'm2_mump2p') {
      const target = RIVAL_LOOP[this.rivalWaypointIdx];
      const dx = target.x - this.rivalPos.x;
      const dz = target.z - this.rivalPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5) {
        this.rivalWaypointIdx = (this.rivalWaypointIdx + 1) % RIVAL_LOOP.length;
      } else {
        const rivalDistToPlayer = Math.hypot(
          this.rivalPos.x - this.playerPos.x,
          this.rivalPos.z - this.playerPos.z
        );
        // Rubber-band rival speed so chase feels thrilling & fair
        const rivalSpeed = rivalDistToPlayer > 72 ? 19 : rivalDistToPlayer < 18 ? 31 : 26;
        this.rivalPos.x += (dx / dist) * rivalSpeed * dt;
        this.rivalPos.z += (dz / dist) * rivalSpeed * dt;
        this.rivalYaw = Math.atan2(dx, dz);
        this.rivalRig.root.position.copy(this.rivalPos);
        this.rivalRig.root.rotation.y = this.rivalYaw;
        this.rivalRig.wheels.forEach((w) => {
          w.rotation.x += (rivalSpeed / 0.4) * dt;
        });

        if (rivalDistToPlayer > 165) {
          this.rivalFarTimer += dt;
          if (this.rivalFarTimer > 6.5) {
            this.failMission('The Rogue Interceptor escaped out of pursuit range!');
          }
        } else {
          this.rivalFarTimer = Math.max(0, this.rivalFarTimer - dt * 2);
        }
      }
    }

    // 360-Degree Spherical Camera Orbit + Vertical Pitch + Pinch/Wheel Zoom (including Live Classroom Camera)
    if (this.academyLessonFocus?.active) {
      if (Math.abs(this.input.cameraYawDelta) > 0.0001) {
        this.classroomCamYawOffset = THREE.MathUtils.clamp(
          this.classroomCamYawOffset - this.input.cameraYawDelta * this.camSensitivity,
          -1.45,
          1.45
        );
        this.input.cameraYawDelta = 0;
      }
      if (Math.abs(this.input.cameraRotateDir) > 0.01) {
        this.classroomCamYawOffset = THREE.MathUtils.clamp(
          this.classroomCamYawOffset - this.input.cameraRotateDir * 1.9 * this.camSensitivity * dt,
          -1.45,
          1.45
        );
      }
      if (Math.abs(this.input.cameraPitchDelta) > 0.0001) {
        this.classroomCamPitchOffset = THREE.MathUtils.clamp(
          this.classroomCamPitchOffset + this.input.cameraPitchDelta * this.camSensitivity,
          -0.25,
          0.52
        );
        this.input.cameraPitchDelta = 0;
      }
      if (Math.abs(this.input.cameraPitchDir) > 0.01) {
        this.classroomCamPitchOffset = THREE.MathUtils.clamp(
          this.classroomCamPitchOffset + this.input.cameraPitchDir * 1.3 * this.camSensitivity * dt,
          -0.25,
          0.52
        );
      }
      if (Math.abs(this.input.cameraZoomDelta) > 0.0001) {
        this.applyZoomDelta(this.input.cameraZoomDelta);
        this.input.cameraZoomDelta = 0;
      }
    } else {
      if (this.camManualCooldown > 0) {
        this.camManualCooldown = Math.max(0, this.camManualCooldown - dt);
      }
      if (Math.abs(this.input.cameraYawDelta) > 0.0001) {
        this.camYaw -= this.input.cameraYawDelta * this.camSensitivity;
        this.input.cameraYawDelta = 0;
        this.camManualCooldown = 2.4;
      }
      if (Math.abs(this.input.cameraRotateDir) > 0.01) {
        this.camYaw -= this.input.cameraRotateDir * 2.25 * this.camSensitivity * dt;
        this.camManualCooldown = 2.4;
      }
      if (Math.abs(this.input.cameraPitchDelta) > 0.0001) {
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + this.input.cameraPitchDelta * this.camSensitivity,
          -0.38,
          1.48
        );
        this.input.cameraPitchDelta = 0;
        this.camManualCooldown = 2.4;
      }
      if (Math.abs(this.input.cameraPitchDir) > 0.01) {
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + this.input.cameraPitchDir * 1.45 * this.camSensitivity * dt,
          -0.38,
          1.48
        );
        this.input.cameraPitchDir = 0;
        this.camManualCooldown = 2.4;
      }
      if (Math.abs(this.input.cameraZoomDelta) > 0.0001) {
        this.applyZoomDelta(this.input.cameraZoomDelta);
        this.input.cameraZoomDelta = 0;
      }
    }

    const interactPressed = this.input.interact && !this.prevInteract;
    this.prevInteract = this.input.interact;
    const jumpPressed = this.input.jump && !this.prevJump;
    this.prevJump = this.input.jump;

    // Nearest vehicle & Door-Only Entry Detection
    let nearestVeh: ParkedVehicle | null = null;
    let nearestVehDist = 4.6;
    let doorReadyVeh: ParkedVehicle | null = null;
    let doorReadyDist = 1.95;

    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      const d = Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z);
      if (d < nearestVehDist) {
        nearestVehDist = d;
        nearestVeh = v;
      }
      for (let di = 0; di < v.rig.doorOffsets.length; di++) {
        const dp = this.getDoorWorldPosition(v, di);
        const dd = Math.hypot(dp.x - this.playerPos.x, dp.z - this.playerPos.z);
        if (dd < doorReadyDist) {
          doorReadyDist = dd;
          doorReadyVeh = v;
        }
      }
    }

    // Mission Start Beacons & NPC interaction
    let nearInteractLabel: string | null = null;
    let nearbyStartBeacon: MissionStartBeacon | null = null;
    if (!this.activeMission && !this.pendingMission && !this.cinematicMode) {
      for (const b of this.startBeacons) {
        const d = Math.hypot(b.x - this.playerPos.x, b.z - this.playerPos.z);
        if (d < 2.6 && this.beaconCooldown <= 0) {
          this.startMission(b.missionId);
          break;
        }
        if (d < 5.0) {
          nearbyStartBeacon = b;
          const m = MISSIONS.find((x) => x.id === b.missionId);
          if (m) nearInteractLabel = `Talk to ${m.npcName}`;
          break;
        }
      }
    }

    let canTriggerStepInteract = false;
    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIndex];
      if (step && step.requiresInteract) {
        const d = Math.hypot(step.x - this.playerPos.x, step.z - this.playerPos.z);
        if (d <= step.radius) {
          canTriggerStepInteract = true;
          nearInteractLabel = step.label;
        }
      }
    }

    // Optimum Academy Seat, Instructor & Lab Interactive Prompts (when on foot)
    let nearAcademyTrigger = false;
    let nearAcademySeat: AcademySeatSpot | null = null;
    if (!this.activeVehicle && !this.academyLessonFocus?.active && !canTriggerStepInteract) {
      if (this.seatedChair) {
        nearAcademyTrigger = true;
        nearInteractLabel = 'Attend Class with Prof. Muriel Médard';
      } else if (this.isInsideAcademyBuilding()) {
        if (this.playerPos.y < 2.0) {
          let bestSeatDist = 2.1;
          for (const seat of this.city.academy.seats) {
            const d = Math.hypot(seat.seatX - this.playerPos.x, seat.seatZ - this.playerPos.z);
            if (d < bestSeatDist) {
              bestSeatDist = d;
              nearAcademySeat = seat;
            }
          }
        }
        if (nearAcademySeat) {
          nearInteractLabel = 'Sit Down & Attend Class';
        } else {
          for (const trig of this.city.academy.triggers) {
            const d = Math.hypot(trig.x - this.playerPos.x, trig.z - this.playerPos.z);
            if (d <= trig.radius && Math.abs(this.playerPos.y - trig.y) < 2.2) {
              nearAcademyTrigger = true;
              nearInteractLabel = trig.label;
              break;
            }
          }
        }
      }
    }

    if (interactPressed && !this.cinematicMode && !this.vehicleTransition && !this.academyLessonFocus?.active) {
      soundEngine.unlock();
      if (canTriggerStepInteract) {
        this.triggerCurrentStepAction();
      } else if (nearAcademySeat) {
        this.sitAtNearestClassroomSeat(nearAcademySeat);
        this.callbacks.onOpenAcademy();
      } else if (nearAcademyTrigger) {
        if (!this.seatedChair && this.playerPos.z < 138.5) {
          this.sitAtNearestClassroomSeat();
        }
        this.callbacks.onOpenAcademy();
      } else if (nearbyStartBeacon) {
        this.startMission(nearbyStartBeacon.missionId);
      } else if (this.activeVehicle) {
        this.beginExitVehicle();
      } else if (doorReadyVeh) {
        this.beginEnterVehicle(doorReadyVeh);
      } else if (nearestVeh) {
        this.showToast(`Move to the door of ${nearestVeh.rig.spec.name} to enter!`);
      }
    }

    if (this.customDestination) {
      const dist = Math.hypot(
        this.customDestination.x - this.playerPos.x,
        this.customDestination.z - this.playerPos.z
      );
      if (dist < 4.8) {
        this.showToast(`Arrived at ${this.customDestination.label}`);
        this.clearCustomDestination();
      }
    }

    // Player / Vehicle Physics & Enter/Exit Animations
    if (this.cinematicMode) {
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(true, false, 0);
      this.cinematicAngle += dt * 0.35;
      const radius = 58;
      this.camera.position.set(
        Math.cos(this.cinematicAngle) * radius,
        44 + Math.sin(this.cinematicAngle * 0.7) * 8,
        Math.sin(this.cinematicAngle) * radius
      );
      this.camera.lookAt(0, 48, 0);
    } else if (this.vehicleTransition) {
      const tr = this.vehicleTransition;
      tr.elapsed += dt;
      const t = Math.min(1, tr.elapsed / tr.duration);
      const ease = t * (2 - t);
      const arcY = Math.sin(t * Math.PI) * 0.45;
      const doorSwing = Math.sin(t * Math.PI);
      tr.vehicle.rig.setDoorOpen('left', doorSwing);

      this.playerPos.lerpVectors(tr.startPos, tr.endPos, ease);
      this.playerPos.y += arcY;
      const yawDiff = Math.atan2(
        Math.sin(tr.endYaw - tr.startYaw),
        Math.cos(tr.endYaw - tr.startYaw)
      );
      this.playerYaw = tr.startYaw + yawDiff * ease;

      this.mascot.root.visible = true;
      this.mascot.root.position.copy(this.playerPos);
      this.mascot.root.rotation.y = this.playerYaw;
      this.mascot.root.rotation.z = 0;
      const isTransitionBike = tr.vehicle.rig.spec.category === 'Bike';
      updateMascotAnimation(
        this.mascot,
        tr.mode === 'enter' ? 'drive' : 'jump',
        elapsed,
        dt,
        0,
        isTransitionBike,
        0
      );

      soundEngine.updateEngine(tr.mode === 'enter', 0);
      soundEngine.updateAmbientCity(true, false, 0);

      if (t >= 1) {
        tr.vehicle.rig.setDoorOpen('left', 0);
        if (tr.mode === 'enter') {
          this.activeVehicle = tr.vehicle;
          this.rebuildCameraVehicleOccluders();
          this.showToast(`Driving ${tr.vehicle.rig.spec.name}`);
        } else {
          this.playerVelY = 0;
          this.playerGrounded = true;
          this.rebuildCameraVehicleOccluders();
        }
        this.vehicleTransition = null;
      }
    } else if (this.activeVehicle) {
      const v = this.activeVehicle;
      const spec = v.rig.spec;
      const isBike = spec.category === 'Bike';

      const throttle = this.input.moveY;
      const steerInput = -this.input.moveX;
      const boosting = this.input.boost && throttle > 0.1;
      const topSpeed = boosting ? spec.maxSpeed * 1.28 : spec.maxSpeed;
      const prevSpeed = v.speed;
      const isBraking =
        this.input.brake || (throttle < -0.1 && v.speed > 0.8);

      if (this.input.brake) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, isBike ? 7.5 : 6.2, dt);
      } else if (throttle < -0.1 && v.speed > 0.8) {
        // Active hydraulic braking before reverse engages
        v.speed = THREE.MathUtils.damp(v.speed, 0, 7.2, dt);
      } else if (Math.abs(throttle) > 0.05) {
        const speedNorm = THREE.MathUtils.clamp(Math.abs(v.speed) / topSpeed, 0, 1);
        const torqueCurve = 1.0 - speedNorm * 0.28;
        const accelRate =
          throttle > 0
            ? (boosting ? spec.accel * 1.45 : spec.accel) * torqueCurve
            : spec.accel * 0.65;
        v.speed += throttle * accelRate * dt;
        v.speed = THREE.MathUtils.clamp(v.speed, -spec.maxSpeed * 0.36, topSpeed);
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 2.35, dt);
      }

      const targetSteer = steerInput * (isBike ? 0.44 : 0.54);
      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, isBike ? 13 : 10, dt);

      const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / 5.5, 0, 1);
      const speedRatio = THREE.MathUtils.clamp(Math.abs(v.speed) / spec.maxSpeed, 0, 1.25);
      const stabilityScale = 1.0 - Math.min(1, speedRatio) * (isBike ? 0.26 : 0.34);
      const reverseSign = v.speed >= -0.2 ? 1 : -1;
      v.yaw += steerInput * spec.turnSpeed * stabilityScale * speedFactor * reverseSign * dt;

      const nextX = v.x + Math.sin(v.yaw) * v.speed * dt;
      const nextZ = v.z + Math.cos(v.yaw) * v.speed * dt;
      const colRes = this.resolveDrivingVehicleCollisions(v, nextX, nextZ);
      const ab = this.city.academy.bounds;
      const inAcademyShell =
        colRes.x >= ab.minX - 1.4 &&
        colRes.x <= ab.maxX + 1.4 &&
        colRes.z >= ab.minZ - 1.4 &&
        colRes.z <= ab.maxZ + 1.4;
      if (inAcademyShell) {
        v.speed = -Math.sign(v.speed || 1) * 2.5;
      } else {
        if (colRes.collided) {
          if (Math.abs(v.speed) > 8) {
            soundEngine.playImpact(colRes.impactStrength);
          }
          v.speed *= 0.35;
        }
        v.x = colRes.x;
        v.z = colRes.z;
      }

      const groundY = this.getGroundHeightAt(v.x, v.z);
      v.rig.root.position.set(
        v.x,
        THREE.MathUtils.damp(v.rig.root.position.y, groundY, 14, dt),
        v.z
      );
      v.rig.root.rotation.y = v.yaw;

      // Suspension corner roll / bike lean + acceleration squat / brake dive
      const rollTarget = isBike
        ? -steerInput * speedFactor * (0.32 + Math.min(1, speedRatio) * 0.14)
        : steerInput * speedFactor * 0.072;
      const accelDiff = (v.speed - prevSpeed) / Math.max(dt, 0.008);
      const pitchTarget = THREE.MathUtils.clamp(
        isBraking && Math.abs(v.speed) > 1.5
          ? (isBike ? 0.07 : 0.048)
          : -accelDiff * (isBike ? 0.0022 : 0.0014),
        isBike ? -0.08 : -0.05,
        isBike ? 0.08 : 0.055
      );
      v.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
        v.rig.chassisGroup.rotation.z,
        rollTarget,
        isBike ? 9 : 10,
        dt
      );
      v.rig.chassisGroup.rotation.x = THREE.MathUtils.damp(
        v.rig.chassisGroup.rotation.x,
        pitchTarget,
        9,
        dt
      );
      v.rig.chassisGroup.position.y = Math.sin(elapsed * 22) * speedFactor * 0.008;

      // Working brake lights & amber turn indicators
      const isNight = this.isNightNow();
      v.rig.taillightMat.emissiveIntensity =
        isBraking || v.speed < -0.25 ? 3.5 : isNight ? 1.65 : 1.15;
      const blinkOn = Math.sin(elapsed * 11.5) > 0;
      v.rig.leftIndicatorMat.emissiveIntensity =
        steerInput > 0.22 && blinkOn ? 2.8 : 0.14;
      v.rig.rightIndicatorMat.emissiveIntensity =
        steerInput < -0.22 && blinkOn ? 2.8 : 0.14;

      if (v.rig.headlightSpot) {
        const useSpot =
          !this.isSoftwareGl &&
          isNight &&
          (this.graphicsQuality === 'high' || this.graphicsQuality === 'ultra');
        v.rig.headlightSpot.intensity = useSpot ? 38 : 0;
      }

      const wheelSpin = (v.speed / 0.39) * dt;
      v.rig.wheels.forEach((w) => {
        w.rotation.x += wheelSpin;
      });
      v.rig.frontWheelPivots.forEach((p) => {
        p.rotation.y = v.steerAngle;
      });
      if (v.rig.steeringWheel) {
        v.rig.steeringWheel.rotation.z = v.steerAngle * 2.1;
      }

      this.playerPos.set(v.x, groundY, v.z);
      this.playerYaw = v.yaw;

      // Attach mascot visibly inside left-hand driver seat (or bike saddle)
      const seatWorld = this.getSeatWorldPosition(v);
      this.mascot.root.visible = true;
      this.mascot.root.position.copy(seatWorld);
      this.mascot.root.rotation.y = v.yaw;
      this.mascot.root.rotation.z = isBike ? v.rig.chassisGroup.rotation.z : 0;
      updateMascotAnimation(
        this.mascot,
        'drive',
        elapsed,
        dt,
        steerInput,
        isBike,
        throttle
      );

      // In Follow mode, only realign behind vehicle when moving and user hasn't rotated recently
      if (!this.camFreeLook && this.camManualCooldown <= 0 && Math.abs(v.speed) > 2.5) {
        const diffYaw = Math.atan2(
          Math.sin(v.yaw + Math.PI - this.camYaw),
          Math.cos(v.yaw + Math.PI - this.camYaw)
        );
        this.camYaw += diffYaw * (1 - Math.exp(-3.2 * dt));
      }

      const targetFov = 64 + Math.min(1.2, speedRatio) * 14;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      soundEngine.updateEngine(true, Math.min(1.2, speedRatio));
      soundEngine.updateAmbientCity(true, true, Math.min(1.2, speedRatio));
    } else if (this.seatedChair) {
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(true, false, 0);
      this.mascot.root.visible = true;
      this.mascot.root.rotation.z = 0;

      if (!this.academyLessonFocus?.active) {
        const moveMag = Math.hypot(this.input.moveX, this.input.moveY);
        if (jumpPressed || moveMag > 0.45) {
          this.standUpFromChair();
        }
      }
      if (this.seatedChair) {
        this.playerPos.set(
          this.seatedChair.seatX,
          this.seatedChair.seatY - 0.14,
          this.seatedChair.seatZ
        );
        this.playerYaw = this.seatedChair.yaw;
        this.mascot.root.position.copy(this.playerPos);
        this.mascot.root.rotation.y = this.playerYaw;
        updateMascotAnimation(this.mascot, 'sit', elapsed, dt);
      }
    } else if (this.academyLessonFocus?.active) {
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(true, false, 0);
      this.mascot.root.visible = true;
      this.mascot.root.position.copy(this.playerPos);
      this.mascot.root.rotation.y = this.playerYaw;
      updateMascotAnimation(this.mascot, 'idle', elapsed, dt);
    } else {
      // Ensure parked vehicles don't keep heavy SpotLights active
      for (const veh of this.vehicles) {
        if (veh.rig.headlightSpot) veh.rig.headlightSpot.intensity = 0;
      }
      soundEngine.updateEngine(false, 0);
      soundEngine.updateAmbientCity(true, false, 0);
      this.mascot.root.visible = true;
      this.mascot.root.rotation.z = 0;

      if (Math.abs(this.camera.fov - 62) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62, 6, dt);
        this.camera.updateProjectionMatrix();
      }

      const inputMag = Math.hypot(this.input.moveX, this.input.moveY);
      const isMoving = inputMag > 0.08;
      const isSprinting = isMoving && this.input.sprint;
      const moveSpeed = isSprinting ? 13.8 : 7.4;

      if (isMoving) {
        const camForwardX = -Math.sin(this.camYaw);
        const camForwardZ = -Math.cos(this.camYaw);
        const camRightX = Math.cos(this.camYaw);
        const camRightZ = -Math.sin(this.camYaw);

        const moveDirX = camForwardX * this.input.moveY + camRightX * this.input.moveX;
        const moveDirZ = camForwardZ * this.input.moveY + camRightZ * this.input.moveX;
        const norm = Math.hypot(moveDirX, moveDirZ) || 1;
        const dx = (moveDirX / norm) * Math.min(1, inputMag) * moveSpeed * dt;
        const dz = (moveDirZ / norm) * Math.min(1, inputMag) * moveSpeed * dt;

        const colRes = this.resolveOnFootCollisions(
          this.playerPos.x + dx,
          this.playerPos.z + dz,
          0.56
        );
        this.playerPos.x = colRes.x;
        this.playerPos.z = colRes.z;

        const targetYaw = Math.atan2(moveDirX, moveDirZ);
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - this.playerYaw),
          Math.cos(targetYaw - this.playerYaw)
        );
        this.playerYaw += yawDiff * (1 - Math.exp(-14 * dt));

        if (this.playerGrounded) {
          this.footstepTimer -= dt;
          if (this.footstepTimer <= 0) {
            soundEngine.playFootstep(isSprinting);
            this.footstepTimer = isSprinting ? 0.25 : 0.39;
          }
        }
      } else {
        // Still resolve collisions even when standing so moving traffic cars push player away
        const colRes = this.resolveOnFootCollisions(this.playerPos.x, this.playerPos.z, 0.56);
        this.playerPos.x = colRes.x;
        this.playerPos.z = colRes.z;
        this.footstepTimer = 0.08;
      }

      const groundY = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
      if (jumpPressed && this.playerGrounded) {
        soundEngine.unlock();
        this.playerVelY = 9.2;
        this.playerGrounded = false;
        soundEngine.playJump();
      }
      this.playerVelY -= 24 * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVelY = 0;
        this.playerGrounded = true;
      }

      this.mascot.root.position.copy(this.playerPos);
      this.mascot.root.rotation.y = this.playerYaw;

      const animMode = !this.playerGrounded
        ? 'jump'
        : isSprinting
        ? 'run'
        : isMoving
        ? 'walk'
        : 'idle';
      updateMascotAnimation(this.mascot, animMode, elapsed, dt);

      if (this.health < this.maxHealth && this.damageCooldown <= 0) {
        this.health = Math.min(this.maxHealth, this.health + dt * 4);
      }
    }

    // Full 360° Spherical Damped Camera (with Rotatable & Zoomable Over-the-Shoulder Classroom Framing)
    if (!this.cinematicMode) {
      if (this.academyLessonFocus?.active) {
        const seatX = this.seatedChair?.seatX ?? this.playerPos.x;
        const seatY = this.seatedChair ? this.seatedChair.seatY - 0.14 : this.playerPos.y;
        const seatZ = this.seatedChair?.seatZ ?? this.playerPos.z;

        // Subtle focus drift toward Prof. Muriel Médard, Smart Board, or 3D Demo Stage while framing player
        const focusX =
          this.academyLessonFocus.focusMode === 'lab' || this.academyTeacherFocus === 'demo'
            ? 27.2
            : this.academyTeacherFocus === 'smartboard'
            ? 31.6
            : 29.4;
        const focusY =
          this.academyLessonFocus.focusMode === 'lab' || this.academyTeacherFocus === 'demo'
            ? 1.35
            : this.academyTeacherFocus === 'smartboard'
            ? 2.05
            : 1.62;
        const focusZ = 143.2;

        // Rotate view offset smoothly around the seated player's classroom perspective
        const sinO = Math.sin(this.classroomCamYawOffset);
        const cosO = Math.cos(this.classroomCamYawOffset);
        const relLookX = focusX - seatX;
        const relLookZ = focusZ - seatZ;
        _v2.set(
          seatX + (relLookX * cosO - relLookZ * sinO),
          focusY + this.classroomCamPitchOffset * 2.2,
          seatZ + (relLookX * sinO + relLookZ * cosO)
        );

        // Over-the-right-shoulder offset behind seated player, scalable by classroomCamZoom
        const shoulderX = 1.08;
        const shoulderZ = -this.classroomCamZoom;
        const rotCamX = shoulderX * cosO - shoulderZ * sinO;
        const rotCamZ = shoulderX * sinO + shoulderZ * cosO;
        const camY = seatY + 1.56 + this.classroomCamPitchOffset * 1.45;

        const cb = this.city.academy.classroomBounds;
        _safeCam.set(
          THREE.MathUtils.clamp(seatX + rotCamX, cb.minX + 0.65, cb.maxX - 0.65),
          THREE.MathUtils.clamp(camY, 0.9, 5.55),
          THREE.MathUtils.clamp(seatZ + rotCamZ, cb.minZ + 0.65, cb.maxZ - 0.8)
        );

        this.camCurrentLook.lerp(_v2, 1 - Math.exp(-8 * dt));
        this.camCurrentPos.lerp(_safeCam, 1 - Math.exp(-8 * dt));
        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camCurrentLook);
      } else {
        const insideAcademy = this.isInsideAcademyBuilding();
        const targetZoom = this.activeVehicle
          ? this.camZoomDriving
          : insideAcademy
          ? Math.min(this.camZoomOnFoot, 4.5)
          : this.camZoomOnFoot;
        this.camCurrentDist = THREE.MathUtils.damp(this.camCurrentDist, targetZoom, 10, dt);

        const activePitch = insideAcademy
          ? THREE.MathUtils.clamp(this.camPitch, -0.25, 0.72)
          : this.camPitch;
        const cosPitch = Math.cos(activePitch);
        const sinPitch = Math.sin(activePitch);

        // When looking upward (negative pitch), lift lookTarget slightly so rooftops & sky frame clearly
        const upwardLift = activePitch < 0 ? Math.abs(activePitch) * 4.2 : 0;
        const baseTargetY = this.playerPos.y + (this.activeVehicle ? 1.45 : 1.72) + upwardLift;
        const lookTarget = _v2.set(this.playerPos.x, baseTargetY, this.playerPos.z);
        this.camCurrentLook.lerp(lookTarget, 1 - Math.exp(-15 * dt));

        const rawCamX = this.camCurrentLook.x + Math.sin(this.camYaw) * cosPitch * this.camCurrentDist;
        const rawCamZ = this.camCurrentLook.z + Math.cos(this.camYaw) * cosPitch * this.camCurrentDist;
        const rawCamY = this.camCurrentLook.y + sinPitch * this.camCurrentDist;
        const floorY = this.getGroundHeightAt(rawCamX, rawCamZ) + 0.45;
        const maxCamY = insideAcademy && this.playerPos.y < 4.5 ? 5.65 : 999;
        _desiredCam.set(rawCamX, Math.min(maxCamY, Math.max(floorY, rawCamY)), rawCamZ);

        this.resolveCameraOcclusion(this.camCurrentLook, _desiredCam, _safeCam);
        _safeCam.y = Math.min(
          maxCamY,
          Math.max(this.getGroundHeightAt(_safeCam.x, _safeCam.z) + 0.4, _safeCam.y)
        );

        this.camCurrentPos.lerp(_safeCam, 1 - Math.exp(-16 * dt));
        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camCurrentLook);
      }
    }

    // Smart AI Traffic (brakes for red traffic signals, player & vehicles)
    this.traffic.forEach((t) => {
      if (t.stopTimer > 0) {
        t.stopTimer -= dt;
      }
      const tx = t.axis === 'x' ? t.pos : t.laneCoord;
      const tz = t.axis === 'x' ? t.laneCoord : t.pos;

      // Check red traffic signal ahead
      let blockedAhead = t.stopTimer > 0;
      if (!blockedAhead) {
        for (let s = 0; s < this.city.trafficSignals.length; s++) {
          const sig = this.city.trafficSignals[s];
          const isRed =
            t.axis === 'z'
              ? !nsGreen && !nsAmber
              : !ewGreen && !ewAmber;
          if (!isRed) continue;
          const crossAxisDist =
            t.axis === 'x' ? Math.abs(t.laneCoord - sig.z) : Math.abs(t.laneCoord - sig.x);
          if (crossAxisDist > 9) continue;
          const sigCoord = t.axis === 'x' ? sig.x : sig.z;
          const distToStopLine = (sigCoord - t.dir * 13.5 - t.pos) * t.dir;
          if (distToStopLine > 0 && distToStopLine < 8.5) {
            blockedAhead = true;
            break;
          }
        }
      }

      // Check lane ahead for player or parked vehicles
      if (!blockedAhead) {
        const fwdX = t.axis === 'x' ? t.dir : 0;
        const fwdZ = t.axis === 'z' ? t.dir : 0;
        const dxP = this.playerPos.x - tx;
        const dzP = this.playerPos.z - tz;
        const alongP = dxP * fwdX + dzP * fwdZ;
        const latP = Math.abs(dxP * -fwdZ + dzP * fwdX);
        if (alongP > 1.2 && alongP < 9.5 && latP < 2.2) {
          blockedAhead = true;
        }
        if (!blockedAhead) {
          for (const v of this.vehicles) {
            const dxV = v.x - tx;
            const dzV = v.z - tz;
            const alongV = dxV * fwdX + dzV * fwdZ;
            const latV = Math.abs(dxV * -fwdZ + dzV * fwdX);
            if (alongV > 1.5 && alongV < 9.5 && latV < 2.4) {
              blockedAhead = true;
              break;
            }
          }
        }
      }

      const targetSpd = blockedAhead ? 0 : t.speed;
      t.currentSpeed = THREE.MathUtils.damp(t.currentSpeed, targetSpd, 7.5, dt);
      t.pos += t.dir * t.currentSpeed * dt;
      if (t.pos > 195) t.pos = -195;
      if (t.pos < -195) t.pos = 195;

      const nextTx = t.axis === 'x' ? t.pos : t.laneCoord;
      const nextTz = t.axis === 'x' ? t.laneCoord : t.pos;
      if (t.axis === 'x') {
        t.mesh.position.set(nextTx, 0, nextTz);
        t.mesh.rotation.y = t.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        t.mesh.position.set(nextTx, 0, nextTz);
        t.mesh.rotation.y = t.dir === 1 ? 0 : Math.PI;
      }
      const distSqP =
        (nextTx - this.playerPos.x) * (nextTx - this.playerPos.x) +
        (nextTz - this.playerPos.z) * (nextTz - this.playerPos.z);
      if (distSqP < 165 * 165) {
        t.wheels.forEach((w) => {
          w.rotation.x += (t.currentSpeed / 0.36) * dt;
        });
      }

      // Physical collision response if traffic car hits on-foot player
      if (!this.activeVehicle && !this.vehicleTransition && distSqP < 25) {
        const hitRes = this.resolveVehicleObb(
          this.playerPos.x,
          this.playerPos.z,
          0.56,
          nextTx,
          nextTz,
          t.mesh.rotation.y,
          1.05,
          2.16
        );
        if (hitRes.hit) {
          this.playerPos.x = hitRes.x;
          this.playerPos.z = hitRes.z;
          if (t.currentSpeed > 3.5 && this.damageCooldown <= 0) {
            t.stopTimer = 1.8;
            t.currentSpeed = 0;
            this.damageCooldown = 1.0;
            this.health = Math.max(10, this.health - 10);
            soundEngine.playImpact(0.8);
            this.showToast('Watch out for oncoming traffic!');
          }
        }
      }
    });

    this.pedestrians.forEach((p) => {
      if (p.axis === 'x') {
        p.x += p.dir * p.speed * dt;
        if (p.x > p.maxBound) p.dir = -1;
        if (p.x < p.minBound) p.dir = 1;
        p.group.rotation.y = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        p.z += p.dir * p.speed * dt;
        if (p.z > p.maxBound) p.dir = -1;
        if (p.z < p.minBound) p.dir = 1;
        p.group.rotation.y = p.dir === 1 ? 0 : Math.PI;
      }
      const dx = p.x - this.playerPos.x;
      const dz = p.z - this.playerPos.z;
      const near = dx * dx + dz * dz < 145 * 145;
      p.group.visible = near;
      if (!near) return;

      const py = this.getGroundHeightAt(p.x, p.z);
      p.group.position.set(p.x, py, p.z);
      const swing = Math.sin(elapsed * 6.5 + p.phase) * 0.45;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.8;
      p.rightArm.rotation.x = swing * 0.8;
    });

    // Collectibles
    this.collectibles.forEach((c) => {
      if (c.collected) return;
      c.mesh.rotation.y += dt * 2.4;
      c.mesh.position.y = 1.15 + Math.sin(elapsed * 3 + c.x) * 0.22;
      const dist = Math.hypot(c.x - this.playerPos.x, c.z - this.playerPos.z);
      if (dist < (this.activeVehicle ? 3.2 : 2.1)) {
        c.collected = true;
        c.mesh.visible = false;
        soundEngine.playPickup(c.kind === 'key');
        this.callbacks.onCollectiblePicked(c.id, c.kind, c.value);
        this.showToast(
          c.kind === 'key'
            ? '+1 Memory Key & +100 XP!'
            : `+${c.value} Data Coins & +50 XP!`
        );
      }
    });

    // Mission Start Beacons & Active Step Check
    this.startBeacons.forEach((b) => {
      if (!b.group.visible) return;
      b.ring.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);
      b.group.children[2].rotation.y += dt * 1.8;
    });

    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIndex];
      if (step?.isChaseIntercept && this.rivalActive) {
        this.checkpointGroup.position.set(this.rivalPos.x, 0, this.rivalPos.z);
      }
      this.checkpointCore.rotation.y += dt * 2.2;
      this.checkpointCore.position.y = 2.0 + Math.sin(elapsed * 3.5) * 0.35;
      this.checkpointRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.09);

      if (this.missionTimerSec !== null) {
        this.missionTimerSec -= dt;
        if (this.missionTimerSec <= 0) {
          this.failMission('Countdown timer expired before completing the objective!');
          return;
        }
      }

      if (this.activeMission && step && !step.requiresInteract) {
        const targetX = step.isChaseIntercept && this.rivalActive ? this.rivalPos.x : step.x;
        const targetZ = step.isChaseIntercept && this.rivalActive ? this.rivalPos.z : step.z;
        const d = Math.hypot(targetX - this.playerPos.x, targetZ - this.playerPos.z);
        if (step.id === 'mp_car') {
          if (this.activeVehicle) {
            this.advanceMissionStepImmediate();
          }
        } else if (d <= step.radius) {
          if (step.requiresVehicle && !this.activeVehicle) {
            this.showToast('You need a sports car or Aero-Bike for this chase!');
          } else {
            this.triggerCurrentStepAction();
          }
        }
      }
    }

    // Floating 3D GPS Directional Chevron
    const gpsTarget = this.getActiveWaypoint();
    if (gpsTarget && !this.cinematicMode) {
      this.gpsArrowGroup.visible = true;
      this.gpsArrowGroup.position.set(
        this.playerPos.x,
        this.playerPos.y + (this.activeVehicle ? 2.65 : 2.95) + Math.sin(elapsed * 4) * 0.1,
        this.playerPos.z
      );
      const ang = Math.atan2(
        gpsTarget.x - this.playerPos.x,
        gpsTarget.z - this.playerPos.z
      );
      this.gpsArrowGroup.rotation.y = ang;
      this.gpsArrowMat.color.set(gpsTarget.color);
      this.gpsArrowMat.emissive.set(gpsTarget.color);
    } else {
      this.gpsArrowGroup.visible = false;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.055) {
      this.hudAccumulator = 0;
      this.emitHudState(nearestVeh, Boolean(doorReadyVeh), nearInteractLabel);
    }
  }

  private triggerCurrentStepAction() {
    if (!this.activeMission) return;
    const step = this.activeMission.steps[this.missionStepIndex];
    if (!step) return;

    if (step.isChaseIntercept && this.rivalActive) {
      this.rivalActive = false;
      this.rivalRig.root.visible = false;
      this.showToast('Rival Car Intercepted! Consensus block recovered!');
    }

    if (step.triggersPuzzle) {
      this.modalPaused = true;
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.callbacks.onOpenPuzzle(step.triggersPuzzle);
      return;
    }

    if (step.triggersCutscene) {
      this.beginCutscene({
        ...step.triggersCutscene,
        onFinishAction: 'advance_step',
      });
      return;
    }

    this.advanceMissionStepImmediate();
  }

  private advanceMissionStepImmediate() {
    if (!this.activeMission) return;
    this.missionStepIndex += 1;

    if (this.missionStepIndex >= this.activeMission.steps.length) {
      const done = this.activeMission;
      this.activeMission = null;
      this.missionStepIndex = 0;
      this.missionTimerSec = null;
      this.rivalActive = false;
      this.rivalRig.root.visible = false;
      this.beaconCooldown = 2.5;
      this.checkpointGroup.visible = false;
      soundEngine.playMissionComplete();

      this.pendingMission = done;
      this.beginCutscene({
        ...done.outroCutscene,
        onFinishAction: 'complete_mission',
      });
    } else {
      const nextStep = this.activeMission.steps[this.missionStepIndex];
      if (nextStep.timerResetSec) {
        this.missionTimerSec = nextStep.timerResetSec;
      }
      soundEngine.playCheckpoint();
      this.updateCheckpointVisual();
      voiceEngine.announceObjective(nextStep.label);
      this.showToast(`Objective Updated: ${nextStep.label}`);
    }
  }

  private getActiveWaypoint(): HudState['waypoint'] {
    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIndex];
      if (step) {
        const tx = step.isChaseIntercept && this.rivalActive ? this.rivalPos.x : step.x;
        const tz = step.isChaseIntercept && this.rivalActive ? this.rivalPos.z : step.z;
        return {
          x: tx,
          z: tz,
          label: step.label,
          color: this.activeMission.accentColor,
        };
      }
    }
    if (this.customDestination) {
      return {
        x: this.customDestination.x,
        z: this.customDestination.z,
        label: this.customDestination.label,
        color: this.customDestination.color,
      };
    }
    const nextUnfinished = MISSIONS.find(
      (m) => !this.progress.completedMissions.includes(m.id)
    );
    if (nextUnfinished) {
      return {
        x: nextUnfinished.startPos.x,
        z: nextUnfinished.startPos.z,
        label: nextUnfinished.title,
        color: nextUnfinished.accentColor,
      };
    }
    return null;
  }

  private emitHudState(
    nearestVeh: ParkedVehicle | null,
    nearVehicleDoorReady: boolean,
    nearInteractLabel: string | null
  ) {
    let currentDistrict = DISTRICTS[0];
    let bestDist = Infinity;
    for (const d of DISTRICTS) {
      const dist = Math.hypot(this.playerPos.x - d.centerX, this.playerPos.z - d.centerZ);
      if (dist < d.radius && dist < bestDist) {
        bestDist = dist;
        currentDistrict = d;
      }
    }
    if (bestDist === Infinity) {
      currentDistrict = {
        id: 'optimum_hq',
        name: 'Metropolis Avenues',
        shortName: 'City Streets',
        centerX: 0,
        centerZ: 0,
        radius: 999,
        color: '#94a3b8',
        hex: 0x94a3b8,
        description: '',
      };
    }

    const waypoint = this.getActiveWaypoint();
    let activeObjectiveText = 'Explore the city or visit an NPC Mission Beacon';
    let activeObjectiveHint = 'Tap the Minimap to open the Full City Map or Missions menu';
    let activeMissionTitle = 'Free Roam Exploration';
    let activeRewardText = 'Collect Data Coins & Memory Keys';
    let activeMissionStep = 0;
    let activeMissionTotalSteps = 0;

    if (this.activeMission) {
      const step = this.activeMission.steps[this.missionStepIndex];
      activeMissionTitle = `M${this.activeMission.number}: ${this.activeMission.title}`;
      activeObjectiveText = step ? step.label : 'Complete Mission';
      activeObjectiveHint = step ? step.hint : '';
      activeMissionStep = this.missionStepIndex + 1;
      activeMissionTotalSteps = this.activeMission.steps.length;
      activeRewardText = `+${this.activeMission.rewards.xp} XP · +${this.activeMission.rewards.coins} Coins · ${this.activeMission.rewards.badgeName}`;
    } else if (this.customDestination) {
      activeMissionTitle = 'GPS Navigation Active';
      activeObjectiveText = `Head to ${this.customDestination.label}`;
      activeObjectiveHint = 'Follow the floating 3D GPS arrow above your mascot';
      activeRewardText = 'Custom Destination Marker';
    } else if (waypoint) {
      const nextUnfinished = MISSIONS.find((m) => m.title === waypoint.label);
      if (nextUnfinished) {
        activeObjectiveText = `Meet ${nextUnfinished.npcName} in ${nextUnfinished.districtName}`;
        activeObjectiveHint = `Story Mission 0${nextUnfinished.number}: ${nextUnfinished.title}`;
        activeRewardText = `Reward: +${nextUnfinished.rewards.xp} XP · ${nextUnfinished.rewards.badgeName}`;
      }
    }

    const minimapEntities: MinimapEntity[] = [];
    this.vehicles.forEach((v) => {
      if (v !== this.activeVehicle) {
        minimapEntities.push({ x: v.x, z: v.z, type: 'vehicle' });
      }
    });
    if (this.rivalActive) {
      minimapEntities.push({
        x: this.rivalPos.x,
        z: this.rivalPos.z,
        type: 'rival',
        color: '#ff2d55',
      });
    }
    this.collectibles.forEach((c) => {
      if (!c.collected) {
        minimapEntities.push({
          x: c.x,
          z: c.z,
          type: 'collectible',
          color: c.kind === 'key' ? '#38bdf8' : '#facc15',
        });
      }
    });
    this.startBeacons.forEach((b) => {
      if (b.group.visible) {
        const m = MISSIONS.find((x) => x.id === b.missionId);
        minimapEntities.push({
          x: b.x,
          z: b.z,
          type: 'mission',
          color: m?.accentColor ?? '#38bdf8',
        });
      }
    });

    const isNight = this.isNightNow();
    const hourFloat = ((this.dayTime + 0.25) % 1) * 24;
    const hr = Math.floor(hourFloat);
    const min = Math.floor((hourFloat - hr) * 60);
    const timeOfDayLabel = `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

    const chaseDistanceM = this.rivalActive
      ? Math.round(
          Math.hypot(
            this.rivalPos.x - this.playerPos.x,
            this.rivalPos.z - this.playerPos.z
          )
        )
      : null;

    const minZoom = this.activeVehicle ? 5.2 : 2.8;
    const maxZoom = this.activeVehicle ? 18.5 : 13.5;
    const curZoom = this.activeVehicle ? this.camZoomDriving : this.camZoomOnFoot;
    const camZoomPct = Math.round(((curZoom - minZoom) / (maxZoom - minZoom)) * 100);
    const weatherLabel =
      this.weatherSnowLevel > 0.45
        ? 'Snow'
        : this.weatherRainLevel > 0.5
        ? 'Rain'
        : this.weatherRainLevel > 0.12 || this.weatherSnowLevel > 0.12
        ? 'Overcast'
        : 'Clear';

    const inAcademy = this.isInsideAcademyBuilding();
    const onAcademyCampus =
      Math.abs(this.playerPos.x - ACADEMY_LOCATION.centerX) <= 28 &&
      Math.abs(this.playerPos.z - ACADEMY_LOCATION.centerZ) <= 28;

    this.callbacks.onHudUpdate({
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      isDriving: Boolean(this.activeVehicle),
      isTransitioningVehicle: Boolean(this.vehicleTransition),
      vehicleName: this.activeVehicle?.rig.spec.name ?? '',
      vehicleKind: this.activeVehicle?.rig.kind ?? null,
      speedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 4.2) : 0,
      nearVehicleName: nearestVeh ? nearestVeh.rig.spec.name : null,
      nearVehicleDoorReady,
      nearInteractLabel,
      inAcademyBuilding: inAcademy,
      isSeatedInAcademy: Boolean(this.seatedChair),
      currentDistrict: onAcademyCampus ? 'Optimum Academy' : currentDistrict.name,
      currentDistrictColor: onAcademyCampus ? ACADEMY_LOCATION.color : currentDistrict.color,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      activeMissionId: this.activeMission?.id ?? null,
      activeMissionTitle,
      activeObjectiveText,
      activeObjectiveHint,
      activeMissionStep,
      activeMissionTotalSteps,
      activeRewardText,
      missionTimerSec: this.missionTimerSec,
      chaseDistanceM,
      rivalActive: this.rivalActive,
      waypoint,
      minimapEntities,
      timeOfDayLabel,
      isNight,
      toastMessage: this.toastMessage,
      freeLook: this.camFreeLook,
      camPitchDeg: Math.round(THREE.MathUtils.radToDeg(this.camPitch)),
      camZoomPct,
      weatherLabel,
      weatherMode: this.weatherMode,
      graphicsQuality: this.graphicsQuality,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheelZoom);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    soundEngine.updateEngine(false, 0);
    this.disposeObjectTree(this.scene, false);
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
