// Procedural imaging "modalities" for the home hero, each an intensity field
// I(u, v) in [0, 1] over normalised coords u, v in [-1, 1].
// All generated in code (no image assets). Pure logic so it can be rendered
// headlessly for previews.

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - k * dx, py - ay - k * dy);
}

// 1. Brain MRI, axial T1-like slice
function brain() {
  return (u, v) => {
    const ex = u / (0.7 + 0.05 * v);
    const ey = v / 0.9;
    const r = Math.hypot(ex, ey);
    const th = Math.atan2(ey, ex);
    const rb = 0.93 + 0.022 * Math.sin(11 * th) + 0.014 * Math.sin(23 * th + 1.3);
    if (r > 1.04) return 0;
    if (r > 0.985) return 0.42; // skull
    if (r > rb) return 0.06; // CSF
    if (Math.abs(u) < 0.02 && Math.abs(v) > 0.42) return 0.06; // fissure
    for (const sgn of [-1, 1]) {
      const x = u - sgn * (0.07 + 0.45 * v * v);
      if ((x / 0.055) ** 2 + ((v + 0.04) / 0.32) ** 2 < 1) return 0.04; // ventricles
    }
    for (const sgn of [-1, 1]) {
      if (((u - sgn * 0.27) / 0.1) ** 2 + ((v - 0.06) / 0.17) ** 2 < 1) return 0.55; // deep nuclei
    }
    const depth = rb - r;
    const sulcus = Math.sin(11 * th + 0.5) > 0.8 || Math.sin(23 * th + 2.1) > 0.9;
    if (depth < 0.17 && sulcus) return 0.1;
    if (depth < 0.12) return 0.48; // grey matter
    return 0.88; // white matter
  };
}

// 2. Cardiac MRI, short-axis slice with an enhanced (LGE) scar segment
function cardiac() {
  return (u, v) => {
    const bx = u / 0.95;
    const by = (v - 0.05) / 0.72;
    const br = Math.hypot(bx, by);
    if (br > 1) return 0;
    if (br > 0.9) return 0.62; // subcutaneous fat
    // Spine
    if (Math.hypot(u, v - 0.62) < 0.1) return 0.7;
    // Lungs (dark) either side
    for (const sgn of [-1, 1]) {
      if (((u - sgn * 0.7) / 0.2) ** 2 + ((v + 0.02) / 0.4) ** 2 < 1) return 0.04;
    }
    // Left ventricle: bright blood pool, darker myocardium ring
    const lx = u - 0.12;
    const ly = v + 0.02;
    const lr = Math.hypot(lx, ly);
    const lth = Math.atan2(ly, lx);
    if (lr < 0.2) return 0.92;
    if (lr < 0.34) {
      const scar = lth > 0.5 && lth < 1.5 && lr > 0.24; // enhanced subendocardial scar
      return scar ? 1 : 0.3;
    }
    // Right ventricle crescent wrapping the LV
    if (((u + 0.1) / 0.46) ** 2 + ((v + 0.02) / 0.33) ** 2 < 1 && lr > 0.38 && u < 0.05) return 0.82;
    return 0.34; // mediastinum / soft tissue
  };
}

// 3. Lung CT, coronal view with a segmented branching airway tree
function lung(seed = 11) {
  const rand = rng(seed);
  const segs = [];
  function grow(x, y, angle, len, width, depth) {
    const x2 = x + Math.cos(angle) * len;
    const y2 = y + Math.sin(angle) * len;
    segs.push([x, y, x2, y2, width]);
    if (depth === 0) return;
    const spread = 0.3 + rand() * 0.18;
    const shrink = 0.76 + rand() * 0.08;
    // Children fan out but lean back toward "down", so the tree fills the lungs
    const lean = (a) => a + (Math.PI / 2 - a) * 0.22;
    grow(x2, y2, lean(angle - spread), len * shrink, width * 0.72, depth - 1);
    grow(x2, y2, lean(angle + spread * (0.8 + rand() * 0.4)), len * shrink * (0.85 + rand() * 0.2), width * 0.72, depth - 1);
  }
  const down = Math.PI / 2;
  segs.push([0, -0.98, 0, -0.4, 0.035]); // trachea
  grow(0, -0.4, down + 0.75, 0.26, 0.028, 7); // main bronchi
  grow(0, -0.4, down - 0.7, 0.28, 0.028, 7);

  return (u, v) => {
    const bx = u / 0.97;
    const by = (v - 0.05) / 0.95;
    const br = Math.hypot(bx, by);
    if (br > 1) return 0;
    let dmin = 1;
    for (const [ax, ay, cx, cy, w] of segs) {
      // Cheap bounding-box reject before the exact distance
      const pad = w + 0.02;
      if (u < Math.min(ax, cx) - pad || u > Math.max(ax, cx) + pad) continue;
      if (v < Math.min(ay, cy) - pad || v > Math.max(ay, cy) + pad) continue;
      const d = segDist(u, v, ax, ay, cx, cy) - w;
      if (d < dmin) dmin = d;
      if (dmin < 0) return 0.95; // airway lumen highlighted
    }
    if (dmin < 0.012) return 0.6; // airway wall
    for (const sgn of [-1, 1]) {
      const lx = (u - sgn * 0.44) / 0.38;
      const ly = (v - 0.12) / 0.74;
      if (lx * lx + ly * ly < 1) {
        // Parenchyma with faint reticular (fibrotic) texture
        const tex = Math.sin(u * 47 + Math.sin(v * 13) * 3) * Math.sin(v * 41 + Math.sin(u * 11) * 3);
        return tex > 0.75 ? 0.16 : 0.05;
      }
    }
    if (br > 0.9) return 0.5;
    return 0.32; // mediastinum and chest wall
  };
}

// 4. Digital pathology, H&E-like tissue with glands and nuclei
function pathology(seed = 23) {
  const rand = rng(seed);
  const glands = [];
  for (let tries = 0; glands.length < 6 && tries < 600; tries++) {
    const g = { x: rand() * 1.4 - 0.7, y: rand() * 1.4 - 0.7, rx: 0.18 + rand() * 0.1, ry: 0.13 + rand() * 0.08, a: rand() * Math.PI };
    if (Math.hypot(g.x, g.y) > 0.72) continue;
    if (glands.some((o) => Math.hypot(o.x - g.x, o.y - g.y) < o.rx + g.rx + 0.08)) continue;
    glands.push(g);
  }
  const nuclei = [];
  for (let i = 0; i < 260; i++) nuclei.push([rand() * 2 - 1, rand() * 2 - 1, 0.018 + rand() * 0.014]);

  return (u, v) => {
    const r = Math.hypot(u, v);
    const th = Math.atan2(v, u);
    if (r > 0.92 + 0.06 * Math.sin(5 * th) + 0.03 * Math.sin(13 * th)) return 0;
    for (const g of glands) {
      const x = u - g.x;
      const y = v - g.y;
      const xr = (x * Math.cos(g.a) + y * Math.sin(g.a)) / g.rx;
      const yr = (-x * Math.sin(g.a) + y * Math.cos(g.a)) / g.ry;
      const e = xr * xr + yr * yr;
      if (e < 0.4) return 0.02; // lumen
      if (e < 1) {
        // Epithelium: palisade of nuclei around the lumen
        const ang = Math.atan2(yr, xr);
        return Math.sin(ang * 18) > -0.2 ? 0.88 : 0.5;
      }
    }
    for (const [nx, ny, nr] of nuclei) if (Math.hypot(u - nx, v - ny) < nr) return 0.8;
    return 0.24; // stroma
  };
}

// 5. Cell microscopy, fluorescent cells with nuclei (one dividing)
function cells(seed = 5) {
  const rand = rng(seed);
  const list = [];
  for (let tries = 0; list.length < 8 && tries < 900; tries++) {
    const c = { x: rand() * 1.5 - 0.75, y: rand() * 1.5 - 0.75, r: 0.2 + rand() * 0.1, ph: rand() * 6, k: 3 + Math.floor(rand() * 3) };
    if (Math.hypot(c.x, c.y) > 0.85) continue;
    if (list.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < (o.r + c.r) * 1.05)) continue;
    c.nx = (rand() - 0.5) * c.r * 0.5;
    c.ny = (rand() - 0.5) * c.r * 0.5;
    c.split = list.length === 2;
    list.push(c);
  }
  return (u, v) => {
    for (const c of list) {
      const x = u - c.x;
      const y = v - c.y;
      const d = Math.hypot(x, y);
      const edge = c.r * (1 + 0.16 * Math.sin(c.k * Math.atan2(y, x) + c.ph));
      if (d > edge) continue;
      if (c.split) {
        if (Math.hypot(x - c.r * 0.35, y) < c.r * 0.28 || Math.hypot(x + c.r * 0.35, y) < c.r * 0.28) return 0.95;
      } else if (Math.hypot((x - c.nx) / 1.2, y - c.ny) < c.r * 0.42) return 0.95; // nucleus
      return d > edge * 0.86 ? 0.55 : 0.32; // membrane rim, cytoplasm
    }
    return 0;
  };
}

// Order matters for first paint: the cheap fields are on screen first, the costly
// lung and pathology panels are built in idle time before they drift into view.
export const MODALITIES = [brain(), cardiac(), cells(), pathology(), lung()];

// Rasterise one modality into a halftone dot grid of the given pixel size
export function rasterise(field, size, spacing) {
  const n = Math.floor(size / spacing);
  const off = (size - (n - 1) * spacing) / 2;
  const dots = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = off + i * spacing;
      const y = off + j * spacing;
      const I = field((x / size) * 2 - 1, (y / size) * 2 - 1);
      if (I > 0.03) dots.push({ x, y, I });
    }
  }
  return dots;
}
