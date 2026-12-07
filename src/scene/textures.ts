import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sunBannerMap: THREE.CanvasTexture;
  busNoticeMap: THREE.CanvasTexture;
  bonnetCarpetMap: THREE.CanvasTexture;
  cassetteDeckMap: THREE.CanvasTexture;
  gaugeClusterMap: THREE.CanvasTexture;
  truckBackArtMap: THREE.CanvasTexture;
  dhabaSignMap: THREE.CanvasTexture;
  milestoneMap: THREE.CanvasTexture;
  gantrySignMap: THREE.CanvasTexture;
  gamchaMap: THREE.CanvasTexture;
  khakiFabricMap: THREE.CanvasTexture;
  cabinWallMap: THREE.CanvasTexture;
  dashVinylMap: THREE.CanvasTexture;
  beadSeatMap: THREE.CanvasTexture;
  seatRexineMap: THREE.CanvasTexture;
  dustSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;

  ctx.fillStyle = '#2d2b2a';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);

  const leftDust = ctx.createLinearGradient(0, 0, 120, 0);
  leftDust.addColorStop(0, 'rgba(142, 104, 72, 0.58)');
  leftDust.addColorStop(1, 'rgba(142, 104, 72, 0)');
  ctx.fillStyle = leftDust;
  ctx.fillRect(0, 0, 120, size);

  const rightDust = ctx.createLinearGradient(size - 120, 0, size, 0);
  rightDust.addColorStop(0, 'rgba(142, 104, 72, 0)');
  rightDust.addColorStop(1, 'rgba(142, 104, 72, 0.45)');
  ctx.fillStyle = rightDust;
  ctx.fillRect(size - 120, 0, 120, size);

  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 34 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v + 4}, ${v + 1}, ${v - 2})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const trackCenters = [215, 360, 665, 810];
  for (const tx of trackCenters) {
    const grad = ctx.createLinearGradient(tx - 46, 0, tx + 46, 0);
    grad.addColorStop(0, 'rgba(18, 16, 15, 0)');
    grad.addColorStop(0.5, 'rgba(18, 16, 15, 0.34)');
    grad.addColorStop(1, 'rgba(18, 16, 15, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - 46, 0, 92, size);

    const rgrad = rctx.createLinearGradient(tx - 46, 0, tx + 46, 0);
    rgrad.addColorStop(0, 'rgba(120, 120, 120, 0)');
    rgrad.addColorStop(0.5, 'rgba(92, 92, 92, 0.7)');
    rgrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(tx - 46, 0, 92, size);
  }

  ctx.fillStyle = 'rgba(232, 224, 206, 0.85)';
  ctx.fillRect(68, 0, 18, size);
  ctx.fillRect(size - 86, 0, 18, size);

  ctx.fillStyle = 'rgba(238, 226, 198, 0.88)';
  for (let y = 32; y < size; y += 256) {
    ctx.fillRect(size / 2 - 11, y, 22, 136);
  }

  ctx.strokeStyle = 'rgba(14, 13, 12, 0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    const sy = Math.random() * size;
    ctx.moveTo(80 + Math.random() * 200, sy);
    ctx.bezierCurveTo(380, sy + 28, 620, sy - 22, 900, sy + 12);
    ctx.stroke();
  }

  return {
    map: finalizeTexture(c, maxAniso, true, 1, 24),
    roughness: finalizeTexture(rc, maxAniso, false, 1, 24),
  };
}

function createKhakiFabricTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm Indian roadways khaki cotton uniform twill base
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#bba178');
  g.addColorStop(0.5, '#a88e65');
  g.addColorStop(1, '#8c7450');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle diagonal twill weave grain
  ctx.strokeStyle = 'rgba(60, 44, 24, 0.11)';
  ctx.lineWidth = 1.2;
  for (let i = -512; i < 1024; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
  }

  // Subtle shoulder yoke horizontal stitch line
  ctx.strokeStyle = 'rgba(72, 54, 32, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(0, 124);
  ctx.lineTo(512, 124);
  ctx.stroke();

  // Center back box pleat shadow fold
  ctx.setLineDash([]);
  const pleat = ctx.createLinearGradient(234, 124, 278, 124);
  pleat.addColorStop(0, 'rgba(42, 30, 18, 0)');
  pleat.addColorStop(0.42, 'rgba(42, 30, 18, 0.24)');
  pleat.addColorStop(0.58, 'rgba(255, 240, 212, 0.14)');
  pleat.addColorStop(1, 'rgba(42, 30, 18, 0)');
  ctx.fillStyle = pleat;
  ctx.fillRect(234, 124, 44, 388);

  // Organic cloth creasing near lower back / waist
  ctx.strokeStyle = 'rgba(54, 38, 22, 0.16)';
  ctx.lineWidth = 5;
  for (const y of [330, 385, 435]) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.quadraticCurveTo(256, y + 18, 472, y - 6);
    ctx.stroke();
  }

  return finalizeTexture(c, maxAniso, true);
}

function createCabinWallTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Classic Indian state roadways painted steel interior wall (cream top, deep blue bottom, saffron accent)
  ctx.fillStyle = '#ddd0ba';
  ctx.fillRect(0, 0, 512, 180);

  ctx.fillStyle = '#e58e26';
  ctx.fillRect(0, 180, 512, 22);
  ctx.fillStyle = '#f8f0e3';
  ctx.fillRect(0, 202, 512, 10);

  const blueGrad = ctx.createLinearGradient(0, 212, 0, 512);
  blueGrad.addColorStop(0, '#1e4e7f');
  blueGrad.addColorStop(0.75, '#173d66');
  blueGrad.addColorStop(1, '#2a2a2c'); // dusty floor scuff edge
  ctx.fillStyle = blueGrad;
  ctx.fillRect(0, 212, 512, 300);

  // Subtle brushed metal patina & paint wear specks
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Aluminum panel seam lines & dome rivets
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.35)';
  ctx.lineWidth = 2;
  for (const sx of [16, 256, 496]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 512);
    ctx.stroke();
    for (let ry = 24; ry < 500; ry += 46) {
      ctx.fillStyle = 'rgba(240, 240, 240, 0.35)';
      ctx.beginPath();
      ctx.arc(sx + 8, ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(c, maxAniso, true, 2, 1);
}

function createDashVinylTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1e1b1a';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle pebble-grain dark rexine leatherette noise
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const v = 22 + Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${v + 2}, ${v}, ${v - 1})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Row of roadways dashboard rocker switches & indicator lamps
  const switchLabels = ['FAN', 'WIPER', 'CABIN', 'FOG', 'HAZ'];
  for (let i = 0; i < switchLabels.length; i++) {
    const sx = 64 + i * 82;
    ctx.fillStyle = '#111112';
    ctx.fillRect(sx, 96, 42, 58);
    ctx.strokeStyle = '#5c5855';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, 96, 42, 58);

    // Rocker bevel
    ctx.fillStyle = i === 4 ? '#a93226' : '#2f3237';
    ctx.fillRect(sx + 6, 104, 30, 42);

    // Small glowing status indicator dot above switch
    ctx.fillStyle = i === 0 || i === 2 ? '#58d68d' : i === 4 ? '#e74c3c' : '#555';
    ctx.beginPath();
    ctx.arc(sx + 21, 82, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c8bfb2';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(switchLabels[i], sx + 21, 174);
  }

  return finalizeTexture(c, maxAniso, true);
}

function createBeadSeatTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Dark seat backing behind woven Indian driver wooden massage beads
  ctx.fillStyle = '#1b1512';
  ctx.fillRect(0, 0, 256, 256);

  const step = 16;
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const cx = col * step + 8;
      const cy = row * step + 8;
      const isDiamond = (row + col) % 4 === 0 || Math.abs(row - col) % 6 === 0;
      const g = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 6.5);
      if (isDiamond) {
        g.addColorStop(0, '#f3d19c');
        g.addColorStop(1, '#9c6b32');
      } else {
        g.addColorStop(0, '#96512c');
        g.addColorStop(1, '#3b1c0e');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 5.4, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(c, maxAniso, true);
}

function createGantrySignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Authentic Indian NHAI reflective emerald-green overhead highway sign
  ctx.fillStyle = '#0c5c39';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#f5f5f0';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Yellow NH-44 shield badge
  ctx.fillStyle = '#f6b93b';
  ctx.fillRect(46, 46, 152, 74);
  ctx.strokeStyle = '#1e1c1a';
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 46, 152, 74);
  ctx.fillStyle = '#181614';
  ctx.font = '700 38px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NH 44', 122, 96);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 52px "Outfit", sans-serif';
  ctx.fillText('JAIPUR   142 km', 240, 104);

  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#e8f5ee';
  ctx.fillText('जयपुर  ·  BEHROR 48 km  ·  KOTPUTLI 76 km', 240, 174);

  // Right lane upward arrow
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↑', 920, 152);

  return finalizeTexture(c, maxAniso, true);
}

function createSunBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, '#093424');
  grad.addColorStop(0.75, '#0e4d36');
  grad.addColorStop(1, '#125a3e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 192);

  ctx.fillStyle = '#e58e26';
  ctx.fillRect(0, 160, 1024, 12);
  ctx.fillStyle = '#d63031';
  ctx.fillRect(0, 172, 1024, 8);
  ctx.fillStyle = '#f8c291';
  ctx.fillRect(0, 12, 1024, 5);

  const drawLotus = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f6b93b';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 11, 0, 7, 22, i * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e55039';
    ctx.beginPath();
    ctx.arc(0, 4, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawLotus(96, 92);
  drawLotus(928, 92);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.fillStyle = '#2d1206';
  ctx.fillText('शुभ लाभ  ·  ALL INDIA PERMIT  ·  NH-44', 514, 86);
  ctx.fillStyle = '#ffd369';
  ctx.fillText('शुभ लाभ  ·  ALL INDIA PERMIT  ·  NH-44', 512, 84);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f5efe6';
  ctx.fillText('STATE ROADWAYS SUPER EXPRESS   ·   DELHI — JAIPUR', 512, 134);

  return finalizeTexture(c, maxAniso, true);
}

function createBusNoticeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e6dcc8';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1b4978';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#1b4978';
  ctx.font = '700 26px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('सवारी अपने सामान की स्वयं जिम्मेदार है', 256, 54);

  ctx.fillStyle = '#9b2226';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PASSENGERS ARE RESPONSIBLE FOR THEIR LUGGAGE', 256, 92);

  return finalizeTexture(c, maxAniso, true);
}

function createBonnetCarpetTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#5a1e1b';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#c88d3a';
  ctx.lineWidth = 2.5;
  const step = 48;
  for (let i = -512; i < 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, 512);
    ctx.lineTo(i + 512, 0);
    ctx.stroke();
  }

  ctx.fillStyle = '#e1b15e';
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#d99b38';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 484);

  return finalizeTexture(c, maxAniso, true, 1, 1);
}

function createCassetteDeckTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0, '#2a2d32');
  bg.addColorStop(0.5, '#1b1d21');
  bg.addColorStop(1, '#111215');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = '#a4aab2';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 180);

  ctx.fillStyle = '#f2b138';
  ctx.font = '700 18px "Outfit", sans-serif';
  ctx.fillText('SONA DELUXE', 24, 34);
  ctx.fillStyle = '#a6aeb8';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText('90s HIGHWAY STEREO', 166, 33);

  ctx.fillStyle = '#0c0d0e';
  ctx.fillRect(24, 52, 232, 92);
  ctx.strokeStyle = '#6c727a';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 52, 232, 92);

  ctx.fillStyle = '#d64527';
  ctx.fillRect(42, 64, 196, 28);
  ctx.fillStyle = '#fff5e4';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("BUS DRIVER'S HITS", 72, 83);

  ctx.fillStyle = '#2a1808';
  ctx.fillRect(274, 52, 162, 54);
  ctx.strokeStyle = '#e58e26';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(274, 52, 162, 54);

  ctx.fillStyle = '#ffb142';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('88  94  101  108 MHz', 284, 72);
  ctx.strokeStyle = '#ff6b35';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(352, 56);
  ctx.lineTo(352, 102);
  ctx.stroke();

  const labels = ['◄◄', '▶', '►►', '■', '⏏'];
  for (let i = 0; i < labels.length; i++) {
    const bx = 274 + i * 33;
    ctx.fillStyle = '#3b3f46';
    ctx.fillRect(bx, 118, 28, 28);
    ctx.strokeStyle = '#7c828a';
    ctx.strokeRect(bx, 118, 28, 28);
    ctx.fillStyle = '#f1f2f6';
    ctx.font = '700 12px sans-serif';
    ctx.fillText(labels[i], bx + 6, 137);
  }

  return finalizeTexture(c, maxAniso, true);
}

function createGaugeClusterTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, label: string, needleAngle: number) => {
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#2c1e0e');
    g.addColorStop(0.85, '#191108');
    g.addColorStop(1, '#4a3d30');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#8b8f94';
    ctx.lineWidth = 5;
    ctx.stroke();

    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
      ctx.strokeStyle = i >= 8 ? '#e55039' : '#ffb142';
      ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.72), cy + Math.sin(a) * (r * 0.72));
      ctx.lineTo(cx + Math.cos(a) * (r * 0.9), cy + Math.sin(a) * (r * 0.9));
      ctx.stroke();
    }

    ctx.fillStyle = '#ffd369';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.48);

    ctx.strokeStyle = '#ff6348';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * (r * 0.74), cy + Math.sin(needleAngle) * (r * 0.74));
    ctx.stroke();

    ctx.fillStyle = '#d2dae2';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  };

  drawDial(155, 132, 92, 'KM/H', -Math.PI * 0.42);
  drawDial(345, 118, 66, 'AIR PSI', -Math.PI * 0.2);
  drawDial(445, 178, 42, 'TEMP', -Math.PI * 0.6);

  return finalizeTexture(c, maxAniso, true);
}

function createTruckBackArtTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b71540';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#f6b93b';
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, 480, 480);

  ctx.strokeStyle = '#079992';
  ctx.lineWidth = 8;
  ctx.strokeRect(32, 32, 448, 448);

  ctx.fillStyle = '#1e3799';
  ctx.fillRect(42, 44, 428, 76);
  ctx.fillStyle = '#f8c291';
  ctx.font = '700 32px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ALL INDIA PERMIT', 256, 94);

  ctx.fillStyle = '#0a3d62';
  ctx.fillRect(46, 144, 420, 174);
  ctx.strokeStyle = '#fad390';
  ctx.lineWidth = 5;
  ctx.strokeRect(46, 144, 420, 174);

  ctx.fillStyle = '#f6b93b';
  ctx.font = '700 54px "Outfit", sans-serif';
  ctx.fillText('HORN', 142, 224);
  ctx.fillStyle = '#78e08f';
  ctx.font = '700 66px "Outfit", sans-serif';
  ctx.fillText('OK', 256, 232);
  ctx.fillStyle = '#f6b93b';
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.fillText('PLEASE', 376, 224);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('USE DIPPER AT NIGHT', 256, 288);

  ctx.fillStyle = '#f6b93b';
  ctx.fillRect(42, 344, 428, 56);
  ctx.fillStyle = '#1e272e';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillText('HR 55  AG  4409', 256, 383);

  for (let x = 42; x < 470; x += 48) {
    ctx.fillStyle = (x / 48) % 2 === 0 ? '#eb2f06' : '#f5f6fa';
    ctx.fillRect(x, 418, 48, 38);
  }

  return finalizeTexture(c, maxAniso, true);
}

function createDhabaSignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f7b731';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#b33939';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = '#8b1e1e';
  ctx.font = '700 42px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHARMA HIGHWAY DHABA', 256, 86);

  ctx.fillStyle = '#1e272e';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('शुद्ध शाकाहारी  ·  चाय  ·  तंदूरी पराठा', 256, 142);

  return finalizeTexture(c, maxAniso, true);
}

function createMilestoneTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f1b82d';
  ctx.fillRect(0, 0, 256, 140);
  ctx.fillStyle = '#ece6da';
  ctx.fillRect(0, 140, 256, 244);

  ctx.fillStyle = '#1e1c1a';
  ctx.textAlign = 'center';
  ctx.font = '700 54px "Outfit", sans-serif';
  ctx.fillText('NH 44', 128, 92);

  ctx.font = '700 38px "Outfit", sans-serif';
  ctx.fillText('JAIPUR', 128, 226);
  ctx.font = '700 62px "JetBrains Mono", monospace';
  ctx.fillText('142', 128, 304);

  return finalizeTexture(c, maxAniso, true);
}

function createGamchaTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f0e6d8';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(182, 38, 34, 0.88)';
  for (let i = 0; i < 256; i += 32) {
    ctx.fillRect(i, 0, 10, 256);
    ctx.fillRect(0, i, 256, 10);
  }
  ctx.fillStyle = 'rgba(42, 92, 52, 0.42)';
  for (let i = 16; i < 256; i += 64) {
    ctx.fillRect(i, 0, 4, 256);
    ctx.fillRect(0, i, 256, 4);
  }

  return finalizeTexture(c, maxAniso, true, 2, 4);
}

function createSeatRexineTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1b4159';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(8, 22, 34, 0.45)';
  ctx.lineWidth = 3;
  for (let x = 24; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  return finalizeTexture(c, maxAniso, true, 1, 1);
}

function createDustSpriteTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 228, 178, 1)');
  g.addColorStop(0.45, 'rgba(255, 200, 128, 0.45)');
  g.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTexture(c, maxAniso, true);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const asphalt = createAsphaltTextures(maxAnisotropy);
  const sunBannerMap = createSunBannerTexture(maxAnisotropy);
  const busNoticeMap = createBusNoticeTexture(maxAnisotropy);
  const bonnetCarpetMap = createBonnetCarpetTexture(maxAnisotropy);
  const cassetteDeckMap = createCassetteDeckTexture(maxAnisotropy);
  const gaugeClusterMap = createGaugeClusterTexture(maxAnisotropy);
  const truckBackArtMap = createTruckBackArtTexture(maxAnisotropy);
  const dhabaSignMap = createDhabaSignTexture(maxAnisotropy);
  const milestoneMap = createMilestoneTexture(maxAnisotropy);
  const gantrySignMap = createGantrySignTexture(maxAnisotropy);
  const gamchaMap = createGamchaTexture(maxAnisotropy);
  const khakiFabricMap = createKhakiFabricTexture(maxAnisotropy);
  const cabinWallMap = createCabinWallTexture(maxAnisotropy);
  const dashVinylMap = createDashVinylTexture(maxAnisotropy);
  const beadSeatMap = createBeadSeatTexture(maxAnisotropy);
  const seatRexineMap = createSeatRexineTexture(maxAnisotropy);
  const dustSpriteMap = createDustSpriteTexture(maxAnisotropy);

  const all = [
    asphalt.map,
    asphalt.roughness,
    sunBannerMap,
    busNoticeMap,
    bonnetCarpetMap,
    cassetteDeckMap,
    gaugeClusterMap,
    truckBackArtMap,
    dhabaSignMap,
    milestoneMap,
    gantrySignMap,
    gamchaMap,
    khakiFabricMap,
    cabinWallMap,
    dashVinylMap,
    beadSeatMap,
    seatRexineMap,
    dustSpriteMap,
  ];

  return {
    asphaltMap: asphalt.map,
    asphaltRoughness: asphalt.roughness,
    sunBannerMap,
    busNoticeMap,
    bonnetCarpetMap,
    cassetteDeckMap,
    gaugeClusterMap,
    truckBackArtMap,
    dhabaSignMap,
    milestoneMap,
    gantrySignMap,
    gamchaMap,
    khakiFabricMap,
    cabinWallMap,
    dashVinylMap,
    beadSeatMap,
    seatRexineMap,
    dustSpriteMap,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
