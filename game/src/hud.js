// The 2D HUD: instruments, the valley minimap with every place labelled,
// tower messages and the completion banner. Drawn on a 2D canvas over the
// WebGL view, so it stays crisp at any size.
import { PLACES, VALLEY } from './config.js';
import { headingDeg } from './plane.js';

function compass(h) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(h / 22.5) % 16];
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(8, 16, 12, 0.72)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#1c2b22';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  if (label) {
    // Label inside the bar so it can never run off the screen edge.
    ctx.fillStyle = '#f5eeda';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 3);
  }
}

export function drawMinimap(ctx, x, y, size, plane, mission) {
  const z0 = -2650;
  const z1 = 1950;
  const x0 = -1250;
  const x1 = 1250;
  const sx = (wx) => x + ((wx - x0) / (x1 - x0)) * size;
  const sz = (wz) => y + ((wz - z0) / (z1 - z0)) * size;
  ctx.fillStyle = 'rgba(10, 22, 16, 0.78)';
  ctx.fillRect(x - 6, y - 6, size + 12, size + 12);
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.6)';
  ctx.strokeRect(x - 6, y - 6, size + 12, size + 12);
  // Sea.
  ctx.fillStyle = 'rgba(60, 110, 140, 0.8)';
  ctx.fillRect(x, sz(1650), size, y + size - sz(1650));
  // Mountain.
  ctx.fillStyle = 'rgba(200, 205, 210, 0.7)';
  ctx.beginPath();
  ctx.arc(sx(0), sz(-2350), 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('MT MERIDIAN', sx(0) - 16, sz(-2350) + 3);
  // River.
  ctx.strokeStyle = 'rgba(90, 150, 190, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let z = -2400; z <= 1900; z += 100) {
    const rx = 55 * Math.sin(z * 0.0011) + 28 * Math.sin(z * 0.0027 + 1.7);
    if (z === -2400) ctx.moveTo(sx(rx), sz(z));
    else ctx.lineTo(sx(rx), sz(z));
  }
  ctx.stroke();
  // Airfields, labelled.
  ctx.font = 'bold 10px Georgia, serif';
  for (const f of PLACES.fields) {
    ctx.fillStyle = '#e8b64c';
    ctx.fillRect(sx(f.pos[0]) - 5, sz(f.pos[1]) - 2, 10, 4);
    ctx.fillStyle = '#f5eeda';
    if (f.key === 'far') {
      // Far Strip's label goes left so it never meets the Gate label.
      ctx.textAlign = 'right';
      ctx.fillText(f.name.toUpperCase(), sx(f.pos[0]) - 10, sz(f.pos[1]) + 3);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(f.name.toUpperCase(), sx(f.pos[0]), sz(f.pos[1]) - 7);
    }
  }
  // Gate (short label to the right of the dot, clear of Far Strip).
  ctx.fillStyle = '#ff9a3c';
  ctx.textAlign = 'left';
  ctx.fillText('GATE', sx(0) + 8, sz(-1980) + 3);
  ctx.fillRect(sx(0) - 2, sz(-1980) - 2, 4, 4);
  // Mission markers.
  if (mission) {
    if (mission.def.id === 'rings') {
      ctx.fillStyle = '#ffb02e';
      for (const r of mission.rings) {
        if (r.taken) continue;
        ctx.beginPath();
        ctx.arc(sx(r.pos[0]), sz(r.pos[2]), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (mission.def.id === 'fire') {
      ctx.fillStyle = '#ff5a2e';
      for (const f of mission.fires) {
        if (f.out) continue;
        ctx.beginPath();
        ctx.arc(sx(f.pos[0]), sz(f.pos[1]), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (mission.def.id === 'supply') {
      ctx.fillStyle = '#7dff8a';
      for (const z of mission.zones) {
        if (z.hit) continue;
        ctx.beginPath();
        ctx.arc(sx(z.pos[0]), sz(z.pos[1]), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // The plane.
  const h = (headingDeg(plane) * Math.PI) / 180;
  ctx.save();
  ctx.translate(sx(plane.pos[0]), sz(plane.pos[2]));
  ctx.rotate(h);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHUD(ctx, w, h, s) {
  const p = s.plane;
  const m = s.mission;
  ctx.clearRect(0, 0, w, h);
  // Top-left instrument block.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(8, 16, 12, 0.72)';
  ctx.fillRect(14, 14, 250, 108);
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(`${Math.round(p.speed * 1.94)} kt`, 26, 46);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#cfe3d4';
  ctx.fillText(`ALT ${Math.round(p.pos[1] * 3.28)} ft`, 26, 72);
  ctx.fillText(`HDG ${String(Math.round(headingDeg(p))).padStart(3, '0')}° ${compass(headingDeg(p))}`, 26, 94);
  ctx.fillText(`WATER ${p.water ? 'FULL' : 'EMPTY'} · GEAR ${p.gearDown ? 'DOWN' : 'UP'}`, 26, 114);
  // Top-right: fuel, throttle, score.
  const rw = 210;
  bar(ctx, w - rw - 24, 22, rw, 14, p.fuel / 100, p.fuel < 25 ? '#ff5a3c' : '#7dff8a', 'FUEL');
  bar(ctx, w - rw - 24, 48, rw, 14, p.throttle, '#e8b64c', 'THR');
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${m ? m.score : 0}`, w - 24, 96);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#cfe3d4';
  ctx.fillText(`CREDITS ${s.credits} · LIVES ${'✈'.repeat(Math.max(0, p.lives))}`, w - 24, 118);
  if (m && m.combo >= 2) {
    ctx.fillStyle = '#ffb02e';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(`COMBO ×${1 + Math.min(4, m.combo) * 0.25}`, w - 24, 142);
  }
  // Objective + tower, bottom centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8, 16, 12, 0.72)';
  const ow = Math.min(640, w - 40);
  ctx.fillRect((w - ow) / 2, h - 92, ow, 76);
  ctx.fillStyle = '#e8b64c';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(m ? `${m.def.name.toUpperCase()} — ${m.def.time}` : 'MERIDIAN VALLEY', w / 2, h - 68);
  ctx.fillStyle = '#f5eeda';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(m ? m.message : '', w / 2, h - 44);
  ctx.fillStyle = '#9fc3a8';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText(s.tower || 'Meridian Tower: valley is yours, runway 09 clear.', w / 2, h - 24);
  // Minimap, bottom right.
  drawMinimap(ctx, w - 196, h - 288, 170, p, m);
  // Banner.
  if (m && m.banner && m.bannerT > 0) {
    ctx.fillStyle = 'rgba(8, 16, 12, 0.6)';
    ctx.fillRect(0, h / 2 - 86, w, 132);
    ctx.fillStyle = '#e8b64c';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(m.banner.title, w / 2, h / 2 - 30);
    ctx.fillStyle = '#f5eeda';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText(m.banner.sub, w / 2, h / 2 + 6);
    ctx.fillStyle = '#cfe3d4';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(`Score ${m.score} · Credits earned ${m.credits}`, w / 2, h / 2 + 34);
  }
  // Stall + low fuel warnings.
  if (p._stalled) {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('STALL — NOSE DOWN, THROTTLE UP', w / 2, 150);
  } else if (p.fuel < 25 && p.airborne) {
    ctx.fillStyle = '#ffb02e';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText('LOW FUEL — HEAD FOR A RUNWAY', w / 2, 150);
  }
}

export function drawMenu(ctx, w, h, s) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8, 18, 12, 0.82)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8b64c';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('MERIDIAN VALLEY RUN', w / 2, h / 2 - 190);
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('Five missions. One valley. Runway 09, North Field.', w / 2, h / 2 - 152);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#cfe3d4';
  ctx.fillText('Arrows / WASD fly · Shift / Ctrl throttle · Space drop · C cockpit · G gear · F flaps · P pause', w / 2, h / 2 - 118);
  const list = s.missions;
  const rowH = 52;
  const top = h / 2 - 88;
  list.forEach((def, i) => {
    const y = top + i * rowH;
    const sel = i === s.selected;
    ctx.fillStyle = sel ? 'rgba(232, 182, 76, 0.22)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(w / 2 - 340, y, 680, 44);
    ctx.strokeStyle = sel ? '#e8b64c' : 'rgba(255,255,255,0.15)';
    ctx.strokeRect(w / 2 - 340, y, 680, 44);
    ctx.fillStyle = sel ? '#e8b64c' : '#f5eeda';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${def.name}`, w / 2 - 322, y + 28);
    ctx.fillStyle = '#cfe3d4';
    ctx.font = '14px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${def.time} · ${def.weather}`, w / 2 + 322, y + 28);
  });
  ctx.fillStyle = '#f5eeda';
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('↑ ↓ choose · Enter fly · S shop · Credits: ' + s.credits, w / 2, top + list.length * rowH + 34);
  ctx.fillStyle = '#9fc3a8';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('Meridian Field · North Field · Far Strip — every place on the map is a place you can land.', w / 2, top + list.length * rowH + 60);
}

export function drawShop(ctx, w, h, s) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8, 18, 12, 0.88)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8b64c';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('HANGAR — UPGRADES', w / 2, h / 2 - 150);
  ctx.fillStyle = '#f5eeda';
  ctx.font = '18px Georgia, serif';
  ctx.fillText(`Credits: ${s.credits}`, w / 2, h / 2 - 116);
  const rows = [
    { key: '1', name: 'Fuel tank', level: s.shop.tank, costs: [150, 250], desc: '100 → 125 → 150 litres' },
    { key: '2', name: 'Engine', level: s.shop.engine, costs: [200, 350], desc: '+12% then +25% thrust' },
    { key: '3', name: 'Handling', level: s.shop.handling, costs: [150, 300], desc: '+15% then +30% turn rate' },
  ];
  rows.forEach((r, i) => {
    const y = h / 2 - 70 + i * 64;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(w / 2 - 320, y, 640, 52);
    ctx.fillStyle = '#f5eeda';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${r.key}. ${r.name} — ${r.desc}`, w / 2 - 300, y + 32);
    ctx.textAlign = 'right';
    ctx.fillStyle = r.level >= 2 ? '#7dff8a' : '#e8b64c';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(r.level >= 2 ? 'MAX' : `${r.costs[r.level]} cr`, w / 2 + 300, y + 32);
  });
  ctx.fillStyle = '#cfe3d4';
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('1 / 2 / 3 buy · Esc back to the valley', w / 2, h / 2 + 140);
}

export function drawEnd(ctx, w, h, s) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8, 18, 12, 0.85)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = s.failed ? '#ff5a3c' : '#e8b64c';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(s.failed ? 'SORTIE LOST' : 'MISSION COMPLETE', w / 2, h / 2 - 60);
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(s.mission ? s.mission.def.payoff : '', w / 2, h / 2 - 20);
  ctx.font = '18px Georgia, serif';
  ctx.fillText(`Score ${s.mission ? s.mission.score : 0} · Credits ${s.credits} · Lives left ${s.plane.lives}`, w / 2, h / 2 + 24);
  ctx.fillStyle = '#cfe3d4';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('Enter — back to the valley · R — fly it again', w / 2, h / 2 + 64);
}
