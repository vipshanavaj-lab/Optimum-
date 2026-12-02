import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  Compass,
  Coins,
  Eye,
  GraduationCap,
  KeyRound,
  Map as MapIcon,
  Maximize2,
  Mic,
  Moon,
  Music,
  Palette,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACADEMY_LOCATION,
  CITY_HALF_EXTENT,
  computeLevelFromXp,
  DISTRICTS,
  OPTIMUM_LOGO_URL,
  OPTIMUM_MASCOT_URL,
} from '../data/gameData';
import { HudState, InputState, PlayerProgress } from '../types/game';

interface GameHUDProps {
  hud: HudState;
  progress: PlayerProgress;
  inputRef: React.MutableRefObject<InputState>;
  isMuted: boolean;
  musicEnabled: boolean;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleDayNight: () => void;
  onToggleFreeLook: () => void;
  onOpenWorldMap: () => void;
  onOpenMissions: () => void;
  onOpenGarage: () => void;
  onOpenGuide: () => void;
  onOpenSettings: () => void;
  onAcademyQuickAction: () => void;
  onStandUpFromChair: () => void;
  onAbandonMission: () => void;
  onResetCamera: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  progress,
  inputRef,
  isMuted,
  musicEnabled,
  onToggleMute,
  onToggleMusic,
  onToggleDayNight,
  onToggleFreeLook,
  onOpenWorldMap,
  onOpenMissions,
  onOpenGarage,
  onOpenGuide,
  onOpenSettings,
  onAcademyQuickAction,
  onStandUpFromChair,
  onAbandonMission,
  onResetCamera,
}) => {
  const levelInfo = computeLevelFromXp(progress.xp);
  const xpPct = Math.min(100, Math.round((levelInfo.currentXp / levelInfo.nextXp) * 100));

  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintToggle, setSprintToggle] = useState(false);

  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDist = useRef<number | null>(null);

  const gasPointerId = useRef<number | null>(null);
  const brakePointerId = useRef<number | null>(null);
  const boostPointerId = useRef<number | null>(null);
  const jumpPointerId = useRef<number | null>(null);
  const camRotPointerId = useRef<number | null>(null);

  const mapCanvasRef = useRef<HTMLCanvasElement>(null);

  const syncDrivePedals = () => {
    const braking = brakePointerId.current !== null;
    const boosting = boostPointerId.current !== null;
    const gassing = gasPointerId.current !== null;
    inputRef.current.brake = braking;
    inputRef.current.boost = boosting;
    if (braking && !gassing && !boosting) {
      inputRef.current.moveY = -1;
    } else if (gassing || boosting) {
      inputRef.current.moveY = 1;
    } else {
      inputRef.current.moveY = 0;
    }
  };

  useEffect(() => {
    gasPointerId.current = null;
    brakePointerId.current = null;
    boostPointerId.current = null;
    jumpPointerId.current = null;
    inputRef.current.brake = false;
    inputRef.current.boost = false;
    inputRef.current.jump = false;
    if (!hud.isDriving && joyPointerId.current === null) {
      inputRef.current.moveY = 0;
    }
  }, [hud.isDriving, inputRef]);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 90;
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = '#070d1b';
    ctx.fillRect(0, 0, size, size);

    const scale = size / 150;
    const cx = size / 2;
    const cy = size / 2;

    const toMap = (wx: number, wz: number) => ({
      x: cx + (wx - hud.playerX) * scale,
      y: cy + (wz - hud.playerZ) * scale,
    });

    DISTRICTS.forEach((d) => {
      const p = toMap(d.centerX, d.centerZ);
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.radius * scale * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = `${d.color}18`;
      ctx.fill();
    });

    const roads = [-168, -84, 0, 84, 168];
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.4;
    roads.forEach((r) => {
      const p1 = toMap(r, -CITY_HALF_EXTENT);
      const p2 = toMap(r, CITY_HALF_EXTENT);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      const h1 = toMap(-CITY_HALF_EXTENT, r);
      const h2 = toMap(CITY_HALF_EXTENT, r);
      ctx.beginPath();
      ctx.moveTo(h1.x, h1.y);
      ctx.lineTo(h2.x, h2.y);
      ctx.stroke();
    });

    // Optimum Academy Campus Block on Minimap
    {
      const ac = toMap(ACADEMY_LOCATION.centerX, ACADEMY_LOCATION.centerZ);
      const bw = 46 * scale;
      const bh = 40 * scale;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.25;
      ctx.fillRect(ac.x - bw * 0.5, ac.y - bh * 0.5, bw, bh);
      ctx.strokeRect(ac.x - bw * 0.5, ac.y - bh * 0.5, bw, bh);
    }

    hud.minimapEntities.forEach((ent) => {
      const p = toMap(ent.x, ent.z);
      if (p.x < 2 || p.x > size - 2 || p.y < 2 || p.y > size - 2) return;
      if (ent.type === 'rival') {
        ctx.fillStyle = '#ff2d55';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.type === 'npc') {
        ctx.fillStyle = ent.color || '#22d3ee';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (ent.type === 'vehicle') {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (ent.type === 'collectible') {
        ctx.fillStyle = ent.color || '#facc15';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.type === 'mission') {
        ctx.fillStyle = ent.color || '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    if (hud.waypoint) {
      const dx = (hud.waypoint.x - hud.playerX) * scale;
      const dy = (hud.waypoint.z - hud.playerZ) * scale;
      const dist = Math.hypot(dx, dy);
      const maxR = size * 0.42;
      const clampedX = dist > maxR ? cx + (dx / dist) * maxR : cx + dx;
      const clampedY = dist > maxR ? cy + (dy / dist) * maxR : cy + dy;

      ctx.strokeStyle = hud.waypoint.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 4.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = hud.waypoint.color;
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.6, 4);
    ctx.lineTo(0, 1.9);
    ctx.lineTo(-3.6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.38;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnobOffset({ x: dx, y: dy });
    inputRef.current.moveX = dx / maxRadius;
    inputRef.current.moveY = -dy / maxRadius;
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
  };

  const waypointDistanceM = hud.waypoint
    ? Math.round(
        Math.hypot(hud.waypoint.x - hud.playerX, hud.waypoint.z - hud.playerZ)
      )
    : null;

  const canInteract =
    hud.isDriving ||
    Boolean(hud.nearVehicleDoorReady) ||
    Boolean(hud.nearInteractLabel);

  const interactText = hud.isDriving
    ? 'Exit'
    : hud.nearInteractLabel
    ? 'Activate'
    : hud.nearVehicleName
    ? hud.nearVehicleDoorReady
      ? 'Enter Door'
      : 'Walk to Door'
    : 'Interact';

  const getPinchDistance = (pts: Map<number, { x: number; y: number }>) => {
    const arr = Array.from(pts.values());
    if (arr.length < 2) return null;
    return Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
  };

  const handleCameraPointerDown = (e: React.PointerEvent, allowChildren = false) => {
    if (!allowChildren && e.target !== e.currentTarget) return;
    if (joyPointerId.current === e.pointerId) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 2) {
      lastPinchDist.current = getPinchDistance(activePointers.current);
    }
  };

  const handleCameraPointerMove = (e: React.PointerEvent) => {
    if (joyPointerId.current === e.pointerId) return;
    const prev = activePointers.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size >= 2) {
      const dist = getPinchDistance(activePointers.current);
      if (dist !== null && lastPinchDist.current !== null) {
        const pinchDelta = dist - lastPinchDist.current;
        inputRef.current.cameraZoomDelta -= pinchDelta * 0.032;
      }
      lastPinchDist.current = dist;
    } else {
      inputRef.current.cameraYawDelta += dx * 0.0055;
      inputRef.current.cameraPitchDelta += dy * 0.0042;
    }
  };

  const handleCameraPointerUp = (e: React.PointerEvent) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      lastPinchDist.current = null;
    }
  };

  const blockBrowserMenu = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3 touch-none game-no-browser-menu"
      onContextMenu={blockBrowserMenu}
      onDragStart={blockBrowserMenu}
      onPointerDown={(e) => handleCameraPointerDown(e, false)}
      onPointerMove={handleCameraPointerMove}
      onPointerUp={handleCameraPointerUp}
      onPointerCancel={handleCameraPointerUp}
    >
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-2 pointer-events-none">
        {/* TOP LEFT: Profile & Utility Buttons */}
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[235px] sm:max-w-[320px]">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#070d1b]/90 border border-slate-700/80 px-2.5 py-2 shadow-lg">
            <div className="relative shrink-0">
              <img
                src={OPTIMUM_MASCOT_URL}
                alt="Optimum Player"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-cover border border-cyan-400/50 bg-[#0d1527] pointer-events-none"
              />
              <span className="absolute -bottom-1 -right-1 rounded bg-cyan-400 text-slate-950 font-mono-num text-[10px] font-bold px-1 leading-tight">
                L{levelInfo.level}
              </span>
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={OPTIMUM_LOGO_URL}
                    alt="Optimum"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="h-3.5 w-auto object-contain shrink-0 pointer-events-none"
                  />
                  <span className="font-display text-xs font-bold text-white truncate">
                    Optimum Agent
                  </span>
                </div>
                <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                  {hud.health}/{hud.maxHealth}
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }}
                />
              </div>

              <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="flex items-center gap-2.5 text-[11px] font-mono-num text-slate-200 pt-0.5">
                <span className="flex items-center gap-1 text-amber-400">
                  <Coins className="w-3 h-3" />
                  {progress.coins}
                </span>
                <span className="flex items-center gap-1 text-cyan-400">
                  <KeyRound className="w-3 h-3" />
                  {progress.memoryKeys}
                </span>
                <span className="hidden sm:inline text-slate-400 text-[10px]">
                  {progress.badges.length}/5 Badges
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenWorldMap}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-cyan-400 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-3.5 h-3.5 text-cyan-400" />
              Map
            </button>
            <button
              type="button"
              onClick={onOpenMissions}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-cyan-400 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              Missions
            </button>
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-lime-400 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5 text-lime-400" />
              Garage
            </button>
            <button
              type="button"
              onClick={onAcademyQuickAction}
              title={hud.inAcademyBuilding ? 'Open Academy Classroom' : 'Locate Optimum Academy'}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition ${
                hud.inAcademyBuilding
                  ? 'bg-sky-400 text-slate-950 border-white'
                  : 'bg-[#0b1326]/90 border-sky-500/60 hover:border-cyan-300 text-sky-200'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Academy
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              title="Optimum Voice Assistant (Mic)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/70 hover:bg-cyan-400 hover:text-slate-950 text-xs font-semibold text-cyan-200 cursor-pointer whitespace-nowrap transition"
            >
              <Mic className="w-3.5 h-3.5" />
              Voice
            </button>
            <button
              type="button"
              onClick={onToggleDayNight}
              title="Toggle Day / Night"
              className="p-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-amber-400 text-slate-200 cursor-pointer"
            >
              {hud.isNight ? (
                <Moon className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              title={musicEnabled ? 'Mute Background Music' : 'Enable Background Music'}
              className="p-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-cyan-400 text-slate-200 cursor-pointer"
            >
              <Music
                className={`w-3.5 h-3.5 ${
                  musicEnabled ? 'text-cyan-400' : 'text-slate-500'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              className="p-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-slate-500 text-slate-200 cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Graphics, Weather & Camera Settings"
              className="p-1.5 rounded-lg bg-[#0b1326]/90 border border-slate-700/80 hover:border-cyan-400 text-slate-200 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
            </button>
          </div>
        </div>

        {/* TOP CENTER TOAST / TIMER / CHASE */}
        <div className="hidden md:flex flex-col items-center gap-1.5 max-w-xs text-center">
          {(hud.missionTimerSec !== null || (hud.rivalActive && hud.chaseDistanceM !== null)) && (
            <div className="flex items-center gap-2">
              {hud.missionTimerSec !== null && (
                <div
                  className={`rounded-lg bg-[#070d1b]/95 border px-3.5 py-1 font-mono-num text-sm font-bold ${
                    hud.missionTimerSec <= 15
                      ? 'border-rose-500/80 text-rose-400'
                      : 'border-amber-400/60 text-amber-300'
                  }`}
                >
                  TIMER: {Math.ceil(hud.missionTimerSec)}s
                </div>
              )}
              {hud.rivalActive && hud.chaseDistanceM !== null && (
                <div
                  className={`rounded-lg bg-[#070d1b]/95 border px-3 py-1 font-mono-num text-sm font-bold ${
                    hud.chaseDistanceM > 140
                      ? 'border-rose-500/80 text-rose-400'
                      : 'border-amber-400/60 text-amber-300'
                  }`}
                >
                  RIVAL: {hud.chaseDistanceM}m
                </div>
              )}
            </div>
          )}
          {hud.toastMessage && (
            <div className="rounded-lg bg-[#070d1b]/95 border border-cyan-400/50 px-3.5 py-1.5 text-xs font-medium text-cyan-100 shadow-lg">
              {hud.toastMessage}
            </div>
          )}
        </div>

        {/* TOP RIGHT: Tappable Compact Mini-Map & Expand Full Map */}
        <div className="pointer-events-auto flex flex-col items-end">
          <button
            type="button"
            onClick={onOpenWorldMap}
            title="Tap to open Full World Map"
            className="group relative rounded-lg bg-[#070d1b]/82 border border-slate-700/80 hover:border-cyan-400 p-1 shadow-lg text-left transition cursor-pointer"
          >
            <canvas
              ref={mapCanvasRef}
              width={90}
              height={90}
              className="w-[70px] h-[70px] sm:w-[90px] sm:h-[90px] rounded-md block pointer-events-none"
            />
            <span className="absolute top-1.5 right-1.5 p-0.5 rounded bg-[#070d1b]/85 border border-slate-700 text-slate-200 group-hover:text-cyan-400">
              <Maximize2 className="w-2.5 h-2.5" />
            </span>
            <div className="w-[70px] sm:w-[90px] mt-0.5 px-0.5 space-y-px">
              <div className="flex items-center justify-between gap-1 text-[8.5px] sm:text-[9px] leading-tight">
                <span
                  className="font-semibold truncate min-w-0 flex-1"
                  style={{ color: hud.currentDistrictColor }}
                >
                  {hud.currentDistrict}
                </span>
                <span className="font-mono-num text-slate-400 shrink-0">
                  {hud.timeOfDayLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 text-[8.5px] sm:text-[9px] leading-tight">
                <span className="text-slate-400 truncate">{hud.weatherLabel}</span>
                {waypointDistanceM !== null && hud.waypoint && (
                  <span className="font-mono-num text-cyan-400 shrink-0">
                    GPS {waypointDistanceM}m
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* MOBILE TOAST / TIMER / CHASE */}
      {(hud.toastMessage ||
        hud.missionTimerSec !== null ||
        (hud.rivalActive && hud.chaseDistanceM !== null)) && (
        <div className="md:hidden flex flex-col items-center gap-1 pointer-events-none">
          {(hud.missionTimerSec !== null || (hud.rivalActive && hud.chaseDistanceM !== null)) && (
            <div className="flex items-center gap-1.5">
              {hud.missionTimerSec !== null && (
                <div
                  className={`rounded-lg bg-[#070d1b]/95 border px-3 py-1 font-mono-num text-xs font-bold ${
                    hud.missionTimerSec <= 15
                      ? 'border-rose-500/80 text-rose-400'
                      : 'border-amber-400/60 text-amber-300'
                  }`}
                >
                  TIMER: {Math.ceil(hud.missionTimerSec)}s
                </div>
              )}
              {hud.rivalActive && hud.chaseDistanceM !== null && (
                <div className="rounded-lg bg-[#070d1b]/95 border border-rose-500/70 px-2.5 py-1 font-mono-num text-xs font-bold text-rose-300">
                  RIVAL: {hud.chaseDistanceM}m
                </div>
              )}
            </div>
          )}
          {hud.toastMessage && (
            <div className="rounded-lg bg-[#070d1b]/95 border border-cyan-400/50 px-3 py-1 text-xs font-medium text-cyan-100 text-center">
              {hud.toastMessage}
            </div>
          )}
        </div>
      )}

      {/* BOTTOM SECTION */}
      <div className="flex flex-col gap-1 pointer-events-none">
        {/* Compact Mission Objective Pill above bottom controls on narrow portrait screens */}
        <div className="sm:hidden pointer-events-auto w-fit max-w-[235px] mx-auto rounded-lg bg-[#070d1b]/70 backdrop-blur-[2px] border border-slate-700/65 px-2 py-1 shadow-md">
          <div className="flex items-center justify-between gap-1.5">
            <div className="font-display text-[10.5px] leading-tight font-bold text-white truncate">
              {hud.activeMissionTitle}
              {hud.activeMissionTotalSteps > 0 && (
                <span className="ml-1 font-mono-num text-cyan-400">
                  {hud.activeMissionStep}/{hud.activeMissionTotalSteps}
                </span>
              )}
            </div>
            {hud.activeMissionId && (
              <button
                type="button"
                onClick={onAbandonMission}
                className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="text-[9.5px] leading-tight text-slate-200 truncate">
            {hud.activeObjectiveText}
          </div>
          {hud.activeObjectiveHint && (
            <div className="text-[9px] leading-tight text-cyan-300/90 truncate">
              {hud.activeObjectiveHint}
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-2">
          {/* LEFT SIDE: Virtual Joystick */}
          <div
            ref={joyBaseRef}
            onContextMenu={blockBrowserMenu}
            className="pointer-events-auto relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#070d1b]/80 border-2 border-slate-600/80 flex items-center justify-center touch-none game-no-browser-menu shrink-0"
            onPointerDown={(e) => {
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore if pointer already captured
              }
              joyPointerId.current = e.pointerId;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerId.current === e.pointerId) {
                updateJoystick(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (joyPointerId.current === e.pointerId) {
                resetJoystick();
              }
            }}
            onPointerCancel={(e) => {
              if (joyPointerId.current === e.pointerId) {
                resetJoystick();
              }
            }}
          >
            <div className="w-14 h-14 rounded-full border border-slate-700/70 pointer-events-none" />
            <div
              className="absolute w-12 h-12 rounded-full bg-cyan-400/90 border-2 border-white shadow-md pointer-events-none"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>

          {/* BOTTOM CENTER (Landscape / Desktop): Compact Active Mission Objective & Reward Bar */}
          <div className="hidden sm:block pointer-events-auto w-[230px] md:w-[265px] mx-auto self-end rounded-lg bg-[#070d1b]/70 backdrop-blur-[2px] border border-slate-700/65 px-2.5 py-1 shadow-md">
            <div className="flex items-center justify-between gap-1.5">
              <div className="font-display text-[11px] leading-tight font-bold text-white truncate">
                {hud.activeMissionTitle}
                {hud.activeMissionTotalSteps > 0 && (
                  <span className="ml-1.5 font-mono-num text-cyan-400">
                    {hud.activeMissionStep}/{hud.activeMissionTotalSteps}
                  </span>
                )}
              </div>
              {hud.activeMissionId && (
                <button
                  type="button"
                  onClick={onAbandonMission}
                  title="Cancel active mission"
                  className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="text-[10px] leading-tight text-slate-200 mt-0.5 truncate">
              {hud.activeObjectiveText}
            </div>
            {hud.activeObjectiveHint && (
              <div className="text-[9.5px] leading-tight text-cyan-300/90 truncate">
                {hud.activeObjectiveHint}
              </div>
            )}
            <div className="text-[9px] leading-tight text-amber-300/85 truncate">
              {hud.activeRewardText}
            </div>
          </div>

          {/* RIGHT SIDE: Dedicated Camera Touch Pad + Camera Controls + On-Foot / Driving Controls */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0 game-no-browser-menu">
            {/* Dedicated Right-Side Touchscreen Camera Drag & Pinch Area */}
            <div
              onContextMenu={blockBrowserMenu}
              onPointerDown={(e) => {
                e.stopPropagation();
                handleCameraPointerDown(e, true);
              }}
              onPointerMove={(e) => {
                e.stopPropagation();
                handleCameraPointerMove(e);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                handleCameraPointerUp(e);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                handleCameraPointerUp(e);
              }}
              className="w-36 sm:w-44 h-16 sm:h-20 rounded-xl bg-[#070d1b]/45 border border-slate-600/50 hover:border-cyan-400/60 flex flex-col items-center justify-center px-2 select-none touch-none game-no-browser-menu cursor-grab active:cursor-grabbing"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 pointer-events-none">
                360° Cam Drag
              </span>
              <span className="font-mono-num text-[10px] text-cyan-300/90 pointer-events-none">
                {hud.camPitchDeg}° Pitch · {hud.camZoomPct}% Zoom
              </span>
            </div>

            {/* Compact Camera Quick Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Toggle Free Look Camera (V)"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFreeLook();
                }}
                className={`px-2 py-1.5 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer game-no-browser-menu ${
                  hud.freeLook
                    ? 'bg-cyan-400 text-slate-950 border-white'
                    : 'bg-[#0b1326]/85 border-slate-700 text-slate-200 hover:border-cyan-400'
                }`}
              >
                <Eye className="w-3 h-3 pointer-events-none" />
                {hud.freeLook ? 'Free' : 'Follow'}
              </button>
              <button
                type="button"
                title="Zoom In"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current.cameraZoomDelta -= 1.25;
                }}
                className="p-1.5 rounded-lg bg-[#0b1326]/85 border border-slate-700 text-slate-200 active:bg-cyan-400 active:text-slate-950 cursor-pointer game-no-browser-menu"
              >
                <ZoomIn className="w-3.5 h-3.5 pointer-events-none" />
              </button>
              <button
                type="button"
                title="Zoom Out"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current.cameraZoomDelta += 1.25;
                }}
                className="p-1.5 rounded-lg bg-[#0b1326]/85 border border-slate-700 text-slate-200 active:bg-cyan-400 active:text-slate-950 cursor-pointer game-no-browser-menu"
              >
                <ZoomOut className="w-3.5 h-3.5 pointer-events-none" />
              </button>
              <button
                type="button"
                title="Rotate Camera Left"
                onContextMenu={blockBrowserMenu}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore capture error
                  }
                  camRotPointerId.current = e.pointerId;
                  inputRef.current.cameraRotateDir = -1;
                }}
                onPointerUp={(e) => {
                  if (camRotPointerId.current === e.pointerId) {
                    camRotPointerId.current = null;
                    inputRef.current.cameraRotateDir = 0;
                  }
                }}
                onPointerCancel={(e) => {
                  if (camRotPointerId.current === e.pointerId) {
                    camRotPointerId.current = null;
                    inputRef.current.cameraRotateDir = 0;
                  }
                }}
                className="p-1.5 rounded-lg bg-[#0b1326]/85 border border-slate-700 text-slate-200 active:bg-cyan-400 active:text-slate-950 cursor-pointer game-no-browser-menu"
              >
                <RotateCcw className="w-3.5 h-3.5 pointer-events-none" />
              </button>
              <button
                type="button"
                title="Reset Camera (C)"
                onClick={(e) => {
                  e.stopPropagation();
                  onResetCamera();
                }}
                className="px-2 py-1.5 rounded-lg bg-[#0b1326]/85 border border-slate-700 text-[10px] font-medium text-slate-300 active:bg-cyan-400 active:text-slate-950 cursor-pointer game-no-browser-menu"
              >
                CAM
              </button>
              <button
                type="button"
                title="Rotate Camera Right"
                onContextMenu={blockBrowserMenu}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore capture error
                  }
                  camRotPointerId.current = e.pointerId;
                  inputRef.current.cameraRotateDir = 1;
                }}
                onPointerUp={(e) => {
                  if (camRotPointerId.current === e.pointerId) {
                    camRotPointerId.current = null;
                    inputRef.current.cameraRotateDir = 0;
                  }
                }}
                onPointerCancel={(e) => {
                  if (camRotPointerId.current === e.pointerId) {
                    camRotPointerId.current = null;
                    inputRef.current.cameraRotateDir = 0;
                  }
                }}
                className="p-1.5 rounded-lg bg-[#0b1326]/85 border border-slate-700 text-slate-200 active:bg-cyan-400 active:text-slate-950 cursor-pointer game-no-browser-menu"
              >
                <RotateCw className="w-3.5 h-3.5 pointer-events-none" />
              </button>
            </div>

            {hud.isDriving ? (
              <>
                {/* Vehicle Speedometer + Exit Vehicle (ONLY shown when driving!) */}
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-[#070d1b]/90 border border-slate-700 px-2.5 py-1 text-right">
                    <span className="font-mono-num text-base sm:text-lg font-bold text-cyan-400">
                      {hud.speedKmh}
                    </span>
                    <span className="ml-1 text-[10px] text-slate-400">KM/H</span>
                  </div>
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onClick={() => {
                      inputRef.current.interact = true;
                      window.setTimeout(() => {
                        inputRef.current.interact = false;
                      }, 90);
                    }}
                    className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-display text-xs font-bold flex items-center gap-1 cursor-pointer active:scale-95 game-no-browser-menu"
                  >
                    <Car className="w-4 h-4 pointer-events-none" />
                    Exit
                  </button>
                </div>

                {/* Vehicle Gas / Brake / Boost with multi-touch pointer capture */}
                <div className="flex items-end gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore capture error
                      }
                      brakePointerId.current = e.pointerId;
                      syncDrivePedals();
                    }}
                    onPointerUp={(e) => {
                      if (brakePointerId.current === e.pointerId) {
                        brakePointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (brakePointerId.current === e.pointerId) {
                        brakePointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-rose-500/85 border border-rose-300/60 text-white font-display text-xs font-bold active:scale-95 cursor-pointer game-no-browser-menu"
                  >
                    BRAKE
                  </button>
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore capture error
                      }
                      boostPointerId.current = e.pointerId;
                      syncDrivePedals();
                    }}
                    onPointerUp={(e) => {
                      if (boostPointerId.current === e.pointerId) {
                        boostPointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (boostPointerId.current === e.pointerId) {
                        boostPointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-cyan-500/85 border border-cyan-300/60 text-slate-950 font-display text-xs font-bold flex flex-col items-center justify-center active:scale-95 cursor-pointer game-no-browser-menu"
                  >
                    <Zap className="w-4 h-4 pointer-events-none" />
                    BOOST
                  </button>
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore capture error
                      }
                      gasPointerId.current = e.pointerId;
                      syncDrivePedals();
                    }}
                    onPointerUp={(e) => {
                      if (gasPointerId.current === e.pointerId) {
                        gasPointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (gasPointerId.current === e.pointerId) {
                        gasPointerId.current = null;
                        syncDrivePedals();
                      }
                    }}
                    className="w-16 h-20 sm:w-18 sm:h-22 rounded-2xl bg-emerald-500/90 border border-emerald-300/70 text-slate-950 font-display text-xs font-bold active:scale-95 cursor-pointer game-no-browser-menu"
                  >
                    GAS
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  {hud.isSeatedInAcademy && (
                    <button
                      type="button"
                      onContextMenu={blockBrowserMenu}
                      onClick={onStandUpFromChair}
                      className="px-3 py-2.5 rounded-xl font-display text-xs font-bold border border-slate-600 bg-slate-900/90 text-slate-100 hover:border-cyan-400 cursor-pointer active:scale-95 game-no-browser-menu"
                    >
                      Stand Up
                    </button>
                  )}
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onClick={() => {
                      inputRef.current.interact = true;
                      window.setTimeout(() => {
                        inputRef.current.interact = false;
                      }, 90);
                    }}
                    className={`px-3.5 py-2.5 rounded-xl font-display text-xs font-bold border transition cursor-pointer active:scale-95 game-no-browser-menu ${
                      canInteract
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-lg'
                        : 'bg-[#0b1326]/85 text-slate-300 border-slate-700'
                    }`}
                  >
                    {interactText}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const next = !sprintToggle;
                      setSprintToggle(next);
                      inputRef.current.sprint = next;
                    }}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 font-display text-xs font-bold transition cursor-pointer active:scale-95 game-no-browser-menu ${
                      sprintToggle
                        ? 'bg-lime-400 text-slate-950 border-white'
                        : 'bg-[#0b1326]/90 text-slate-100 border-slate-600'
                    }`}
                  >
                    SPRINT
                  </button>
                  <button
                    type="button"
                    onContextMenu={blockBrowserMenu}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore capture error
                      }
                      jumpPointerId.current = e.pointerId;
                      inputRef.current.jump = true;
                    }}
                    onPointerUp={(e) => {
                      if (jumpPointerId.current === e.pointerId) {
                        jumpPointerId.current = null;
                        inputRef.current.jump = false;
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (jumpPointerId.current === e.pointerId) {
                        jumpPointerId.current = null;
                        inputRef.current.jump = false;
                      }
                    }}
                    className="w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-cyan-400/90 border-2 border-white text-slate-950 font-display text-xs font-bold active:scale-95 cursor-pointer shadow-lg game-no-browser-menu"
                  >
                    JUMP
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
