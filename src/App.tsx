import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { voiceEngine } from './audio/voiceEngine';
import { AcademyModal } from './components/AcademyModal';
import { CutsceneDialogueOverlay } from './components/CutsceneDialogueOverlay';
import { EndingCinematic } from './components/EndingCinematic';
import { GameHUD } from './components/GameHUD';
import { GarageModal, MissionModal, SettingsModal } from './components/GameModals';
import { LoadingScreen } from './components/LoadingScreen';
import { MissionCompleteModal } from './components/MissionCompleteModal';
import { MissionFailModal } from './components/MissionFailModal';
import { MissionPuzzlesModal } from './components/MissionPuzzlesModal';
import { OptimumGuidePanel } from './components/OptimumGuidePanel';
import { SubtitleBanner } from './components/SubtitleBanner';
import { WorldMapModal } from './components/WorldMapModal';
import { ACADEMY_CHAPTERS } from './data/academyData';
import {
  ACADEMY_LOCATION,
  computeLevelFromXp,
  DEFAULT_PROGRESS,
  MISSIONS,
  OUTFITS,
  VEHICLES,
} from './data/gameData';
import { GameEngine } from './three/GameEngine';
import {
  AcademyChapterId,
  CutscenePayload,
  GraphicsQuality,
  HudState,
  InputState,
  MissionDefinition,
  MissionId,
  OutfitId,
  PlayerProgress,
  PuzzleKind,
  VehicleKind,
  VoiceLanguage,
  WeatherMode,
} from './types/game';
import { detectRecommendedGraphics } from './utils/deviceBenchmark';

const STORAGE_KEY = 'optimum_gta_world_progress_v1';
const SETTINGS_STORAGE_KEY = 'optimum_gta_world_settings_v1';

interface SavedSettings {
  graphicsQuality: GraphicsQuality;
  weatherMode: WeatherMode;
  freeLook: boolean;
  sensitivity: number;
}

function getDefaultSettings(): SavedSettings {
  return {
    graphicsQuality: detectRecommendedGraphics().recommended,
    weatherMode: 'auto',
    freeLook: false,
    sensitivity: 1.0,
  };
}

function loadSavedSettings(): SavedSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedSettings>;
    return {
      graphicsQuality: parsed.graphicsQuality ?? defaults.graphicsQuality,
      weatherMode: parsed.weatherMode ?? defaults.weatherMode,
      freeLook: Boolean(parsed.freeLook),
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? Math.max(0.5, Math.min(2.0, parsed.sensitivity))
          : 1.0,
    };
  } catch {
    return defaults;
  }
}

function loadSavedProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      completedMissions: parsed.completedMissions ?? [],
      badges: parsed.badges ?? [],
      unlockedVehicles: parsed.unlockedVehicles ?? ['coupe', 'bike'],
      unlockedOutfits: parsed.unlockedOutfits ?? ['classic'],
      collectedItemIds: parsed.collectedItemIds ?? [],
      academyProgress: {
        ...DEFAULT_PROGRESS.academyProgress!,
        ...(parsed.academyProgress ?? {}),
        completedChapters: parsed.academyProgress?.completedChapters ?? [],
        practicalCompleted: parsed.academyProgress?.practicalCompleted ?? [],
        quizScores: parsed.academyProgress?.quizScores ?? {},
        academyBadges: parsed.academyProgress?.academyBadges ?? [],
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

const INITIAL_HUD: HudState = {
  health: 100,
  maxHealth: 100,
  isDriving: false,
  isTransitioningVehicle: false,
  vehicleName: '',
  vehicleKind: null,
  speedKmh: 0,
  nearVehicleName: null,
  nearVehicleDoorReady: false,
  nearInteractLabel: null,
  inAcademyBuilding: false,
  isSeatedInAcademy: false,
  currentDistrict: 'Optimum Headquarters Plaza',
  currentDistrictColor: '#38bdf8',
  playerX: 0,
  playerZ: 26,
  playerYaw: Math.PI,
  activeMissionId: null,
  activeMissionTitle: 'Free Roam Exploration',
  activeObjectiveText: 'Explore the city or tap Missions / Map to start a Story Operation',
  activeObjectiveHint: '',
  activeMissionStep: 0,
  activeMissionTotalSteps: 0,
  activeRewardText: 'Collect Data Coins & Memory Keys',
  missionTimerSec: null,
  chaseDistanceM: null,
  rivalActive: false,
  waypoint: null,
  minimapEntities: [],
  timeOfDayLabel: '12:40',
  isNight: false,
  toastMessage: null,
  freeLook: false,
  camPitchDeg: 19,
  camZoomPct: 37,
  weatherLabel: 'Clear',
  weatherMode: 'auto',
  graphicsQuality: 'high',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const inputRef = useRef<InputState>({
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
  });

  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState<PlayerProgress>(loadSavedProgress);
  const progressRef = useRef<PlayerProgress>(progress);
  const [settings, setSettings] = useState<SavedSettings>(loadSavedSettings);
  const settingsRef = useRef<SavedSettings>(settings);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [isMuted, setIsMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLanguage>('en');
  const [showWorldMap, setShowWorldMap] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  const [showGarage, setShowGarage] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAcademy, setShowAcademy] = useState(false);
  const [guideTranscript, setGuideTranscript] = useState('');
  const [guideReply, setGuideReply] = useState('');
  const [activeCutscene, setActiveCutscene] = useState<CutscenePayload | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleKind | null>(null);
  const [failedMission, setFailedMission] = useState<{
    missionId: MissionId;
    reason: string;
  } | null>(null);
  const [completedMissionModal, setCompletedMissionModal] =
    useState<MissionDefinition | null>(null);
  const [showEnding, setShowEnding] = useState(false);

  useEffect(() => {
    progressRef.current = progress;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota issues
    }
    engineRef.current?.updateProgress(progress);
  }, [progress]);

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setModalPaused(
      Boolean(
        showWorldMap ||
          showMissions ||
          showGarage ||
          showGuide ||
          showSettings ||
          activePuzzle ||
          failedMission ||
          completedMissionModal
      )
    );
  }, [
    showWorldMap,
    showMissions,
    showGarage,
    showGuide,
    showSettings,
    activePuzzle,
    failedMission,
    completedMissionModal,
  ]);

  const isGameplayFocused =
    started &&
    !showEnding &&
    !showWorldMap &&
    !showMissions &&
    !showGarage &&
    !showGuide &&
    !showSettings &&
    !showAcademy &&
    !activePuzzle &&
    !failedMission &&
    !completedMissionModal &&
    !activeCutscene;

  useEffect(() => {
    if (!isGameplayFocused) return;

    const handleEdgeTouchStart = (e: TouchEvent) => {
      for (let i = 0; i < e.touches.length; i++) {
        const x = e.touches[i].clientX;
        if (x < 24 || x > window.innerWidth - 24) {
          e.preventDefault();
          break;
        }
      }
    };

    const handleGameplayContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('touchstart', handleEdgeTouchStart, { passive: false });
    window.addEventListener('contextmenu', handleGameplayContextMenu);
    return () => {
      window.removeEventListener('touchstart', handleEdgeTouchStart);
      window.removeEventListener('contextmenu', handleGameplayContextMenu);
    };
  }, [isGameplayFocused]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, progressRef.current, {
      onHudUpdate: (nextHud) => {
        setHud(nextHud);
      },
      onCollectiblePicked: (id, kind, value) => {
        setProgress((prev) => {
          if (prev.collectedItemIds.includes(id)) return prev;
          const addedXp = kind === 'key' ? 100 : 50;
          const nextXp = prev.xp + addedXp;
          const { level } = computeLevelFromXp(nextXp);
          return {
            ...prev,
            xp: nextXp,
            level,
            coins: kind === 'coin' ? prev.coins + value : prev.coins,
            memoryKeys: kind === 'key' ? prev.memoryKeys + value : prev.memoryKeys,
            collectedItemIds: [...prev.collectedItemIds, id],
          };
        });
      },
      onPlayCutscene: (cutscene: CutscenePayload) => {
        setActivePuzzle(null);
        setFailedMission(null);
        setActiveCutscene(cutscene);
      },
      onOpenPuzzle: (puzzle: PuzzleKind) => {
        setActivePuzzle(puzzle);
      },
      onOpenAcademy: () => {
        setShowAcademy(true);
      },
      onMissionFailed: (missionId: MissionId, reason: string) => {
        setActivePuzzle(null);
        setActiveCutscene(null);
        setFailedMission({ missionId, reason });
      },
      onMissionCompleted: (mission: MissionDefinition) => {
        setActivePuzzle(null);
        setActiveCutscene(null);
        setFailedMission(null);

        setProgress((prev) => {
          const already = prev.completedMissions.includes(mission.id);
          const nextXp =
            prev.xp +
            (already ? Math.round(mission.rewards.xp * 0.4) : mission.rewards.xp);
          const nextCoins =
            prev.coins +
            (already ? Math.round(mission.rewards.coins * 0.4) : mission.rewards.coins);
          const { level } = computeLevelFromXp(nextXp);

          const badges = prev.badges.includes(mission.rewards.badgeName)
            ? prev.badges
            : [...prev.badges, mission.rewards.badgeName];

          const unlockedVehicles =
            mission.rewards.unlockVehicle &&
            !prev.unlockedVehicles.includes(mission.rewards.unlockVehicle)
              ? [...prev.unlockedVehicles, mission.rewards.unlockVehicle]
              : prev.unlockedVehicles;

          const unlockedOutfits =
            mission.rewards.unlockOutfit &&
            !prev.unlockedOutfits.includes(mission.rewards.unlockOutfit)
              ? [...prev.unlockedOutfits, mission.rewards.unlockOutfit]
              : prev.unlockedOutfits;

          return {
            ...prev,
            xp: nextXp,
            level,
            coins: nextCoins,
            memoryKeys: prev.memoryKeys + (already ? 0 : mission.rewards.memoryKeys),
            completedMissions: already
              ? prev.completedMissions
              : [...prev.completedMissions, mission.id],
            badges,
            unlockedVehicles,
            unlockedOutfits,
            finalCinematicSeen:
              mission.id === 'm5_memory_layer' ? true : prev.finalCinematicSeen,
          };
        });

        if (mission.id === 'm5_memory_layer') {
          engineRef.current?.setFinalCinematic(true);
          setShowEnding(true);
        } else {
          setCompletedMissionModal(mission);
        }
      },
    });

    engineRef.current = engine;
    engine.setGraphicsQuality(settingsRef.current.graphicsQuality, false);
    engine.setWeatherMode(settingsRef.current.weatherMode);
    engine.setFreeLook(settingsRef.current.freeLook);
    engine.setCameraSensitivity(settingsRef.current.sensitivity);

    const keysDown = new Set<string>();
    const syncKeyboardToInput = () => {
      const forward = keysDown.has('KeyW') || keysDown.has('ArrowUp') ? 1 : 0;
      const back = keysDown.has('KeyS') || keysDown.has('ArrowDown') ? 1 : 0;
      const right = keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0;
      const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0;

      if (forward || back || left || right) {
        inputRef.current.moveY = forward - back;
        inputRef.current.moveX = right - left;
      }

      inputRef.current.sprint = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
      inputRef.current.boost = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
      inputRef.current.jump = keysDown.has('Space');
      inputRef.current.brake = keysDown.has('Space');
      inputRef.current.interact = keysDown.has('KeyF') || keysDown.has('KeyE');
      inputRef.current.cameraRotateDir =
        (keysDown.has('KeyQ') ? -1 : 0) + (keysDown.has('KeyR') ? 1 : 0);
      inputRef.current.cameraPitchDir =
        (keysDown.has('KeyI') ? -1 : 0) + (keysDown.has('KeyK') ? 1 : 0);

      engine.input = inputRef.current;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape') {
        setShowWorldMap(false);
        setShowMissions(false);
        setShowGarage(false);
        setShowGuide(false);
        setShowSettings(false);
        setShowAcademy(false);
        engine.setAcademyLessonFocus(false);
        setActivePuzzle((curr) => {
          if (curr) engine.setModalPaused(false);
          return null;
        });
        return;
      }
      if (e.code === 'Tab' || e.code === 'KeyP') {
        setShowWorldMap((s) => !s);
        return;
      }
      if (e.code === 'KeyM') {
        setShowMissions((s) => !s);
        return;
      }
      if (e.code === 'KeyG') {
        setShowGarage((s) => !s);
        return;
      }
      if (e.code === 'KeyN') {
        engine.toggleDayNight();
        return;
      }
      if (e.code === 'KeyV') {
        const next = engine.toggleFreeLook();
        setSettings((prev) => ({ ...prev, freeLook: next }));
        return;
      }
      if (e.code === 'KeyC') {
        engine.resetCameraBehindPlayer();
        return;
      }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        inputRef.current.cameraZoomDelta -= 1.0;
        return;
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        inputRef.current.cameraZoomDelta += 1.0;
        return;
      }
      keysDown.add(e.code);
      syncKeyboardToInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
      if (
        ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code
        )
      ) {
        const f = keysDown.has('KeyW') || keysDown.has('ArrowUp') ? 1 : 0;
        const b = keysDown.has('KeyS') || keysDown.has('ArrowDown') ? 1 : 0;
        const r = keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0;
        const l = keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0;
        inputRef.current.moveY = f - b;
        inputRef.current.moveX = r - l;
      }
      syncKeyboardToInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const syncHandle = window.setInterval(() => {
      engine.input = inputRef.current;
    }, 16);

    return () => {
      window.clearInterval(syncHandle);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUnlockEquipVehicle = (id: VehicleKind) => {
    const spec = VEHICLES.find((v) => v.id === id);
    if (!spec) return;
    setProgress((prev) => {
      if (prev.unlockedVehicles.includes(id)) {
        return { ...prev, equippedVehicle: id };
      }
      if (prev.coins < spec.unlockCostCoins) return prev;
      soundEngine.playPickup(true);
      return {
        ...prev,
        coins: prev.coins - spec.unlockCostCoins,
        unlockedVehicles: [...prev.unlockedVehicles, id],
        equippedVehicle: id,
      };
    });
  };

  const handleUnlockEquipOutfit = (id: OutfitId) => {
    const spec = OUTFITS.find((o) => o.id === id);
    if (!spec) return;
    setProgress((prev) => {
      if (prev.unlockedOutfits.includes(id)) {
        return { ...prev, equippedOutfit: id };
      }
      if (prev.coins < spec.unlockCostCoins) return prev;
      soundEngine.playPickup(true);
      return {
        ...prev,
        coins: prev.coins - spec.unlockCostCoins,
        unlockedOutfits: [...prev.unlockedOutfits, id],
        equippedOutfit: id,
      };
    });
  };

  const handleResetProgress = () => {
    localStorage.removeItem(STORAGE_KEY);
    setProgress(DEFAULT_PROGRESS);
    engineRef.current?.abandonMission();
    engineRef.current?.clearCustomDestination();
    engineRef.current?.setFinalCinematic(false);
    setActiveCutscene(null);
    setActivePuzzle(null);
    setFailedMission(null);
    setCompletedMissionModal(null);
    setShowEnding(false);
    setShowGarage(false);
    setShowAcademy(false);
  };

  const handleAcademyFocusChange = useCallback(
    (
      chapterId: AcademyChapterId,
      focusMode: 'lecture' | 'lab' | 'quiz',
      segmentIdx: number,
      lang: VoiceLanguage
    ) => {
      engineRef.current?.setAcademyLessonFocus(true, chapterId, focusMode, segmentIdx, lang);
    },
    []
  );

  const handleCompletePractical = useCallback((chapterId: AcademyChapterId) => {
    setProgress((prev) => {
      const ac = prev.academyProgress ?? DEFAULT_PROGRESS.academyProgress!;
      if (ac.practicalCompleted.includes(chapterId)) return prev;
      soundEngine.playPickup(false);
      const nextXp = prev.xp + 40;
      const { level } = computeLevelFromXp(nextXp);
      return {
        ...prev,
        xp: nextXp,
        level,
        academyProgress: {
          ...ac,
          academyXp: ac.academyXp + 40,
          practicalCompleted: [...ac.practicalCompleted, chapterId],
        },
      };
    });
  }, []);

  const handleCompleteAcademyQuiz = useCallback(
    (chapterId: AcademyChapterId, score: number) => {
      const chapter = ACADEMY_CHAPTERS.find((c) => c.id === chapterId);
      if (!chapter) return;
      const passed = score >= 4;
      setProgress((prev) => {
        const ac = prev.academyProgress ?? DEFAULT_PROGRESS.academyProgress!;
        const prevBest = ac.quizScores[chapterId] ?? 0;
        const alreadyDone = ac.completedChapters.includes(chapterId);
        const nextCompleted =
          passed && !alreadyDone
            ? [...ac.completedChapters, chapterId]
            : ac.completedChapters;
        const nextBadges =
          passed && !ac.academyBadges.includes(chapter.badgeName)
            ? [...ac.academyBadges, chapter.badgeName]
            : ac.academyBadges;
        const xpGain = passed && !alreadyDone ? chapter.xpReward : 0;
        const nextXp = prev.xp + xpGain;
        const { level } = computeLevelFromXp(nextXp);
        const certUnlocked =
          ac.certificateUnlocked || nextCompleted.length >= ACADEMY_CHAPTERS.length;

        if (passed && !alreadyDone) {
          soundEngine.playMissionComplete();
        }

        return {
          ...prev,
          xp: nextXp,
          level,
          academyProgress: {
            ...ac,
            completedChapters: nextCompleted,
            quizScores: {
              ...ac.quizScores,
              [chapterId]: Math.max(prevBest, score),
            },
            academyXp: ac.academyXp + xpGain,
            academyBadges: nextBadges,
            certificateUnlocked: certUnlocked,
            certificateIssuedAt:
              certUnlocked && !ac.certificateIssuedAt
                ? new Date().toISOString().slice(0, 10)
                : ac.certificateIssuedAt,
          },
        };
      });
    },
    []
  );

  const handleGuideCommand = (raw: string) => {
    soundEngine.unlock();
    const res = voiceEngine.parseGuideCommand(raw);
    let activeLang = voiceLang;
    let reply = activeLang === 'hi' ? res.replyHi : res.replyEn;
    const engine = engineRef.current;

    switch (res.action) {
      case 'set_lang_hi': {
        activeLang = 'hi';
        setVoiceLang('hi');
        voiceEngine.setLanguage('hi');
        reply = res.replyHi;
        break;
      }
      case 'set_lang_en': {
        activeLang = 'en';
        setVoiceLang('en');
        voiceEngine.setLanguage('en');
        reply = res.replyEn;
        break;
      }
      case 'open_map': {
        setShowGuide(false);
        setShowMissions(false);
        setShowGarage(false);
        setShowWorldMap(true);
        break;
      }
      case 'close_map': {
        setShowWorldMap(false);
        break;
      }
      case 'show_missions': {
        setShowGuide(false);
        setShowWorldMap(false);
        setShowGarage(false);
        setShowMissions(true);
        break;
      }
      case 'open_garage': {
        setShowGuide(false);
        setShowWorldMap(false);
        setShowMissions(false);
        setShowGarage(true);
        break;
      }
      case 'start_mission': {
        const nextMission =
          MISSIONS.find((m) => !progress.completedMissions.includes(m.id)) ?? MISSIONS[0];
        setShowGuide(false);
        setShowWorldMap(false);
        setShowMissions(false);
        engine?.startMission(nextMission.id);
        break;
      }
      case 'enter_vehicle': {
        if (engine) {
          const vehRes = engine.enterNearestVehicleFromVoice(activeLang);
          reply = vehRes.message;
          if (vehRes.ok) setShowGuide(false);
        }
        break;
      }
      case 'exit_vehicle': {
        if (engine) {
          const exitRes = engine.exitActiveVehicleFromVoice(activeLang);
          reply = exitRes.message;
          if (exitRes.ok) setShowGuide(false);
        }
        break;
      }
      case 'next_objective': {
        if (engine) {
          reply = engine.getNextObjectiveSummary(activeLang);
        }
        break;
      }
      case 'toggle_day_night': {
        engine?.toggleDayNight();
        break;
      }
      default:
        break;
    }

    setGuideTranscript(raw);
    setGuideReply(reply);
    voiceEngine.speak('Optimum Guide', reply, 'optimum_guide', '#38bdf8', activeLang);
  };

  const completedStoryCount = MISSIONS.filter((m) =>
    progress.completedMissions.includes(m.id)
  ).length;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060a14]">
      <div
        ref={canvasMountRef}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed inset-0 w-full h-full game-no-browser-menu"
      />

      {!started && (
        <LoadingScreen
          completedCount={completedStoryCount}
          onStart={() => {
            soundEngine.unlock();
            setStarted(true);
            engineRef.current?.showToast(
              'Welcome to Optimum GTA World! Approach any NPC or open Missions to begin.'
            );
          }}
        />
      )}

      {started && !showEnding && !showWorldMap && !activeCutscene && !showAcademy && (
        <GameHUD
          hud={hud}
          progress={progress}
          inputRef={inputRef}
          isMuted={isMuted}
          musicEnabled={musicEnabled}
          onToggleMute={() => {
            const next = !isMuted;
            setIsMuted(next);
            soundEngine.setMuted(next);
            if (next) voiceEngine.stopSpeaking();
          }}
          onToggleMusic={() => {
            const next = !musicEnabled;
            setMusicEnabled(next);
            soundEngine.setMusicEnabled(next);
          }}
          onToggleDayNight={() => engineRef.current?.toggleDayNight()}
          onToggleFreeLook={() => {
            if (!engineRef.current) return;
            const next = engineRef.current.toggleFreeLook();
            setSettings((prev) => ({ ...prev, freeLook: next }));
          }}
          onOpenWorldMap={() => setShowWorldMap(true)}
          onOpenMissions={() => setShowMissions(true)}
          onOpenGarage={() => setShowGarage(true)}
          onOpenGuide={() => setShowGuide(true)}
          onOpenSettings={() => setShowSettings(true)}
          onAcademyQuickAction={() => {
            if (hud.inAcademyBuilding) {
              engineRef.current?.sitAtNearestClassroomSeat();
              setShowAcademy(true);
            } else {
              engineRef.current?.setCustomDestination(
                ACADEMY_LOCATION.entranceX,
                ACADEMY_LOCATION.entranceZ,
                ACADEMY_LOCATION.name,
                ACADEMY_LOCATION.color
              );
            }
          }}
          onStandUpFromChair={() => engineRef.current?.standUpFromChair()}
          onAbandonMission={() => engineRef.current?.abandonMission()}
          onResetCamera={() => engineRef.current?.resetCameraBehindPlayer()}
        />
      )}

      {started && !activeCutscene && !showAcademy && <SubtitleBanner />}

      {showAcademy && (
        <AcademyModal
          academyProgress={progress.academyProgress ?? DEFAULT_PROGRESS.academyProgress!}
          voiceLang={voiceLang}
          voiceMuted={voiceMuted}
          demoController={engineRef.current?.getAcademyDemoController() ?? null}
          inputRef={inputRef}
          isSeated={hud.isSeatedInAcademy}
          onChangeLang={(next) => {
            setVoiceLang(next);
            voiceEngine.setLanguage(next);
          }}
          onToggleVoiceMuted={() => {
            const next = !voiceMuted;
            setVoiceMuted(next);
            voiceEngine.setVoiceMuted(next);
          }}
          onFocusChange={handleAcademyFocusChange}
          onTap3DViewport={(cx, cy) => engineRef.current?.handleAcademyPointerTap(cx, cy)}
          onStandUpAndWalk={() => {
            setShowAcademy(false);
            engineRef.current?.setAcademyLessonFocus(false);
            engineRef.current?.standUpFromChair();
          }}
          onResetClassroomCamera={() => engineRef.current?.resetClassroomCamera()}
          onCompletePractical={handleCompletePractical}
          onCompleteQuiz={(chId, score) => handleCompleteAcademyQuiz(chId, score)}
          onClose={() => {
            setShowAcademy(false);
            engineRef.current?.setAcademyLessonFocus(false);
          }}
        />
      )}

      {showWorldMap && (
        <WorldMapModal
          hud={hud}
          progress={progress}
          onSelectMission={(id: MissionId) => engineRef.current?.startMission(id)}
          onTeleportMission={(id: MissionId) =>
            engineRef.current?.teleportToMissionStart(id)
          }
          onTeleportAcademy={() => engineRef.current?.teleportToAcademy(false)}
          onSetDestination={(x, z, label, color) =>
            engineRef.current?.setCustomDestination(x, z, label, color)
          }
          onClearDestination={() => engineRef.current?.clearCustomDestination()}
          onClose={() => setShowWorldMap(false)}
        />
      )}

      {showMissions && (
        <MissionModal
          progress={progress}
          activeMissionId={hud.activeMissionId}
          onStartMission={(id: MissionId) => engineRef.current?.startMission(id)}
          onSetGps={(x, z, label, color) =>
            engineRef.current?.setCustomDestination(x, z, label, color)
          }
          onTeleport={(id: MissionId) => engineRef.current?.teleportToMissionStart(id)}
          onClose={() => setShowMissions(false)}
        />
      )}

      {showGarage && (
        <GarageModal
          progress={progress}
          onUnlockEquipVehicle={handleUnlockEquipVehicle}
          onUnlockEquipOutfit={handleUnlockEquipOutfit}
          onResetProgress={handleResetProgress}
          onClose={() => setShowGarage(false)}
        />
      )}

      {showGuide && (
        <OptimumGuidePanel
          lang={voiceLang}
          voiceMuted={voiceMuted}
          musicEnabled={musicEnabled}
          lastTranscript={guideTranscript}
          lastReply={guideReply}
          onChangeLang={(next) => {
            setVoiceLang(next);
            voiceEngine.setLanguage(next);
          }}
          onToggleVoiceMuted={() => {
            const next = !voiceMuted;
            setVoiceMuted(next);
            voiceEngine.setVoiceMuted(next);
          }}
          onToggleMusic={() => {
            const next = !musicEnabled;
            setMusicEnabled(next);
            soundEngine.setMusicEnabled(next);
          }}
          onRawCommand={handleGuideCommand}
          onClose={() => setShowGuide(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          graphicsQuality={settings.graphicsQuality}
          weatherMode={settings.weatherMode}
          freeLook={settings.freeLook}
          sensitivity={settings.sensitivity}
          onChangeQuality={(quality) => {
            setSettings((prev) => ({ ...prev, graphicsQuality: quality }));
            engineRef.current?.setGraphicsQuality(quality, true);
          }}
          onChangeWeather={(mode) => {
            setSettings((prev) => ({ ...prev, weatherMode: mode }));
            engineRef.current?.setWeatherMode(mode);
          }}
          onToggleFreeLook={() => {
            if (!engineRef.current) return;
            const next = engineRef.current.toggleFreeLook();
            setSettings((prev) => ({ ...prev, freeLook: next }));
          }}
          onChangeSensitivity={(val) => {
            setSettings((prev) => ({ ...prev, sensitivity: val }));
            engineRef.current?.setCameraSensitivity(val);
          }}
          onResetCamera={() => engineRef.current?.resetCameraBehindPlayer()}
          onClose={() => setShowSettings(false)}
        />
      )}

      {activeCutscene && (
        <CutsceneDialogueOverlay
          key={`${activeCutscene.title}-${activeCutscene.subtitle}`}
          cutscene={activeCutscene}
          onComplete={() => {
            setActiveCutscene(null);
            engineRef.current?.finishCutscene();
          }}
        />
      )}

      {activePuzzle && (
        <MissionPuzzlesModal
          puzzle={activePuzzle}
          onSolved={() => {
            setActivePuzzle(null);
            engineRef.current?.completeActivePuzzle();
          }}
          onClose={() => {
            setActivePuzzle(null);
            engineRef.current?.setModalPaused(false);
          }}
        />
      )}

      {failedMission && (
        <MissionFailModal
          missionId={failedMission.missionId}
          reason={failedMission.reason}
          onRetry={(id) => {
            setFailedMission(null);
            engineRef.current?.startMission(id);
          }}
          onReturnFreeRoam={() => setFailedMission(null)}
        />
      )}

      {completedMissionModal && !showEnding && (
        <MissionCompleteModal
          mission={completedMissionModal}
          progress={progress}
          onContinue={() => setCompletedMissionModal(null)}
          onStartNextMission={(id: MissionId) => {
            setCompletedMissionModal(null);
            engineRef.current?.startMission(id);
          }}
        />
      )}

      {showEnding && (
        <EndingCinematic
          progress={progress}
          onContinueFreeRoam={() => {
            engineRef.current?.setFinalCinematic(false);
            setShowEnding(false);
          }}
        />
      )}
    </div>
  );
}
