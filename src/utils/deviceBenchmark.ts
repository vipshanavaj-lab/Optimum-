import { GraphicsQuality } from '../types/game';

export interface DeviceRecommendation {
  recommended: GraphicsQuality;
  reason: string;
  isMobile: boolean;
  isSoftwareGl: boolean;
}

let cachedRecommendation: DeviceRecommendation | null = null;

export function detectRecommendedGraphics(): DeviceRecommendation {
  if (cachedRecommendation) return cachedRecommendation;

  let isSoftwareGl = false;
  let gpuName = '';

  if (typeof document !== 'undefined') {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) {
        isSoftwareGl = true;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        gpuName = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
      }
    } catch {
      isSoftwareGl = false;
    }
  }

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const ua = nav?.userAgent ?? '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = nav?.hardwareConcurrency ?? 4;
  const mem = (nav as (Navigator & { deviceMemory?: number }) | undefined)?.deviceMemory ?? 4;

  let recommended: GraphicsQuality = 'high';
  let reason = 'Balanced fidelity for modern hardware';

  if (isSoftwareGl || cores <= 2 || mem <= 2) {
    recommended = 'low';
    reason = isSoftwareGl
      ? 'Software WebGL detected — battery & frame-rate priority'
      : `Entry device (${cores} cores / ${mem}GB RAM) — smooth frame-rate priority`;
  } else if (
    isMobile &&
    (cores <= 4 || mem <= 4 || /Mali-G5|Mali-T|Adreno \(TM\) [345]/i.test(gpuName))
  ) {
    recommended = 'medium';
    reason = 'Android mid-range profile — crisp 1024px shadows & smooth FPS';
  } else if (
    !isMobile &&
    cores >= 8 &&
    mem >= 8 &&
    /RTX|GTX|Radeon RX|Apple M|Arc|Intel Iris Xe/i.test(gpuName)
  ) {
    recommended = 'ultra';
    reason = 'High-performance GPU detected — full 2048px shadows & reflections';
  } else if (isMobile) {
    recommended = 'high';
    reason = 'Flagship mobile profile — sharp shadows, headlights & rain FX';
  }

  cachedRecommendation = {
    recommended,
    reason,
    isMobile,
    isSoftwareGl,
  };
  return cachedRecommendation;
}
