import React, { useMemo, useRef, useState } from 'react';
import { Check, Compass, GraduationCap, MapPin, Navigation, X } from 'lucide-react';
import {
  ACADEMY_LOCATION,
  CITY_HALF_EXTENT,
  DISTRICTS,
  MISSIONS,
  OPTIMUM_LOGO_URL,
} from '../data/gameData';
import { HudState, MissionDefinition, MissionId, PlayerProgress } from '../types/game';

interface WorldMapModalProps {
  hud: HudState;
  progress: PlayerProgress;
  onSelectMission: (id: MissionId) => void;
  onTeleportMission: (id: MissionId) => void;
  onTeleportAcademy: () => void;
  onSetDestination: (x: number, z: number, label: string, color?: string) => void;
  onClearDestination: () => void;
  onClose: () => void;
}

const WORLD_SPAN = CITY_HALF_EXTENT * 2; // 420

function worldToPercent(val: number): number {
  return ((val + CITY_HALF_EXTENT) / WORLD_SPAN) * 100;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  progress,
  onSelectMission,
  onTeleportMission,
  onTeleportAcademy,
  onSetDestination,
  onClearDestination,
  onClose,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<MissionId>(
    hud.activeMissionId ?? 'm1_rlnc'
  );

  const selectedMission: MissionDefinition | undefined = useMemo(
    () => MISSIONS.find((m) => m.id === selectedMissionId),
    [selectedMissionId]
  );

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = mapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const rz = (e.clientY - rect.top) / rect.height;
    const wx = Math.round(rx * WORLD_SPAN - CITY_HALF_EXTENT);
    const wz = Math.round(rz * WORLD_SPAN - CITY_HALF_EXTENT);
    onSetDestination(wx, wz, `Pin (${wx}m, ${wz}m)`, '#f43f5e');
  };

  const selectedDistMeters = selectedMission
    ? Math.round(
        Math.hypot(
          selectedMission.startPos.x - hud.playerX,
          selectedMission.startPos.z - hud.playerZ
        )
      )
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#050914] text-slate-100">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-800 bg-[#080f1f] shrink-0">
        <div className="flex items-center gap-3">
          <img
            src={OPTIMUM_LOGO_URL}
            alt="Optimum Logo"
            referrerPolicy="no-referrer"
            className="h-6 w-auto object-contain"
          />
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
              Optimum Metropolis Map
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap anywhere on the map to place a GPS destination · Tap a Mission pin to navigate
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-display text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-4 h-4" />
          Close Map
        </button>
      </div>

      {/* Main Content: Interactive Map + Mission/GPS Inspector */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Interactive Map Viewport */}
        <div className="flex-1 flex items-center justify-center p-3 sm:p-5 bg-[#060b18] overflow-hidden">
          <div
            ref={mapRef}
            onClick={handleMapClick}
            className="relative w-full max-w-[580px] aspect-square rounded-2xl border-2 border-slate-700 bg-[#0a1224] overflow-hidden shadow-2xl cursor-crosshair"
          >
            {/* Avenue Road Grid */}
            {[-168, -84, 0, 84, 168].map((r) => {
              const pct = worldToPercent(r);
              return (
                <React.Fragment key={r}>
                  <div
                    className="absolute top-0 bottom-0 bg-slate-700/75 pointer-events-none"
                    style={{ left: `${pct}%`, width: '3.2%', transform: 'translateX(-50%)' }}
                  />
                  <div
                    className="absolute left-0 right-0 bg-slate-700/75 pointer-events-none"
                    style={{ top: `${pct}%`, height: '3.2%', transform: 'translateY(-50%)' }}
                  />
                </React.Fragment>
              );
            })}

            {/* West City Park */}
            <div
              className="absolute rounded-md bg-emerald-900/50 border border-emerald-600/40 pointer-events-none flex items-center justify-center text-[9px] text-emerald-300/80"
              style={{
                left: `${worldToPercent(-42)}%`,
                top: `${worldToPercent(126)}%`,
                width: '12%',
                height: '12%',
                transform: 'translate(-50%, -50%)',
              }}
            >
              Park
            </div>

            {/* OPTIMUM ACADEMY Campus Marker */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSetDestination(
                  ACADEMY_LOCATION.entranceX,
                  ACADEMY_LOCATION.entranceZ,
                  ACADEMY_LOCATION.name,
                  ACADEMY_LOCATION.color
                );
              }}
              title="OPTIMUM ACADEMY (Tap to Set GPS)"
              className="absolute z-10 rounded-md bg-sky-500/25 border-2 border-cyan-400 hover:bg-sky-400/35 flex flex-col items-center justify-center text-[8px] sm:text-[9px] font-bold text-cyan-200 cursor-pointer shadow-lg"
              style={{
                left: `${worldToPercent(ACADEMY_LOCATION.centerX)}%`,
                top: `${worldToPercent(ACADEMY_LOCATION.centerZ)}%`,
                width: '12.5%',
                height: '11%',
                transform: 'translate(-50%, -50%)',
              }}
            >
              <GraduationCap className="w-3.5 h-3.5 text-cyan-300" />
              <span className="leading-none">ACADEMY</span>
            </button>

            {/* Technology Districts */}
            {DISTRICTS.map((d) => {
              const left = worldToPercent(d.centerX);
              const top = worldToPercent(d.centerZ);
              const diamPct = (d.radius * 1.55 / WORLD_SPAN) * 100;
              return (
                <div
                  key={d.id}
                  className="absolute rounded-full pointer-events-none flex items-center justify-center"
                  style={{
                    left: `${left}%`,
                    top: `${top}%`,
                    width: `${diamPct}%`,
                    height: `${diamPct}%`,
                    transform: 'translate(-50%, -50%)',
                    backgroundColor: `${d.color}18`,
                    border: `1.5px dashed ${d.color}70`,
                  }}
                >
                  <span
                    className="font-display text-[10px] sm:text-xs font-bold px-1.5 py-0.5 rounded bg-[#070d1b]/85 whitespace-nowrap"
                    style={{ color: d.color }}
                  >
                    {d.shortName}
                  </span>
                </div>
              );
            })}

            {/* Vehicles, Rival, NPCs & Collectibles */}
            {hud.minimapEntities.map((ent, idx) => {
              if (ent.type === 'mission') return null;
              const isRival = ent.type === 'rival';
              return (
                <div
                  key={`ent-${idx}`}
                  className="absolute pointer-events-none rounded-full"
                  style={{
                    left: `${worldToPercent(ent.x)}%`,
                    top: `${worldToPercent(ent.z)}%`,
                    width: isRival ? '11px' : ent.type === 'vehicle' ? '7px' : '5px',
                    height: isRival ? '11px' : ent.type === 'vehicle' ? '7px' : '5px',
                    backgroundColor: isRival
                      ? '#ff2d55'
                      : ent.type === 'vehicle'
                      ? '#cbd5e1'
                      : ent.color || '#facc15',
                    border: isRival ? '1.5px solid #ffffff' : undefined,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
              );
            })}

            {/* Mission Markers (Interactive!) */}
            {MISSIONS.map((m) => {
              const completed = progress.completedMissions.includes(m.id);
              const isSelected = selectedMissionId === m.id;
              const isActive = hud.activeMissionId === m.id;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMissionId(m.id);
                  }}
                  title={m.title}
                  className={`absolute flex items-center justify-center rounded-full border-2 transition cursor-pointer ${
                    isSelected ? 'scale-125 z-20' : 'z-10 hover:scale-110'
                  }`}
                  style={{
                    left: `${worldToPercent(m.startPos.x)}%`,
                    top: `${worldToPercent(m.startPos.z)}%`,
                    width: '26px',
                    height: '26px',
                    transform: 'translate(-50%, -50%)',
                    backgroundColor: m.accentColor,
                    borderColor: isActive ? '#ffffff' : '#060a14',
                    color: '#060a14',
                  }}
                >
                  {completed ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : (
                    <span className="font-mono-num text-[11px] font-bold">
                      {m.number}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Active Waypoint / Custom Destination Pin */}
            {hud.waypoint && (
              <div
                className="absolute z-20 pointer-events-none flex flex-col items-center"
                style={{
                  left: `${worldToPercent(hud.waypoint.x)}%`,
                  top: `${worldToPercent(hud.waypoint.z)}%`,
                  transform: 'translate(-50%, -85%)',
                }}
              >
                <MapPin
                  className="w-6 h-6 drop-shadow"
                  style={{ color: hud.waypoint.color }}
                />
              </div>
            )}

            {/* Live Player Position & Heading Chevron */}
            <div
              className="absolute z-30 pointer-events-none"
              style={{
                left: `${worldToPercent(hud.playerX)}%`,
                top: `${worldToPercent(hud.playerZ)}%`,
                transform: `translate(-50%, -50%) rotate(${Math.round(
                  ((-hud.playerYaw + Math.PI) * 180) / Math.PI
                )}deg)`,
              }}
            >
              <div className="w-4 h-4 rounded-full bg-cyan-400 border-2 border-white shadow-md flex items-center justify-center">
                <div className="w-1.5 h-1.5 bg-slate-950 rounded-full" />
              </div>
            </div>
          </div>
        </div>

        {/* Right / Bottom Inspector Panel */}
        <div className="w-full md:w-96 border-t md:border-t-0 md:border-l border-slate-800 bg-[#080f1f] p-4 flex flex-col justify-between gap-4 overflow-y-auto shrink-0 max-h-[42vh] md:max-h-none">
          <div className="space-y-3">
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 pb-2 border-b border-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 border border-white" />
                Player
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                Mission
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                Vehicle
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3 h-3 text-rose-400" />
                GPS Target
              </span>
            </div>

            {/* OPTIMUM ACADEMY Quick Navigation Card */}
            <div className="rounded-xl border border-cyan-500/40 bg-[#0d1930] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-bold text-cyan-300 inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4" />
                  OPTIMUM ACADEMY
                </span>
                <span className="font-mono-num text-slate-400">
                  {Math.round(
                    Math.hypot(
                      ACADEMY_LOCATION.entranceX - hud.playerX,
                      ACADEMY_LOCATION.entranceZ - hud.playerZ
                    )
                  )}
                  m away
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                6 Chapters · Spoken EN/HI Instructor · 3D Practical Labs ·{' '}
                <strong className="text-cyan-300">
                  {progress.academyProgress?.completedChapters.length ?? 0}/6 Done
                </strong>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSetDestination(
                      ACADEMY_LOCATION.entranceX,
                      ACADEMY_LOCATION.entranceZ,
                      ACADEMY_LOCATION.name,
                      ACADEMY_LOCATION.color
                    );
                    onClose();
                  }}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-display text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                  Set GPS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTeleportAcademy();
                    onClose();
                  }}
                  className="py-1.5 px-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Travel Campus
                </button>
              </div>
            </div>

            {/* Selected Mission Card */}
            {selectedMission && (
              <div className="rounded-xl border border-slate-800 bg-[#0e172c] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className="font-mono-num font-bold"
                    style={{ color: selectedMission.accentColor }}
                  >
                    MISSION 0{selectedMission.number} · {selectedMission.districtName}
                  </span>
                  <span className="font-mono-num text-slate-400">
                    {selectedDistMeters}m away
                  </span>
                </div>

                <h3 className="font-display text-base font-bold text-white">
                  {selectedMission.title}
                </h3>
                <div className="text-[11px] text-cyan-300">
                  Contact: {selectedMission.npcName} ({selectedMission.npcRole})
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedMission.description}
                </p>
                <div className="text-[11px] text-amber-300">
                  Rewards: +{selectedMission.rewards.xp} XP · +{selectedMission.rewards.coins} Coins · {selectedMission.rewards.badgeName}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMission(selectedMission.id);
                      onClose();
                    }}
                    className="py-2 px-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Start
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSetDestination(
                        selectedMission.startPos.x,
                        selectedMission.startPos.z,
                        selectedMission.title,
                        selectedMission.accentColor
                      );
                    }}
                    className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-display text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                    Set GPS
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onTeleportMission(selectedMission.id);
                      onClose();
                    }}
                    className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-display text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    Travel
                  </button>
                </div>
              </div>
            )}

            {/* District Quick List */}
            <div className="grid grid-cols-2 gap-2">
              {MISSIONS.map((m) => {
                const done = progress.completedMissions.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMissionId(m.id)}
                    className={`text-left rounded-lg border px-2.5 py-2 text-xs transition cursor-pointer ${
                      selectedMissionId === m.id
                        ? 'border-cyan-400 bg-[#12203d]'
                        : 'border-slate-800 bg-[#0c1426] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="font-mono-num text-[10px] font-bold"
                        style={{ color: m.accentColor }}
                      >
                        M0{m.number}
                      </span>
                      {done && <Check className="w-3 h-3 text-emerald-400" />}
                    </div>
                    <div className="font-medium text-white truncate mt-0.5">
                      {m.districtName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {hud.waypoint && (
            <button
              type="button"
              onClick={onClearDestination}
              className="w-full py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 cursor-pointer"
            >
              Clear Custom GPS Marker
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
