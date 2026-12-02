import React, { useState } from 'react';
import {
  Award,
  Car,
  Check,
  CloudRain,
  Eye,
  MapPin,
  Navigation,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { MISSIONS, OPTIMUM_MASCOT_URL, OUTFITS, VEHICLES } from '../data/gameData';
import {
  GraphicsQuality,
  MissionId,
  OutfitId,
  PlayerProgress,
  VehicleKind,
  WeatherMode,
} from '../types/game';
import { detectRecommendedGraphics } from '../utils/deviceBenchmark';

interface MissionModalProps {
  progress: PlayerProgress;
  activeMissionId: MissionId | null;
  onStartMission: (id: MissionId) => void;
  onSetGps: (x: number, z: number, label: string, color: string) => void;
  onTeleport: (id: MissionId) => void;
  onClose: () => void;
}

export const MissionModal: React.FC<MissionModalProps> = ({
  progress,
  activeMissionId,
  onStartMission,
  onSetGps,
  onTeleport,
  onClose,
}) => {
  const completedCount = MISSIONS.filter((m) =>
    progress.completedMissions.includes(m.id)
  ).length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-700 bg-[#0a1120] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Optimum Story Missions
            </h2>
            <p className="text-xs text-slate-400">
              {completedCount}/5 Technology Districts Restored · Start or replay any story operation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-3">
          {MISSIONS.map((m) => {
            const completed = progress.completedMissions.includes(m.id);
            const active = activeMissionId === m.id;

            return (
              <div
                key={m.id}
                className="rounded-xl border border-slate-800 bg-[#0f182d] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-num font-bold" style={{ color: m.accentColor }}>
                      MISSION 0{m.number}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-400">{m.districtName}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <User className="w-3 h-3" /> {m.npcName}
                    </span>
                    {completed && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                          <Check className="w-3 h-3" /> Completed
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-base font-bold text-white">
                    {m.title}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{m.description}</p>
                  <div className="text-[11px] text-amber-300 pt-1">
                    Rewards: +{m.rewards.xp} XP · +{m.rewards.coins} Coins · {m.rewards.badgeName} Badge
                    {m.timeLimitSec ? ` · ${m.timeLimitSec}s Timed` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-col items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onStartMission(m.id);
                      onClose();
                    }}
                    className={`px-4 py-2 rounded-lg font-display text-xs font-bold cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                    }`}
                  >
                    {active ? 'Active' : completed ? 'Replay Mission' : 'Start Mission'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetGps(m.startPos.x, m.startPos.z, m.title, m.accentColor);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Navigation className="w-3 h-3 text-cyan-400" /> Set GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTeleport(m.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3 h-3 text-amber-400" /> Fast Travel
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface GarageModalProps {
  progress: PlayerProgress;
  onUnlockEquipVehicle: (id: VehicleKind) => void;
  onUnlockEquipOutfit: (id: OutfitId) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  progress,
  onUnlockEquipVehicle,
  onUnlockEquipOutfit,
  onResetProgress,
  onClose,
}) => {
  const [tab, setTab] = useState<'vehicles' | 'outfits' | 'badges'>('vehicles');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-700 bg-[#0a1120] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <img
              src={OPTIMUM_MASCOT_URL}
              alt="Optimum Mascot"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-slate-700"
            />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Garage & Mascot Wardrobe
              </h2>
              <p className="text-xs text-amber-400 font-mono-num">
                {progress.coins} Data Coins · {progress.memoryKeys} Memory Keys
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-5 pt-3 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setTab('vehicles')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'vehicles'
                ? 'bg-cyan-400 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Car className="w-3.5 h-3.5" /> Vehicles
          </button>
          <button
            type="button"
            onClick={() => setTab('outfits')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'outfits'
                ? 'bg-cyan-400 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Shirt className="w-3.5 h-3.5" /> Mascot Outfits
          </button>
          <button
            type="button"
            onClick={() => setTab('badges')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'badges'
                ? 'bg-cyan-400 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" /> Network Badges
          </button>
        </div>

        <div className="overflow-y-auto p-5 flex-1">
          {tab === 'vehicles' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {VEHICLES.map((v) => {
                const unlocked = progress.unlockedVehicles.includes(v.id);
                const equipped = progress.equippedVehicle === v.id;
                const canAfford = progress.coins >= v.unlockCostCoins;

                return (
                  <div
                    key={v.id}
                    className="rounded-xl border border-slate-800 bg-[#0f182d] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span>{v.category}</span>
                        <span className="font-mono-num text-cyan-400">
                          Top Speed {Math.round(v.maxSpeed * 4.2)} km/h
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-white">
                        {v.name}
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">{v.description}</p>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => onUnlockEquipVehicle(v.id)}
                      className={`w-full py-2 rounded-lg font-display text-xs font-bold cursor-pointer ${
                        equipped
                          ? 'bg-emerald-400 text-slate-950'
                          : unlocked
                          ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                          : canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped
                        ? 'Equipped at HQ Plaza'
                        : unlocked
                        ? 'Equip Vehicle'
                        : `Unlock (${v.unlockCostCoins} Coins)`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {OUTFITS.map((o) => {
                const unlocked = progress.unlockedOutfits.includes(o.id);
                const equipped = progress.equippedOutfit === o.id;
                const canAfford = progress.coins >= o.unlockCostCoins;

                return (
                  <div
                    key={o.id}
                    className="rounded-xl border border-slate-800 bg-[#0f182d] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: `#${o.jacketColor.toString(16).padStart(6, '0')}` }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: `#${o.trimPrimary.toString(16).padStart(6, '0')}` }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{ backgroundColor: `#${o.trimSecondary.toString(16).padStart(6, '0')}` }}
                        />
                      </div>
                      <h3 className="font-display text-base font-bold text-white">
                        {o.name}
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">{o.description}</p>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => onUnlockEquipOutfit(o.id)}
                      className={`w-full py-2 rounded-lg font-display text-xs font-bold cursor-pointer ${
                        equipped
                          ? 'bg-emerald-400 text-slate-950'
                          : unlocked
                          ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                          : canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped
                        ? 'Equipped'
                        : unlocked
                        ? 'Wear Outfit'
                        : `Unlock (${o.unlockCostCoins} Coins)`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'badges' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {MISSIONS.map((m) => {
                  const earned = progress.badges.includes(m.rewards.badgeName);
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3.5 ${
                        earned
                          ? 'border-cyan-400/50 bg-[#0f1a33]'
                          : 'border-slate-800 bg-[#0c1324] opacity-60'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white">
                        {m.rewards.badgeName}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {earned ? 'Unlocked' : `Complete ${m.title}`}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  Progress is automatically saved locally.
                </span>
                <button
                  type="button"
                  onClick={onResetProgress}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-700/50 text-rose-300 hover:text-white text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Progress
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  graphicsQuality: GraphicsQuality;
  weatherMode: WeatherMode;
  freeLook: boolean;
  sensitivity: number;
  onChangeQuality: (quality: GraphicsQuality) => void;
  onChangeWeather: (mode: WeatherMode) => void;
  onToggleFreeLook: () => void;
  onChangeSensitivity: (val: number) => void;
  onResetCamera: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: {
  id: GraphicsQuality;
  label: string;
  spec: string;
}[] = [
  { id: 'low', label: 'Low', spec: 'Battery Saver · Soft Shadows Off · 240m View' },
  { id: 'medium', label: 'Medium', spec: 'Mobile Balanced · 1024px Shadows · 360m View' },
  { id: 'high', label: 'High', spec: 'Sharp Detail · 1536px Shadows · Headlights & Rain' },
  { id: 'ultra', label: 'Ultra', spec: 'Max Fidelity · 2048px Shadows · Full Reflections' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  graphicsQuality,
  weatherMode,
  freeLook,
  sensitivity,
  onChangeQuality,
  onChangeWeather,
  onToggleFreeLook,
  onChangeSensitivity,
  onResetCamera,
  onClose,
}) => {
  const deviceRec = detectRecommendedGraphics();
  const isUsingRecommended = graphicsQuality === deviceRec.recommended;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-700 bg-[#0a1120] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Graphics, Weather & Camera
              </h2>
              <p className="text-xs text-slate-400">
                Tune visual fidelity, dynamic weather, and 360° camera controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Graphics Quality Presets */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <Sparkles className="w-3.5 h-3.5" /> Graphics Quality Preset
              </div>
              <button
                type="button"
                disabled={isUsingRecommended}
                onClick={() => onChangeQuality(deviceRec.recommended)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  isUsingRecommended
                    ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 cursor-default'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer'
                }`}
              >
                {isUsingRecommended
                  ? `Recommended Active (${deviceRec.recommended.toUpperCase()})`
                  : `Auto-Detect: Apply ${deviceRec.recommended.toUpperCase()}`}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Hardware check: <span className="text-slate-200">{deviceRec.reason}</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {QUALITY_OPTIONS.map((opt) => {
                const active = graphicsQuality === opt.id;
                const recommended = deviceRec.recommended === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeQuality(opt.id)}
                    className={`rounded-xl border p-3 text-left transition cursor-pointer flex flex-col justify-between ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-[#0f182d] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="font-display text-sm font-bold flex items-center justify-between gap-1">
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                      </div>
                      {recommended && (
                        <div className="mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-emerald-400/20 text-emerald-300 border border-emerald-400/35">
                          Recommended
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                      {opt.spec}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Dynamic Weather */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <CloudRain className="w-3.5 h-3.5" /> City Weather
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'auto', label: 'Auto Cycle', icon: Sparkles },
                  { id: 'clear', label: 'Clear Sky', icon: Sun },
                  { id: 'rain', label: 'Rain & Puddles', icon: CloudRain },
                  { id: 'snow', label: 'Snowfall', icon: Snowflake },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = weatherMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeWeather(item.id)}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-[#0f182d] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 text-cyan-400" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 360 Camera Controls */}
          <section className="space-y-3 rounded-xl border border-slate-800 bg-[#0f182d] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-cyan-400" /> Free-Look Camera Mode
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Hold full manual orbit angle while walking or driving (Shortcut: V)
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleFreeLook}
                className={`px-3.5 py-1.5 rounded-lg font-display text-xs font-bold cursor-pointer ${
                  freeLook
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {freeLook ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Camera Look Sensitivity</span>
                <span className="font-mono-num text-cyan-300 font-bold">
                  {sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={sensitivity}
                onChange={(e) => onChangeSensitivity(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Drag right pad or screen to orbit 360°, pinch or scroll wheel to zoom.
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold shrink-0 cursor-pointer"
              >
                Reset Camera
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

