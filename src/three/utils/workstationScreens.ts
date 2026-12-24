import * as THREE from 'three';
import type { WorkstationConfigId } from '../core/types';

export interface AnimatedDisplaySurface {
  texture: THREE.CanvasTexture;
  update: (elapsed: number, config: WorkstationConfigId, theme?: 'dark' | 'light') => void;
  dispose: () => void;
}

function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * High-DPI 2048×860 matte workshop WryxHub UI rendered onto the curved monitor.
 * Zero purple, zero fake live stats — sample metrics clearly labeled "demo".
 */
export function createUltrawideDisplay(): AnimatedDisplaySurface {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 860;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const chrome = (c: CanvasRenderingContext2D, subtitle: string, tag: string) => {
    c.fillStyle = '#141512';
    c.fillRect(0, 0, 2048, 860);

    c.fillStyle = '#1C1E1A';
    c.fillRect(0, 0, 2048, 56);
    c.strokeStyle = 'rgba(237,234,226,0.12)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, 56);
    c.lineTo(2048, 56);
    c.stroke();

    c.fillStyle = '#B7F34A';
    c.fillRect(26, 20, 14, 14);

    c.fillStyle = '#EDEAE2';
    c.font = '600 18px "Segoe UI", system-ui, sans-serif';
    c.fillText('WryxHub', 54, 34);
    c.fillStyle = '#96948B';
    c.font = '400 16px "Cascadia Code", monospace';
    c.fillText('/ ' + subtitle, 148, 34);

    rrect(c, 1836, 14, 184, 28, 4);
    c.fillStyle = '#20221D';
    c.fill();
    c.strokeStyle = 'rgba(183,243,74,0.45)';
    c.stroke();
    c.fillStyle = '#B7F34A';
    c.font = '600 13px "Cascadia Code", monospace';
    c.fillText(tag, 1854, 33);
  };

  const drawLobby = (c: CanvasRenderingContext2D, t: number) => {
    chrome(c, '#late-night-build', 'DEMO PREVIEW');

    // Left Zone Rail
    c.fillStyle = '#181916';
    c.fillRect(0, 56, 316, 804);
    c.strokeStyle = 'rgba(237,234,226,0.1)';
    c.beginPath();
    c.moveTo(316, 56);
    c.lineTo(316, 860);
    c.stroke();

    c.fillStyle = '#96948B';
    c.font = '600 13px "Cascadia Code", monospace';
    c.fillText('ZONES (DEMO)', 28, 98);

    const zones = ['# late-night-build', '# voice-hangout', '# wryxos-shell', '# clips-archive', '# quiet-focus'];
    zones.forEach((z, i) => {
      const y = 122 + i * 50;
      if (i === 0) {
        rrect(c, 16, y, 284, 42, 4);
        c.fillStyle = '#242720';
        c.fill();
        c.strokeStyle = '#B7F34A';
        c.stroke();
      }
      c.fillStyle = i === 0 ? '#EDEAE2' : '#96948B';
      c.font = i === 0 ? '600 15px "Cascadia Code", monospace' : '400 15px "Cascadia Code", monospace';
      c.fillText(z, 34, y + 26);
    });

    c.fillStyle = '#96948B';
    c.font = '600 13px "Cascadia Code", monospace';
    c.fillText('ROOM (SAMPLE)', 28, 422);

    const people = [
      { id: 'AR', name: 'Aarav', st: 'Speaking', bg: '#B7F34A', fg: '#0E1204' },
      { id: 'MK', name: 'Meera', st: 'Sharing', bg: '#E6E2D8', fg: '#111210' },
      { id: 'TN', name: 'Trishit', st: 'In room', bg: '#3A3D36', fg: '#EDEAE2' },
      { id: 'RD', name: 'Riya', st: 'Listening', bg: '#5E6258', fg: '#EDEAE2' },
    ];
    people.forEach((p, i) => {
      const y = 448 + i * 68;
      rrect(c, 16, y, 284, 56, 4);
      c.fillStyle = '#20221D';
      c.fill();
      c.fillStyle = p.bg;
      c.beginPath();
      c.arc(46, y + 28, 16, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.fg;
      c.font = '700 12px "Segoe UI", sans-serif';
      c.textAlign = 'center';
      c.fillText(p.id, 46, y + 32);
      c.textAlign = 'left';
      c.fillStyle = '#EDEAE2';
      c.font = '600 15px "Segoe UI", sans-serif';
      c.fillText(p.name, 74, y + 25);
      c.fillStyle = '#96948B';
      c.font = '400 13px "Segoe UI", sans-serif';
      c.fillText(p.st, 74, y + 43);
      if (i === 0) {
        for (let b = 0; b < 4; b++) {
          const h = 6 + Math.abs(Math.sin(t * 3.2 + b * 0.85)) * 18;
          c.fillStyle = '#B7F34A';
          c.fillRect(246 + b * 8, y + 36 - h, 4, h);
        }
      }
    });

    // Main center stage
    rrect(c, 348, 88, 1236, 536, 4);
    c.fillStyle = '#181916';
    c.fill();
    c.strokeStyle = 'rgba(237,234,226,0.12)';
    c.stroke();

    c.fillStyle = '#EDEAE2';
    c.font = '600 24px "Segoe UI", system-ui, sans-serif';
    c.fillText('Live voice & screen stage', 388, 144);
    c.fillStyle = '#96948B';
    c.font = '400 15px "Cascadia Code", monospace';
    c.fillText('Demo UI preview — sample waveform & chat', 388, 174);

    // Acid-green + bone waveform
    const drawWave = (col: string, amp: number, freq: number, ph: number, lw: number) => {
      c.beginPath();
      for (let x = 388; x <= 1544; x += 6) {
        const n = (x - 388) / 1156;
        const env = Math.sin(n * Math.PI);
        const y = 398 + Math.sin(n * freq + t * 2.0 + ph) * amp * env;
        if (x === 388) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    };
    drawWave('#B7F34A', 92, 10, 0, 3.2);
    drawWave('rgba(237,234,226,0.45)', 52, 7.5, 1.6, 2.0);

    // Bottom info cards (honest labels, zero fake latency/fps)
    const cards = [
      { l: 'VOICE ROOM', v: 'Drop-in', s: 'Peer audio mesh' },
      { l: 'SCREEN SHARE', v: 'Live view', s: 'Save clips to vault' },
      { l: 'DEV SHELL', v: 'WryxOS', s: 'Runs beside chat' },
    ];
    cards.forEach((k, i) => {
      const kx = 348 + i * 422;
      rrect(c, kx, 652, 392, 170, 4);
      c.fillStyle = '#181916';
      c.fill();
      c.strokeStyle = 'rgba(237,234,226,0.12)';
      c.stroke();
      c.fillStyle = '#96948B';
      c.font = '600 13px "Cascadia Code", monospace';
      c.fillText(k.l, kx + 28, 694);
      c.fillStyle = i === 0 ? '#B7F34A' : '#EDEAE2';
      c.font = '600 38px "Segoe UI", sans-serif';
      c.fillText(k.v, kx + 28, 748);
      c.fillStyle = '#C2BFB6';
      c.font = '400 15px "Segoe UI", sans-serif';
      c.fillText(k.s, kx + 28, 784);
    });

    // Right rail notes
    rrect(c, 1616, 88, 400, 734, 4);
    c.fillStyle = '#181916';
    c.fill();
    c.strokeStyle = 'rgba(237,234,226,0.12)';
    c.stroke();
    c.fillStyle = '#EDEAE2';
    c.font = '600 16px "Segoe UI", sans-serif';
    c.fillText('Recent activity (demo)', 1644, 128);
    const msgs = [
      ['Meera', 'Started screen share in #build.'],
      ['Aarav', 'Joined voice room.'],
      ['Trishit', 'Pushed fix to main branch.'],
      ['Riya', 'Pinned review notes.'],
    ];
    msgs.forEach(([who, txt], i) => {
      const y = 160 + i * 138;
      rrect(c, 1640, y, 352, 118, 4);
      c.fillStyle = '#20221D';
      c.fill();
      c.fillStyle = i === 0 ? '#B7F34A' : '#EDEAE2';
      c.font = '600 15px "Segoe UI", sans-serif';
      c.fillText(who, 1664, y + 36);
      c.fillStyle = '#C2BFB6';
      c.font = '400 15px "Segoe UI", sans-serif';
      c.fillText(txt, 1664, y + 72);
    });
  };

  const drawAudio = (c: CanvasRenderingContext2D, t: number) => {
    chrome(c, 'Voice & acoustics', 'DEMO PREVIEW');
    rrect(c, 42, 92, 1964, 728, 4);
    c.fillStyle = '#181916';
    c.fill();
    c.strokeStyle = 'rgba(237,234,226,0.12)';
    c.stroke();
    c.fillStyle = '#EDEAE2';
    c.font = '600 26px "Segoe UI", sans-serif';
    c.fillText('Sample voice level meter (demo)', 90, 152);
    for (let i = 0; i < 42; i++) {
      const n = i / 41;
      const bh = 36 + Math.abs(Math.sin(t * 2.8 + i * 0.34)) * 340 * Math.sin(n * Math.PI);
      c.fillStyle = i % 4 === 0 ? '#B7F34A' : '#3E4139';
      c.fillRect(90 + i * 44, 700 - bh, 26, bh);
    }
  };

  const drawWorkbench = (c: CanvasRenderingContext2D, t: number) => {
    chrome(c, 'WryxOS shell', 'DEMO TERMINAL');
    rrect(c, 42, 92, 1964, 728, 4);
    c.fillStyle = '#111210';
    c.fill();
    c.strokeStyle = 'rgba(237,234,226,0.16)';
    c.stroke();
    const lines = [
      ['#B7F34A', '$ pnpm typecheck'],
      ['#C2BFB6', '  checking tsconfig.app.json ...'],
      ['#B7F34A', '$ pnpm test'],
      ['#C2BFB6', '  running src/utils/*.test.ts ...'],
      ['#EDEAE2', '$ git status -s'],
      ['#96948B', '  clean working tree (demo output)'],
    ];
    lines.forEach(([col, s], i) => {
      c.fillStyle = col;
      c.font = '500 28px "Cascadia Code", monospace';
      c.fillText(s, 92, 192 + i * 82);
    });
    if (Math.floor(t * 2) % 2 === 0) {
      c.fillStyle = '#B7F34A';
      c.fillRect(92, 680, 18, 34);
    }
  };

  const update = (elapsed: number, config: WorkstationConfigId) => {
    if (!ctx) return;
    if (config === 'audio') drawAudio(ctx, elapsed);
    else if (config === 'workbench') drawWorkbench(ctx, elapsed);
    else drawLobby(ctx, elapsed);
    texture.needsUpdate = true;
  };

  update(0, 'studio');
  return { texture, update, dispose: () => texture.dispose() };
}

export function createVerticalSideDisplay(): AnimatedDisplaySurface {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const update = (_elapsed: number, config: WorkstationConfigId) => {
    if (!ctx) return;
    ctx.fillStyle = '#141512';
    ctx.fillRect(0, 0, 720, 1200);
    ctx.fillStyle = '#1C1E1A';
    ctx.fillRect(0, 0, 720, 68);
    ctx.fillStyle = '#EDEAE2';
    ctx.font = '600 22px "Cascadia Code", monospace';
    ctx.fillText(config === 'workbench' ? 'SHELL LOG (DEMO)' : 'ZONE FEED (DEMO)', 36, 44);

    const rows =
      config === 'workbench'
        ? [
            ['OK', 'dev server ready'],
            ['OK', 'wasm module loaded'],
            ['NET', 'auth session checked'],
            ['LOG', 'no errors'],
          ]
        : [
            ['LIVE', 'Aarav joined #build'],
            ['CLIP', 'Saved replay clip'],
            ['PIN', 'Review notes pinned'],
            ['SYNC', '4 members in sample'],
          ];
    rows.forEach(([tag, msg], i) => {
      const y = 112 + i * 244;
      rrect(ctx, 28, y, 664, 204, 4);
      ctx.fillStyle = '#1C1E1A';
      ctx.fill();
      ctx.strokeStyle = 'rgba(237,234,226,0.14)';
      ctx.stroke();
      ctx.fillStyle = i === 0 ? '#B7F34A' : '#96948B';
      ctx.font = '600 18px "Cascadia Code", monospace';
      ctx.fillText(tag, 56, y + 66);
      ctx.fillStyle = '#EDEAE2';
      ctx.font = '500 26px "Segoe UI", sans-serif';
      ctx.fillText(msg, 56, y + 132);
    });
    texture.needsUpdate = true;
  };

  update(0, 'studio');
  return { texture, update, dispose: () => texture.dispose() };
}

/**
 * Solid matte floating UI card texture using --surface background, 1px --line border,
 * and readable >=13px equivalent ink typography (no translucency, no neon).
 */
export function createFloatingPanelTexture(
  title: string,
  meta: string,
  _accentHex: string
): AnimatedDisplaySurface {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 170;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const update = (_elapsed: number, _config: WorkstationConfigId, theme: 'dark' | 'light' = 'dark') => {
    if (!ctx) return;
    const dark = theme === 'dark';
    ctx.fillStyle = dark ? '#181916' : '#FBFAF7';
    ctx.fillRect(0, 0, 560, 170);
    ctx.strokeStyle = dark ? 'rgba(237,234,226,0.18)' : 'rgba(17,18,16,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 556, 166);

    // Pip indicator (high contrast in both modes: #B7F34A on dark, #345E00 on light)
    ctx.fillStyle = dark ? '#B7F34A' : '#345E00';
    ctx.fillRect(36, 56, 16, 16);

    ctx.fillStyle = dark ? '#EDEAE2' : '#111210';
    ctx.font = '600 34px "Segoe UI", sans-serif';
    ctx.fillText(title, 68, 76);

    ctx.fillStyle = dark ? '#C2BFB6' : '#3F423B';
    ctx.font = '500 24px "Cascadia Code", monospace';
    ctx.fillText(meta, 68, 122);
    texture.needsUpdate = true;
  };

  update(0, 'studio', 'dark');
  return { texture, update, dispose: () => texture.dispose() };
}
