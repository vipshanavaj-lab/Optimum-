import * as THREE from 'three';
import {
  OPTIMUM_LOGO_URL,
  OPTIMUM_MASCOT_URL,
  PROMO_PHOTO_URLS,
  PromoPhotoKey,
} from '../data/gameData';

export type TechBillboardKey =
  | 'optimum'
  | 'rlnc'
  | 'mump2p'
  | 'deram'
  | 'derom'
  | 'memory_layer';

export interface TextureLibrary {
  optimumLogoMap: THREE.Texture;
  visorFaceMap: THREE.Texture;
  asphaltMap: THREE.Texture;
  asphaltNormalMap: THREE.Texture;
  asphaltRoughnessMap: THREE.Texture;
  sidewalkMap: THREE.Texture;
  sidewalkNormalMap: THREE.Texture;
  grassMap: THREE.Texture;
  buildingWindowMap: THREE.Texture;
  buildingEmissiveMap: THREE.Texture;
  buildingNormalMap: THREE.Texture;
  buildingRoughnessMap: THREE.Texture;
  shopfrontMap: THREE.Texture;
  contactShadowMap: THREE.Texture;
  adSheenMap: THREE.Texture;
  puddleAlphaMap: THREE.Texture;
  snowFlakeMap: THREE.Texture;
  billboardTextures: Map<string, THREE.Texture>;
  verticalAdTextures: Map<string, THREE.Texture>;
  streetAdTextures: Map<string, THREE.Texture>;
  shopAdTextures: Map<string, THREE.Texture>;
  techNameTextures: Map<TechBillboardKey, THREE.Texture>;
  billboardAspects: Map<string, number>;
  dispose: () => void;
}

type AssetKey = PromoPhotoKey | 'logo' | 'mascot';

const ASSET_ASPECTS: Record<AssetKey, number> = {
  kentLin: 514 / 647,
  murielMedard: 478 / 654,
  flash: 537 / 664,
  cryptosundayz: 664 / 808,
  theBlackBoy: 564 / 661,
  shariaronchain: 590 / 653,
  aqccapital: 547 / 561,
  tgogayi: 577 / 603,
  pixelPortrait: 1080 / 1065,
  navySuitPortrait: 1080 / 1120,
  mascot: 387 / 437,
  logo: 794 / 993,
};

/**
 * Draws the exact Optimum pinched-oval / peanut infinity symbol onto a 2D canvas.
 */
export function drawOptimumSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  strokeStyle: string,
  lineWidth: number,
  glowColor?: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = lineWidth * 1.4;
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const rx = width * 0.5;
  const ry = height * 0.5;
  const waist = ry * 0.62;

  ctx.beginPath();
  ctx.moveTo(0, -waist);
  ctx.bezierCurveTo(rx * 0.36, -waist, rx * 0.44, -ry, rx * 0.68, -ry);
  ctx.bezierCurveTo(rx * 0.96, -ry, rx, -ry * 0.45, rx, 0);
  ctx.bezierCurveTo(rx, ry * 0.45, rx * 0.96, ry, rx * 0.68, ry);
  ctx.bezierCurveTo(rx * 0.44, ry, rx * 0.36, waist, 0, waist);
  ctx.bezierCurveTo(-rx * 0.36, waist, -rx * 0.44, ry, -rx * 0.68, ry);
  ctx.bezierCurveTo(-rx * 0.96, ry, -rx, ry * 0.45, -rx, 0);
  ctx.bezierCurveTo(-rx, -ry * 0.45, -rx * 0.96, -ry, -rx * 0.68, -ry);
  ctx.bezierCurveTo(-rx * 0.44, -ry, -rx * 0.36, -waist, 0, -waist);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/**
 * Builds a true 3D extruded Optimum pinched-oval infinity sculpture geometry.
 */
export function createOptimum3DLogoGeometry(scale = 1, depth = 0.4): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const hole = new THREE.Path();

  const buildPeanutPath = (path: THREE.Path | THREE.Shape, rx: number, ry: number, waistRatio: number) => {
    const w = ry * waistRatio;
    path.moveTo(0, -w);
    path.bezierCurveTo(rx * 0.36, -w, rx * 0.44, -ry, rx * 0.68, -ry);
    path.bezierCurveTo(rx * 0.98, -ry, rx, -ry * 0.45, rx, 0);
    path.bezierCurveTo(rx, ry * 0.45, rx * 0.98, ry, rx * 0.68, ry);
    path.bezierCurveTo(rx * 0.44, ry, rx * 0.36, w, 0, w);
    path.bezierCurveTo(-rx * 0.36, w, -rx * 0.44, ry, -rx * 0.68, ry);
    path.bezierCurveTo(-rx * 0.98, ry, -rx, ry * 0.45, -rx, 0);
    path.bezierCurveTo(-rx, -ry * 0.45, -rx * 0.98, -ry, -rx * 0.68, -ry);
    path.bezierCurveTo(-rx * 0.44, -ry, -rx * 0.36, -w, 0, -w);
  };

  buildPeanutPath(outer, 1.55 * scale, 0.92 * scale, 0.62);
  buildPeanutPath(hole, 1.06 * scale, 0.52 * scale, 0.52);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: depth * scale,
    bevelEnabled: true,
    bevelThickness: 0.12 * scale,
    bevelSize: 0.09 * scale,
    bevelSegments: 4,
    curveSegments: 28,
  });
  geo.center();
  return geo;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawChamferedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number
) {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function drawOriginalLogoPreserved(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  boxW: number,
  boxH: number
) {
  ctx.save();
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const iw = logoImg.naturalWidth;
    const ih = logoImg.naturalHeight;
    const scale = Math.min(boxW / iw, boxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (boxW - dw) * 0.5;
    const dy = y + (boxH - dh) * 0.5;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logoImg, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(x, y, boxW, boxH);
    drawOptimumSymbol(
      ctx,
      x + boxW * 0.5,
      y + boxH * 0.5,
      boxW * 0.7,
      boxH * 0.4,
      '#f8fafc',
      Math.max(4, Math.min(boxW, boxH) * 0.09)
    );
  }
  ctx.restore();
}

function drawOriginalPhotoExact(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  frameBorderColor: string
) {
  // Solid obsidian matte so exact-aspect uncropped photos sit cleanly inside rectangular LED cabinet
  ctx.save();
  ctx.fillStyle = '#070b12';
  ctx.fillRect(x, y, w, h);

  if (img && img.complete && img.naturalWidth > 0) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const innerPad = 4;
    const availW = w - innerPad * 2;
    const availH = h - innerPad * 2;
    const scale = Math.min(availW / iw, availH / ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);
    const dx = Math.round(x + (w - dw) * 0.5);
    const dy = Math.round(y + (h - dh) * 0.5);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);

    // Subtle crisp border around the exact rectangular photo boundary (no overlay on image)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx - 1, dy - 1, dw + 2, dh + 2);
  }

  ctx.strokeStyle = frameBorderColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function fitTextLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left'
) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const createdTextures: THREE.Texture[] = [];

  const register = <T extends THREE.Texture>(tex: T, isSRGB = true): T => {
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    createdTextures.push(tex);
    return tex;
  };

  const loadedImages = new Map<AssetKey, HTMLImageElement>();
  const assetDrawSubscribers = new Map<AssetKey, Array<() => void>>();

  const loadAssetImage = (key: AssetKey, url: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImages.set(key, img);
      const subs = assetDrawSubscribers.get(key);
      if (subs) subs.forEach((fn) => fn());
    };
    img.src = url;
  };

  loadAssetImage('logo', OPTIMUM_LOGO_URL);
  loadAssetImage('mascot', OPTIMUM_MASCOT_URL);
  (Object.keys(PROMO_PHOTO_URLS) as PromoPhotoKey[]).forEach((k) => {
    loadAssetImage(k, PROMO_PHOTO_URLS[k]);
  });

  const subscribeDraw = (keys: AssetKey[], drawFn: () => void) => {
    drawFn();
    keys.forEach((k) => {
      const list = assetDrawSubscribers.get(k) ?? [];
      list.push(drawFn);
      assetDrawSubscribers.set(k, list);
    });
  };

  // Official Optimum Logo Texture (exact 4:5 proportion matching 794x993 asset)
  const logoCanvas = document.createElement('canvas');
  logoCanvas.width = 512;
  logoCanvas.height = 640;
  const lCtx = logoCanvas.getContext('2d')!;
  const optimumLogoMap = register(new THREE.CanvasTexture(logoCanvas), true);
  subscribeDraw(['logo'], () => {
    const img = loadedImages.get('logo');
    if (img && img.complete && img.naturalWidth > 0) {
      lCtx.fillStyle = '#1b2230';
      lCtx.fillRect(0, 0, 512, 640);
      drawOriginalLogoPreserved(lCtx, img, 0, 0, 512, 640);
    } else {
      lCtx.fillStyle = '#1b2230';
      lCtx.fillRect(0, 0, 512, 640);
      drawOptimumSymbol(lCtx, 256, 320, 320, 175, '#e2e8f0', 44, 'rgba(255,255,255,0.45)');
    }
    optimumLogoMap.needsUpdate = true;
  });

  // Mascot Visor Texture
  const visorCanvas = document.createElement('canvas');
  visorCanvas.width = 512;
  visorCanvas.height = 256;
  const vCtx = visorCanvas.getContext('2d')!;
  const vGrad = vCtx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, '#eef0ff');
  vGrad.addColorStop(0.55, '#dadfff');
  vGrad.addColorStop(1, '#bcc4f5');
  vCtx.fillStyle = vGrad;
  vCtx.fillRect(0, 0, 512, 256);
  vCtx.fillStyle = 'rgba(255,255,255,0.45)';
  vCtx.fillRect(28, 18, 456, 36);
  drawOptimumSymbol(vCtx, 256, 130, 210, 110, '#11131a', 26);
  const visorFaceMap = register(new THREE.CanvasTexture(visorCanvas), true);

  // High-detail Road Asphalt Albedo + Normal + Roughness PBR Maps
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#171d28';
  rCtx.fillRect(0, 0, 512, 512);

  const roadNormCanvas = document.createElement('canvas');
  roadNormCanvas.width = 256;
  roadNormCanvas.height = 256;
  const rnCtx = roadNormCanvas.getContext('2d')!;
  rnCtx.fillStyle = 'rgb(128,128,255)';
  rnCtx.fillRect(0, 0, 256, 256);

  const roadRoughCanvas = document.createElement('canvas');
  roadRoughCanvas.width = 256;
  roadRoughCanvas.height = 256;
  const rrCtx = roadRoughCanvas.getContext('2d')!;
  rrCtx.fillStyle = 'rgb(208,208,208)';
  rrCtx.fillRect(0, 0, 256, 256);

  // Fine mineral aggregate speckle & micro-bump
  for (let i = 0; i < 16000; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const shade = 16 + Math.floor(Math.random() * 34);
    rCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 11})`;
    rCtx.fillRect(px, py, 2, 2);

    const nx = 112 + Math.floor(Math.random() * 32);
    const ny = 112 + Math.floor(Math.random() * 32);
    rnCtx.fillStyle = `rgb(${nx},${ny},255)`;
    rnCtx.fillRect(px * 0.5, py * 0.5, 2, 2);

    const rv = 175 + Math.floor(Math.random() * 75);
    rrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rrCtx.fillRect(px * 0.5, py * 0.5, 2, 2);
  }
  // Subtle wheel-polished tire tracks (smoother roughness & darker albedo)
  rCtx.fillStyle = 'rgba(7,11,18,0.28)';
  rCtx.fillRect(62, 0, 74, 512);
  rCtx.fillRect(376, 0, 74, 512);
  rrCtx.fillStyle = 'rgba(130,130,130,0.45)';
  rrCtx.fillRect(31, 0, 37, 256);
  rrCtx.fillRect(188, 0, 37, 256);
  rCtx.fillStyle = 'rgba(148,163,184,0.06)';
  rCtx.fillRect(252, 0, 8, 512);

  const asphaltMap = register(new THREE.CanvasTexture(roadCanvas), true);
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(42, 42);

  const asphaltNormalMap = register(new THREE.CanvasTexture(roadNormCanvas), false);
  asphaltNormalMap.wrapS = THREE.RepeatWrapping;
  asphaltNormalMap.wrapT = THREE.RepeatWrapping;
  asphaltNormalMap.repeat.set(42, 42);

  const asphaltRoughnessMap = register(new THREE.CanvasTexture(roadRoughCanvas), false);
  asphaltRoughnessMap.wrapS = THREE.RepeatWrapping;
  asphaltRoughnessMap.wrapT = THREE.RepeatWrapping;
  asphaltRoughnessMap.repeat.set(42, 42);

  // Concrete Sidewalk Pavers + Grout Normal Map
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 256;
  sideCanvas.height = 256;
  const sCtx = sideCanvas.getContext('2d')!;
  sCtx.fillStyle = '#263042';
  sCtx.fillRect(0, 0, 256, 256);

  const sideNormCanvas = document.createElement('canvas');
  sideNormCanvas.width = 256;
  sideNormCanvas.height = 256;
  const snNormCtx = sideNormCanvas.getContext('2d')!;
  snNormCtx.fillStyle = 'rgb(128,128,255)';
  snNormCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const tone = 62 + ((x + y) % 64 === 0 ? 12 : ((x * 3 + y) % 32 === 0 ? 5 : 0));
      sCtx.fillStyle = `rgb(${tone},${tone + 10},${tone + 24})`;
      sCtx.fillRect(x + 2, y + 2, 28, 28);
      sCtx.fillStyle = 'rgba(255,255,255,0.08)';
      sCtx.fillRect(x + 2, y + 2, 28, 2);
      sCtx.fillRect(x + 2, y + 2, 2, 28);

      // Grout normal bevels
      snNormCtx.fillStyle = 'rgb(128,96,255)';
      snNormCtx.fillRect(x, y, 32, 2);
      snNormCtx.fillStyle = 'rgb(96,128,255)';
      snNormCtx.fillRect(x, y, 2, 32);
    }
  }
  const sidewalkMap = register(new THREE.CanvasTexture(sideCanvas), true);
  sidewalkMap.wrapS = THREE.RepeatWrapping;
  sidewalkMap.wrapT = THREE.RepeatWrapping;
  sidewalkMap.repeat.set(8, 8);

  const sidewalkNormalMap = register(new THREE.CanvasTexture(sideNormCanvas), false);
  sidewalkNormalMap.wrapS = THREE.RepeatWrapping;
  sidewalkNormalMap.wrapT = THREE.RepeatWrapping;
  sidewalkNormalMap.repeat.set(8, 8);

  // Park Grass
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#1b4d32';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    gCtx.fillStyle = i % 2 === 0 ? '#246844' : '#143c27';
    gCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const grassMap = register(new THREE.CanvasTexture(grassCanvas), true);
  grassMap.wrapS = THREE.RepeatWrapping;
  grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(4, 4);

  // Curtain-Wall Building Windows + Architectural Normal & Roughness Maps
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 512;
  winCanvas.height = 512;
  const wCtx = winCanvas.getContext('2d')!;
  const emCanvas = document.createElement('canvas');
  emCanvas.width = 512;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;
  const winNormCanvas = document.createElement('canvas');
  winNormCanvas.width = 512;
  winNormCanvas.height = 512;
  const wnCtx = winNormCanvas.getContext('2d')!;
  const winRoughCanvas = document.createElement('canvas');
  winRoughCanvas.width = 512;
  winRoughCanvas.height = 512;
  const wrCtx = winRoughCanvas.getContext('2d')!;

  wCtx.fillStyle = '#0e1627';
  wCtx.fillRect(0, 0, 512, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);
  wnCtx.fillStyle = 'rgb(128,128,255)';
  wnCtx.fillRect(0, 0, 512, 512);
  // Mullions/spandrels are matte metallic (higher roughness ~0.62)
  wrCtx.fillStyle = 'rgb(158,158,158)';
  wrCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 16; row++) {
    wCtx.fillStyle = '#25334a';
    wCtx.fillRect(0, row * 32, 512, 7);
    wCtx.fillStyle = '#3b4f6e';
    wCtx.fillRect(0, row * 32, 512, 2);
    // Raised spandrel ridge normal
    wnCtx.fillStyle = 'rgb(128,168,255)';
    wnCtx.fillRect(0, row * 32, 512, 2);
    wnCtx.fillStyle = 'rgb(128,88,255)';
    wnCtx.fillRect(0, row * 32 + 5, 512, 2);

    for (let col = 0; col < 12; col++) {
      const x = col * 42 + 5;
      const y = row * 32 + 8;
      const w = 34;
      const h = 21;
      const lit = (row * 7 + col * 13) % 5 !== 0;
      const grad = wCtx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, lit ? '#7aa8d6' : '#1b2b44');
      grad.addColorStop(0.55, lit ? '#3d638c' : '#132033');
      grad.addColorStop(1, lit ? '#243c59' : '#0f1827');
      wCtx.fillStyle = grad;
      wCtx.fillRect(x, y, w, h);

      // Interior curtain blind lines for architectural depth
      wCtx.fillStyle = 'rgba(15,23,42,0.28)';
      wCtx.fillRect(x + 1, y + 3, w - 2, 2);
      wCtx.fillStyle = 'rgba(255,255,255,0.16)';
      wCtx.fillRect(x + 2, y + 2, 7, h - 4);
      wCtx.fillRect(x + 11, y + 4, 3, h - 8);

      // Vertical mullion bevel normal & glossy glass roughness (~0.11)
      wnCtx.fillStyle = 'rgb(96,128,255)';
      wnCtx.fillRect(x, y, 2, h);
      wnCtx.fillStyle = 'rgb(160,128,255)';
      wnCtx.fillRect(x + w - 2, y, 2, h);
      wrCtx.fillStyle = 'rgb(28,28,28)';
      wrCtx.fillRect(x, y, w, h);

      if (lit) {
        const warm = (row + col) % 4 === 0;
        const cool = (row * 3 + col) % 7 === 0;
        eCtx.fillStyle = warm ? '#fde68a' : cool ? '#bae6fd' : '#7dd3fc';
        eCtx.fillRect(x + 3, y + 3, w - 6, h - 6);
      }
    }
  }
  const buildingWindowMap = register(new THREE.CanvasTexture(winCanvas), true);
  buildingWindowMap.wrapS = THREE.RepeatWrapping;
  buildingWindowMap.wrapT = THREE.RepeatWrapping;
  const buildingEmissiveMap = register(new THREE.CanvasTexture(emCanvas), true);
  buildingEmissiveMap.wrapS = THREE.RepeatWrapping;
  buildingEmissiveMap.wrapT = THREE.RepeatWrapping;
  const buildingNormalMap = register(new THREE.CanvasTexture(winNormCanvas), false);
  buildingNormalMap.wrapS = THREE.RepeatWrapping;
  buildingNormalMap.wrapT = THREE.RepeatWrapping;
  const buildingRoughnessMap = register(new THREE.CanvasTexture(winRoughCanvas), false);
  buildingRoughnessMap.wrapS = THREE.RepeatWrapping;
  buildingRoughnessMap.wrapT = THREE.RepeatWrapping;

  // Shopfront Glass
  const shopCanvas = document.createElement('canvas');
  shopCanvas.width = 512;
  shopCanvas.height = 128;
  const shfCtx = shopCanvas.getContext('2d')!;
  shfCtx.fillStyle = '#0f172a';
  shfCtx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 4; i++) {
    const sx = i * 128 + 10;
    const g = shfCtx.createLinearGradient(sx, 14, sx, 114);
    g.addColorStop(0, '#38bdf8');
    g.addColorStop(0.5, '#0284c7');
    g.addColorStop(1, '#0c4a6e');
    shfCtx.fillStyle = g;
    shfCtx.fillRect(sx, 14, 108, 100);
    shfCtx.fillStyle = 'rgba(255,255,255,0.22)';
    shfCtx.fillRect(sx + 8, 22, 22, 84);
  }
  const shopfrontMap = register(new THREE.CanvasTexture(shopCanvas), true);

  // Soft Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const rad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  rad.addColorStop(0, 'rgba(0,0,0,0.68)');
  rad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = rad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = register(new THREE.CanvasTexture(shCanvas), true);

  // Animated LED Light-Sweep Sheen
  const sheenCanvas = document.createElement('canvas');
  sheenCanvas.width = 256;
  sheenCanvas.height = 64;
  const snCtx = sheenCanvas.getContext('2d')!;
  const snGrad = snCtx.createLinearGradient(0, 0, 256, 0);
  snGrad.addColorStop(0, 'rgba(34,211,238,0)');
  snGrad.addColorStop(0.35, 'rgba(56,189,248,0.14)');
  snGrad.addColorStop(0.5, 'rgba(255,255,255,0.34)');
  snGrad.addColorStop(0.65, 'rgba(168,85,247,0.14)');
  snGrad.addColorStop(1, 'rgba(168,85,247,0)');
  snCtx.fillStyle = snGrad;
  snCtx.fillRect(0, 0, 256, 64);
  const adSheenMap = register(new THREE.CanvasTexture(sheenCanvas), true);

  // Organic Puddle Silhouette Alpha Mask (linear space)
  const puddleCanvas = document.createElement('canvas');
  puddleCanvas.width = 256;
  puddleCanvas.height = 256;
  const pCtx = puddleCanvas.getContext('2d')!;
  pCtx.fillStyle = '#000000';
  pCtx.fillRect(0, 0, 256, 256);
  const lobes: Array<[number, number, number]> = [
    [128, 128, 86],
    [156, 114, 58],
    [98, 144, 60],
    [146, 154, 52],
    [104, 106, 48],
  ];
  lobes.forEach(([lx, ly, lr]) => {
    const pg = pCtx.createRadialGradient(lx, ly, lr * 0.25, lx, ly, lr);
    pg.addColorStop(0, 'rgba(255,255,255,0.95)');
    pg.addColorStop(0.68, 'rgba(235,235,235,0.72)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    pCtx.globalCompositeOperation = 'lighter';
    pCtx.fillStyle = pg;
    pCtx.beginPath();
    pCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    pCtx.fill();
  });
  pCtx.globalCompositeOperation = 'source-over';
  const puddleAlphaMap = register(new THREE.CanvasTexture(puddleCanvas), false);

  // Soft Glowing Snowflake Particle Sprite
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 64;
  flakeCanvas.height = 64;
  const fCtx = flakeCanvas.getContext('2d')!;
  const fg = fCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  fg.addColorStop(0, 'rgba(255,255,255,1)');
  fg.addColorStop(0.45, 'rgba(226,242,255,0.85)');
  fg.addColorStop(1, 'rgba(226,242,255,0)');
  fCtx.fillStyle = fg;
  fCtx.fillRect(0, 0, 64, 64);
  const snowFlakeMap = register(new THREE.CanvasTexture(flakeCanvas), true);

  // =========================================================================
  // PURE ORIGINAL PHOTO BILLBOARDS — ZERO EXTRA LABELS OR NAMEPLATES
  // =========================================================================
  const billboardTextures = new Map<string, THREE.Texture>();
  const verticalAdTextures = new Map<string, THREE.Texture>();
  const streetAdTextures = new Map<string, THREE.Texture>();
  const shopAdTextures = new Map<string, THREE.Texture>();
  const billboardAspects = new Map<string, number>();

  const registerPurePhoto = (
    targetMap: Map<string, THREE.Texture>,
    key: string,
    photo: AssetKey
  ) => {
    const aspect = ASSET_ASPECTS[photo] ?? 1;
    billboardAspects.set(key, aspect);

    const initH = 768;
    const initW = Math.max(256, Math.round(initH * aspect));
    const c = document.createElement('canvas');
    c.width = initW;
    c.height = initH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = photo === 'logo' ? '#1c222d' : '#0b101b';
    ctx.fillRect(0, 0, c.width, c.height);

    const tex = register(new THREE.CanvasTexture(c), true);
    targetMap.set(key, tex);

    subscribeDraw([photo], () => {
      const img = loadedImages.get(photo);
      if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.max(64, Math.round(img.naturalWidth * scale));
        c.height = Math.max(64, Math.round(img.naturalHeight * scale));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        tex.needsUpdate = true;
      }
    });
  };

  // Building wall billboards
  registerPurePhoto(billboardTextures, 'optimum_hq', 'kentLin');
  registerPurePhoto(billboardTextures, 'optimum_hq_2', 'mascot');
  registerPurePhoto(billboardTextures, 'rlnc', 'shariaronchain');
  registerPurePhoto(billboardTextures, 'rlnc_2', 'theBlackBoy');
  registerPurePhoto(billboardTextures, 'mump2p', 'cryptosundayz');
  registerPurePhoto(billboardTextures, 'mump2p_2', 'tgogayi');
  registerPurePhoto(billboardTextures, 'deram', 'murielMedard');
  registerPurePhoto(billboardTextures, 'deram_2', 'kentLin');
  registerPurePhoto(billboardTextures, 'derom', 'flash');
  registerPurePhoto(billboardTextures, 'derom_2', 'shariaronchain');
  registerPurePhoto(billboardTextures, 'memory_layer', 'aqccapital');
  registerPurePhoto(billboardTextures, 'memory_layer_2', 'navySuitPortrait');

  // Rooftop & gantry billboards
  registerPurePhoto(billboardTextures, 'wide_optimum_hq', 'kentLin');
  registerPurePhoto(billboardTextures, 'wide_optimum_hq_2', 'mascot');
  registerPurePhoto(billboardTextures, 'wide_rlnc', 'shariaronchain');
  registerPurePhoto(billboardTextures, 'wide_mump2p', 'cryptosundayz');
  registerPurePhoto(billboardTextures, 'wide_mump2p_2', 'tgogayi');
  registerPurePhoto(billboardTextures, 'wide_deram', 'murielMedard');
  registerPurePhoto(billboardTextures, 'wide_deram_2', 'kentLin');
  registerPurePhoto(billboardTextures, 'wide_derom', 'flash');
  registerPurePhoto(billboardTextures, 'wide_memory_layer', 'aqccapital');
  registerPurePhoto(billboardTextures, 'wide_memory_layer_2', 'navySuitPortrait');

  // Vertical skyscraper wall billboards
  registerPurePhoto(verticalAdTextures, 'vert_optimum', 'mascot');
  registerPurePhoto(verticalAdTextures, 'vert_rlnc', 'theBlackBoy');
  registerPurePhoto(verticalAdTextures, 'vert_mump2p', 'cryptosundayz');
  registerPurePhoto(verticalAdTextures, 'vert_deram', 'murielMedard');
  registerPurePhoto(verticalAdTextures, 'vert_derom', 'flash');
  registerPurePhoto(verticalAdTextures, 'vert_memory_layer', 'aqccapital');

  // Lower podium billboards
  registerPurePhoto(shopAdTextures, 'shop_optimum', 'mascot');
  registerPurePhoto(shopAdTextures, 'shop_rlnc', 'theBlackBoy');
  registerPurePhoto(shopAdTextures, 'shop_mump2p', 'tgogayi');
  registerPurePhoto(shopAdTextures, 'shop_deram', 'kentLin');
  registerPurePhoto(shopAdTextures, 'shop_derom', 'flash');
  registerPurePhoto(shopAdTextures, 'shop_memory_layer', 'pixelPortrait');

  // Official OPTIMUM Logo Citywide Advertising Network (exact uncropped 794x993 asset)
  registerPurePhoto(billboardTextures, 'optimum_logo_led', 'logo');
  registerPurePhoto(streetAdTextures, 'optimum_kiosk', 'logo');
  registerPurePhoto(shopAdTextures, 'shop_optimum_logo', 'logo');

  // Optimum Academy & Campus Blank-Wall Reference Banners (exact original images preserved)
  registerPurePhoto(billboardTextures, 'academy_muriel', 'murielMedard');
  registerPurePhoto(billboardTextures, 'academy_navy_man', 'navySuitPortrait');
  registerPurePhoto(billboardTextures, 'academy_anime', 'theBlackBoy');
  registerPurePhoto(billboardTextures, 'academy_logo', 'logo');
  registerPurePhoto(billboardTextures, 'academy_kent', 'kentLin');
  registerPurePhoto(billboardTextures, 'academy_flash', 'flash');

  // =========================================================================
  // SIX DEDICATED FUTURISTIC TECHNOLOGY NAME BILLBOARDS (NO PHOTOGRAPHS)
  // =========================================================================
  const techNameTextures = new Map<TechBillboardKey, THREE.Texture>();
  const techRedrawCallbacks: Array<() => void> = [];

  const registerTechBillboard = (
    key: TechBillboardKey,
    drawDesign: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ) => {
    const w = 1280;
    const h = 448;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const tex = register(new THREE.CanvasTexture(canvas), true);
    techNameTextures.set(key, tex);

    const render = () => {
      ctx.clearRect(0, 0, w, h);
      drawDesign(ctx, w, h);
      tex.needsUpdate = true;
    };
    render();
    techRedrawCallbacks.push(render);
  };

  const drawTechCornerBrackets = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    color: string,
    pad = 22,
    len = 34
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1],
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + sx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * len);
      ctx.stroke();
    });
    ctx.restore();
  };

  // 1. OPTIMUM — Deep Cobalt Horizon + Neon Frame Grid + Giant Bold Wordmark
  registerTechBillboard('optimum', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#040b1c');
    bg.addColorStop(0.5, '#071c3d');
    bg.addColorStop(1, '#0d1130');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Architectural perspective grid lines
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.5;
    for (let gx = 0; gx <= w; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy <= h; gy += 56) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
    ctx.restore();

    const halo = ctx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, 520);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    halo.addColorStop(0.55, 'rgba(168, 85, 247, 0.15)');
    halo.addColorStop(1, 'rgba(4, 11, 28, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    // Top & bottom neon horizon rails
    const topGrad = ctx.createLinearGradient(110, 0, w - 110, 0);
    topGrad.addColorStop(0, '#38bdf8');
    topGrad.addColorStop(0.5, '#e0f2fe');
    topGrad.addColorStop(1, '#a855f7');
    ctx.fillStyle = topGrad;
    ctx.fillRect(110, 62, w - 220, 6);
    ctx.fillRect(110, h - 68, w - 220, 6);

    ctx.save();
    ctx.font = '700 214px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 38;
    const textGrad = ctx.createLinearGradient(0, 95, 0, 355);
    textGrad.addColorStop(0, '#ffffff');
    textGrad.addColorStop(0.68, '#e0f2fe');
    textGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = textGrad;
    ctx.fillText('OPTIMUM', w * 0.5, h * 0.515, 1120);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.strokeText('OPTIMUM', w * 0.5, h * 0.515, 1120);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#38bdf8');
  });

  // 2. RLNC — Midnight Cyan Parity Lattice + Ultra-Bold Center Wordmark
  registerTechBillboard('rlnc', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#04121d');
    bg.addColorStop(0.55, '#08253a');
    bg.addColorStop(1, '#120d31');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Triangular coding lattice lines on left & right wings
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
    ctx.lineWidth = 2.4;
    const leftPts: Array<[number, number]> = [
      [60, 82],
      [195, 62],
      [252, 220],
      [108, 248],
      [74, 370],
      [226, 384],
    ];
    const rightPts: Array<[number, number]> = [
      [w - 64, 82],
      [w - 200, 66],
      [w - 252, 224],
      [w - 110, 252],
      [w - 76, 370],
      [w - 228, 384],
    ];
    [leftPts, rightPts].forEach((pts) => {
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.stroke();
        }
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(pts[i][0], pts[i][1], 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();

    const band = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, 480);
    band.addColorStop(0, 'rgba(34, 211, 238, 0.3)');
    band.addColorStop(1, 'rgba(4, 18, 29, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h);

    // Top & bottom geometric coding rails
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(w * 0.5 - 310, 58, 620, 6);
    ctx.fillRect(w * 0.5 - 310, h - 64, 295, 6);
    ctx.fillStyle = '#8b5cf6';
    ctx.fillRect(w * 0.5 + 15, h - 64, 295, 6);

    ctx.save();
    ctx.font = '700 256px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 40;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('RLNC', w * 0.5, h * 0.52, 820);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.5;
    ctx.strokeText('RLNC', w * 0.5, h * 0.52, 820);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#22d3ee');
  });

  // 3. mump2p — High-Speed Amber-Gold & Cyan Expressway Chevrons + Giant Kinetic Wordmark
  registerTechBillboard('mump2p', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#140b03');
    bg.addColorStop(0.5, '#211406');
    bg.addColorStop(1, '#081a2b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    for (let i = -2; i < 16; i++) {
      const sx = i * 96;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.09)' : 'rgba(34, 211, 238, 0.06)';
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + 44, 0);
      ctx.lineTo(sx - 120, h);
      ctx.lineTo(sx - 164, h);
      ctx.closePath();
      ctx.fill();
    }

    const drawChevron = (x: number, y: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = col;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 44);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x - 24, y + 44);
      ctx.stroke();
    };
    drawChevron(92, h * 0.5, '#f59e0b');
    drawChevron(142, h * 0.5, '#fbbf24');
    drawChevron(w - 144, h * 0.5, '#22d3ee');
    drawChevron(w - 94, h * 0.5, '#f59e0b');
    ctx.restore();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(195, 58, w - 390, 6);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(195, h - 64, w - 390, 6);

    ctx.save();
    ctx.font = '700 220px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 36;
    const grad = ctx.createLinearGradient(0, 96, 0, 354);
    grad.addColorStop(0, '#fffbeb');
    grad.addColorStop(0.65, '#fcd34d');
    grad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = grad;
    ctx.fillText('mump2p', w * 0.5, h * 0.515, 880);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeText('mump2p', w * 0.5, h * 0.515, 880);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#f59e0b');
  });

  // 4. DeRAM — Emerald Silicon Memory Columns + Massive Mint Wordmark
  registerTechBillboard('deram', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#031510');
    bg.addColorStop(0.5, '#062920');
    bg.addColorStop(1, '#041c26');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const drawBars = (startX: number, dir: number) => {
      const heights = [270, 200, 300, 160, 240];
      heights.forEach((bh, idx) => {
        const bx = startX + idx * 24 * dir;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.fillRect(bx, 68, 14, 312);
        const barGrad = ctx.createLinearGradient(0, 380 - bh, 0, 380);
        barGrad.addColorStop(0, '#34d399');
        barGrad.addColorStop(1, '#059669');
        ctx.fillStyle = barGrad;
        ctx.fillRect(bx, 380 - bh, 14, bh);
      });
    };
    drawBars(60, 1);
    drawBars(w - 74, -1);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 28, w * 0.5, h * 0.5, 460);
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.36)');
    glow.addColorStop(1, 'rgba(3, 21, 16, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#10b981';
    ctx.fillRect(230, 58, w - 460, 6);
    ctx.fillRect(230, h - 64, w - 460, 6);

    ctx.save();
    ctx.font = '700 236px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#10b981';
    ctx.shadowBlur = 36;
    const grad = ctx.createLinearGradient(0, 95, 0, 355);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#d1fae5');
    grad.addColorStop(1, '#10b981');
    ctx.fillStyle = grad;
    ctx.fillText('DeRAM', w * 0.5, h * 0.515, 860);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.78)';
    ctx.lineWidth = 3;
    ctx.strokeText('DeRAM', w * 0.5, h * 0.515, 860);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#10b981');
  });

  // 5. DeROM — Ultraviolet Cryptographic Vault Seals + Giant Lavender Typography
  registerTechBillboard('derom', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#110722');
    bg.addColorStop(0.5, '#1f0e3d');
    bg.addColorStop(1, '#0b1533');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const drawSeal = (cx: number, cy: number) => {
      ctx.save();
      [114, 84, 52].forEach((r, idx) => {
        ctx.strokeStyle = idx === 1 ? 'rgba(56, 189, 248, 0.48)' : 'rgba(168, 85, 247, 0.52)';
        ctx.lineWidth = idx === 0 ? 4.5 : 2.5;
        ctx.setLineDash(idx === 1 ? [14, 10] : []);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();
    };
    drawSeal(134, h * 0.5);
    drawSeal(w - 134, h * 0.5);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, 450);
    glow.addColorStop(0, 'rgba(168, 85, 247, 0.38)');
    glow.addColorStop(1, 'rgba(16, 7, 32, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const bar = ctx.createLinearGradient(255, 0, w - 255, 0);
    bar.addColorStop(0, '#a855f7');
    bar.addColorStop(0.5, '#38bdf8');
    bar.addColorStop(1, '#a855f7');
    ctx.fillStyle = bar;
    ctx.fillRect(255, 58, w - 510, 6);
    ctx.fillRect(255, h - 64, w - 510, 7);

    ctx.save();
    ctx.font = '700 236px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 38;
    const grad = ctx.createLinearGradient(0, 95, 0, 355);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#f3e8ff');
    grad.addColorStop(1, '#c084fc');
    ctx.fillStyle = grad;
    ctx.fillText('DeROM', w * 0.5, h * 0.515, 830);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText('DeROM', w * 0.5, h * 0.515, 830);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#a855f7');
  });

  // 6. Memory Layer — Neon Lime & Cyan Distributed Bus Rails + Giant Display Title
  registerTechBillboard('memory_layer', (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#07140d');
    bg.addColorStop(0.5, '#0e2417');
    bg.addColorStop(1, '#071926');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    [54, h - 54].forEach((ry) => {
      ctx.strokeStyle = '#84cc16';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(80, ry);
      ctx.lineTo(w - 80, ry);
      ctx.stroke();

      for (let nx = 140; nx <= w - 140; nx += 140) {
        ctx.fillStyle = '#07130d';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(nx, ry, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    });
    ctx.restore();

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, 510);
    glow.addColorStop(0, 'rgba(132, 204, 22, 0.34)');
    glow.addColorStop(0.7, 'rgba(34, 211, 238, 0.14)');
    glow.addColorStop(1, 'rgba(7, 19, 13, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.font = '700 176px "Chakra Petch", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#84cc16';
    ctx.shadowBlur = 36;
    const grad = ctx.createLinearGradient(0, 105, 0, 345);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#ecfccb');
    grad.addColorStop(1, '#84cc16');
    ctx.fillStyle = grad;
    ctx.fillText('Memory Layer', w * 0.5, h * 0.515, 1140);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(190, 242, 100, 0.78)';
    ctx.lineWidth = 2.8;
    ctx.strokeText('Memory Layer', w * 0.5, h * 0.515, 1140);
    ctx.restore();

    drawTechCornerBrackets(ctx, w, h, '#84cc16');
  });

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      techRedrawCallbacks.forEach((fn) => fn());
    });
  }

  return {
    optimumLogoMap,
    visorFaceMap,
    asphaltMap,
    asphaltNormalMap,
    asphaltRoughnessMap,
    sidewalkMap,
    sidewalkNormalMap,
    grassMap,
    buildingWindowMap,
    buildingEmissiveMap,
    buildingNormalMap,
    buildingRoughnessMap,
    shopfrontMap,
    contactShadowMap,
    adSheenMap,
    puddleAlphaMap,
    snowFlakeMap,
    billboardTextures,
    verticalAdTextures,
    streetAdTextures,
    shopAdTextures,
    techNameTextures,
    billboardAspects,
    dispose: () => {
      createdTextures.forEach((t) => t.dispose());
    },
  };
}
