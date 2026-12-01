// Horizontal carousel of imaging modalities drifting left -> right behind the
// hero. Pure logic so it can be stepped headlessly for previews.
import { MODALITIES, rasterise } from './hero-modalities.js';

// Golden-ratio proportions: panel = 0.618 x hero height, gap = 0.382 x panel
const PHI = 0.618;

export function createCarousel(width, height) {
  const panel = Math.round(Math.max(260, Math.min(480, height * PHI)));
  const spacing = Math.max(5, Math.round(panel / 80)); // ~80 dots across a panel
  const gap = Math.round(panel * (1 - PHI));
  const pitch = panel + gap;
  const loop = pitch * MODALITIES.length;
  const top = (height - panel) / 2;
  const speed = pitch / 20; // px per second: one panel every ~20 s
  const maxR = spacing * 0.4;

  // Rasterised lazily: visible panels on demand, the rest via warm() when idle
  const panels = MODALITIES.map(() => null);
  const ensure = (k) => (panels[k] ??= rasterise(MODALITIES[k], panel, spacing));
  function warm() {
    const k = panels.indexOf(null);
    if (k === -1) return false;
    ensure(k);
    return true;
  }

  // Dots for time t (seconds): [{x, y, r}]
  function frame(t) {
    const dots = [];
    const shift = (t * speed) % loop;
    for (let k = 0; k < panels.length; k++) {
      const x0 = ((k * pitch + shift) % loop) - pitch;
      if (x0 > width || x0 + panel < 0) continue;
      for (const d of ensure(k)) {
        const x = x0 + d.x;
        const r = maxR * d.I;
        if (r < 0.3 || x < -r || x > width + r) continue;
        dots.push({ x, y: top + d.y, r });
      }
    }
    return dots;
  }

  return { frame, warm };
}
