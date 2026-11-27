// The cockpit view: a glareshield frame, eight live dials, two glass MFDs
// (moving map and engine), throttle and flap levers, a yoke — and rain
// beading on the canopy when the weather turns.
import { headingDeg } from './plane.js';

function dial(ctx, x, y, r, label, value, min, max, unit) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(10, 14, 12, 0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a94a0';
  ctx.lineWidth = 2;
  ctx.stroke();
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r - 5, a0, a0 + (a1 - a0) * frac);
  ctx.stroke();
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#f5eeda';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(na) * (r - 8), Math.sin(na) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, r * 0.45);
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`${Math.round(value)}${unit}`, 0, r * 0.72);
  ctx.restore();
}

function attitude(ctx, x, y, r, pitch, roll) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#2e6ea8';
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.save();
  ctx.rotate(roll);
  ctx.translate(0, pitch * r * 1.4);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-r, 0, r * 2, r * 2);
  ctx.fillStyle = '#f5eeda';
  ctx.fillRect(-r, -1, r * 2, 2);
  ctx.restore();
  ctx.strokeStyle = '#8a94a0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, 0);
  ctx.lineTo(r * 0.5, 0);
  ctx.stroke();
  ctx.restore();
}

export function drawCockpit(ctx, w, h, s) {
  const p = s.plane;
  const m = s.mission;
  // Glareshield: the dark frame the pilot looks over.
  ctx.fillStyle = '#14100c';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.16, h * 0.16);
  ctx.lineTo(w * 0.84, h * 0.16);
  ctx.lineTo(w, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, w * 0.05, h * 0.5);
  ctx.fillRect(w * 0.95, 0, w * 0.05, h * 0.5);
  // Canopy centre strut.
  ctx.fillStyle = 'rgba(20, 16, 12, 0.9)';
  ctx.fillRect(w / 2 - 4, 0, 8, h * 0.16);
  // Instrument panel.
  const py = h - 132;
  ctx.fillStyle = '#1a1d22';
  ctx.fillRect(0, py, w, 132);
  ctx.fillStyle = '#2a2f36';
  ctx.fillRect(0, py, w, 4);
  const dials = [
    { label: 'AIRSPEED', value: p.speed * 1.94, min: 0, max: 200, unit: ' kt' },
    { label: 'ALT', value: p.pos[1] * 3.28, min: 0, max: 2000, unit: ' ft' },
    { label: 'HDG', value: headingDeg(p), min: 0, max: 360, unit: '°' },
    { label: 'FUEL', value: p.fuel, min: 0, max: 100, unit: '%' },
    { label: 'RPM', value: p.throttle * 100, min: 0, max: 100, unit: '%' },
    { label: 'V/S', value: Math.sin(p.pitch) * p.speed * 196, min: -2000, max: 2000, unit: '' },
  ];
  const dw = Math.min(92, (w - 560) / 6);
  const gap = (w - 560 - dw * 6) / 5;
  dials.forEach((d, i) => {
    const x = 300 + dw / 2 + i * (dw + gap);
    dial(ctx, x, py + 62, dw / 2 - 4, d.label, d.value, d.min, d.max, d.unit);
  });
  attitude(ctx, w - 420, py + 62, 40, p.pitch, p.roll);
  // MFD left: moving map.
  ctx.fillStyle = '#0a1410';
  ctx.fillRect(24, py + 14, 220, 104);
  ctx.strokeStyle = '#3a6a4a';
  ctx.strokeRect(24, py + 14, 220, 104);
  ctx.fillStyle = '#7dff8a';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP — MERIDIAN VALLEY', 32, py + 30);
  ctx.strokeStyle = 'rgba(125, 255, 138, 0.7)';
  ctx.beginPath();
  ctx.moveTo(134, py + 38);
  ctx.lineTo(134, py + 108);
  ctx.stroke();
  ctx.fillStyle = '#e8b64c';
  ctx.font = '10px Georgia, serif';
  ctx.fillText('MERIDIAN', 40, py + 52);
  ctx.fillText('NORTH', 150, py + 70);
  ctx.fillText('FAR', 150, py + 100);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(134 + (p.pos[0] / 1250) * 100, py + 73 - ((p.pos[2] + 350) / 4600) * 70, 4, 0, Math.PI * 2);
  ctx.fill();
  // MFD right: engine.
  const ex = w - 244;
  ctx.fillStyle = '#0a1410';
  ctx.fillRect(ex, py + 14, 220, 104);
  ctx.strokeStyle = '#3a6a4a';
  ctx.strokeRect(ex, py + 14, 220, 104);
  ctx.fillStyle = '#7dff8a';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('ENGINE', ex + 8, py + 30);
  ctx.fillStyle = '#f5eeda';
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`FUEL ${Math.round(p.fuel)}%`, ex + 8, py + 52);
  ctx.fillText(`THR ${Math.round(p.throttle * 100)}%`, ex + 8, py + 72);
  ctx.fillText(`WATER ${p.water ? 'FULL' : 'EMPTY'}`, ex + 8, py + 92);
  ctx.fillText(`GEAR ${p.gearDown ? 'DOWN' : 'UP'} · FLAPS ${p.flaps ? 'ON' : 'OFF'}`, ex + 8, py + 110);
  // Throttle lever, left edge.
  ctx.fillStyle = '#2a2f36';
  ctx.fillRect(10, py - 70, 14, 70);
  ctx.fillStyle = '#e8b64c';
  const ty = py - 6 - p.throttle * 58;
  ctx.fillRect(6, ty, 22, 10);
  // Yoke: kept low so it never covers the dials.
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(w / 2, h + 70, 90, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h + 70, 90, Math.PI * 1.15, Math.PI * 1.35);
  ctx.stroke();
  // Rain on the canopy.
  if (s.weather === 'rain') {
    const n = 70;
    for (let i = 0; i < n; i += 1) {
      const seed = i * 137.5;
      const x = (seed * 7919) % w;
      const y = ((seed * 104729) % (h * 0.55)) + ((s.time * (20 + (i % 5) * 8)) % (h * 0.55));
      ctx.fillStyle = 'rgba(200, 220, 240, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y % (h * 0.55), 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Speed and altitude tapes, left and right of the windscreen.
  ctx.fillStyle = 'rgba(8, 16, 12, 0.72)';
  ctx.fillRect(14, h * 0.3, 86, 34);
  ctx.fillRect(w - 100, h * 0.3, 86, 34);
  ctx.fillStyle = '#f5eeda';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(p.speed * 1.94)} kt`, 22, h * 0.3 + 23);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(p.pos[1] * 3.28)} ft`, w - 22, h * 0.3 + 23);
  if (m) {
    ctx.fillStyle = 'rgba(8, 16, 12, 0.72)';
    ctx.fillRect(w / 2 - 260, h * 0.2, 520, 30);
    ctx.fillStyle = '#e8b64c';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.message, w / 2, h * 0.2 + 20);
  }
}
