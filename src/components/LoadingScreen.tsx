import React, { useEffect, useState } from 'react';
import { OPTIMUM_LOGO_URL, OPTIMUM_MASCOT_URL } from '../data/gameData';

interface LoadingScreenProps {
  onStart: () => void;
  completedCount: number;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  onStart,
  completedCount,
}) => {
  const [progress, setProgress] = useState(18);

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setProgress(54), 180),
      window.setTimeout(() => setProgress(86), 360),
      window.setTimeout(() => setProgress(100), 540),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const ready = progress >= 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14] text-slate-100 p-4 sm:p-6">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-[#0b1222] p-5 sm:p-8 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left: Official Optimum Mascot & Logo Lockup */}
        <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl bg-[#070b16] border border-slate-800/80 p-5 relative overflow-hidden">
          <img
            src={OPTIMUM_LOGO_URL}
            alt="Optimum Official Logo"
            referrerPolicy="no-referrer"
            className="w-24 h-16 object-contain mb-3"
          />
          <img
            src={OPTIMUM_MASCOT_URL}
            alt="Optimum Official Mascot"
            referrerPolicy="no-referrer"
            className="w-40 h-40 sm:w-48 sm:h-48 object-contain rounded-xl"
          />
          <div className="mt-3 text-xs text-slate-400 tracking-wide">
            Official Optimum Character & Brand
          </div>
        </div>

        {/* Right: Game Intro & Launch */}
        <div className="md:col-span-7 flex flex-col justify-between space-y-5">
          <div>
            <div className="text-xs font-medium text-cyan-400 tracking-wider uppercase mb-1">
              3D Open-World Mobile Action
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight leading-tight">
              Optimum GTA World
            </h1>
            <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
              Explore a 3D futuristic metropolis across RLNC District, mump2p
              Highway, DeRAM Memory Center, DeROM Data Archive, and the Memory
              Layer Central Hub. Drive street cars and Aero-Bikes, complete all
              five district missions, and activate Optimum Headquarters.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-[#11192e] border border-slate-800 py-2.5 px-2">
              <div className="font-mono-num text-lg font-bold text-cyan-400">5</div>
              <div className="text-[11px] text-slate-400">Story Missions</div>
            </div>
            <div className="rounded-lg bg-[#11192e] border border-slate-800 py-2.5 px-2">
              <div className="font-mono-num text-lg font-bold text-amber-400">4</div>
              <div className="text-[11px] text-slate-400">Cars & Bikes</div>
            </div>
            <div className="rounded-lg bg-[#11192e] border border-slate-800 py-2.5 px-2">
              <div className="font-mono-num text-lg font-bold text-lime-400">
                {completedCount}/5
              </div>
              <div className="text-[11px] text-slate-400">Completed</div>
            </div>
          </div>

          {/* Controls hint */}
          <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
            <span>Touch: Left Joystick + Right Actions</span>
            <span aria-hidden="true">·</span>
            <span>Keyboard: WASD / Shift / Space / F</span>
          </div>

          {/* Loading progress or Enter City CTA */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span>{ready ? 'Metropolis Ready' : 'Streaming 3D Districts...'}</span>
              <span className="font-mono-num text-cyan-400">{progress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden mb-4">
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>

            <button
              type="button"
              onClick={onStart}
              disabled={!ready}
              className="w-full py-3.5 px-6 rounded-xl font-display text-base font-bold tracking-wide text-slate-950 bg-cyan-400 hover:bg-cyan-300 active:scale-[0.99] transition cursor-pointer disabled:opacity-50"
            >
              {ready ? 'Enter Optimum City' : 'Loading 3D Engine...'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
