// Compares two bitmaps of the same size, 4 bytes per pixel in BGRA order (as Electron's
// nativeImage.toBitmap gives them). Returns the pixels that differ at all, those that
// differ beyond `fuzz` (0-1), and a map: `a` faded, pixels beyond `fuzz` in red.
// The `fuzz` rule is the one `magick compare -fuzz` 7.1 uses (measured, docs/historico.md):
// some channel differs by more than fuzz·√2 of the range.
export function diffBitmaps(a, b, fuzz) {
  const limit = fuzz * Math.SQRT2 * 255;
  const map = Buffer.alloc(a.length);
  let exact = 0;
  let fuzzy = 0;
  for (let i = 0; i < a.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a[i + c] - b[i + c]));
    if (d) exact++;
    if (d > limit) {
      fuzzy++;
      map.set([0, 0, 255, 255], i);
    } else {
      for (let c = 0; c < 3; c++) map[i + c] = 255 - (255 - a[i + c]) / 4;
      map[i + 3] = 255;
    }
  }
  return { exact, fuzzy, map };
}

const red = (map, i) => map[i] === 0 && map[i + 1] === 0 && map[i + 2] === 255;

// Boxes around the red pixels of a `diffBitmaps` map `width` px wide, joined when they fall
// in touching `cell`×`cell` squares: [{x, y, width, height, px, density}], most pixels first.
// Text antialias comes out as thin strips (low density); a block out of place, dense.
export function diffRegions(map, width, cell = 16) {
  const height = map.length / 4 / width;
  const [cw, ch] = [Math.ceil(width / cell), Math.ceil(height / cell)];
  const n = cw * ch;
  const [count, x0, y0, x1, y1] = [new Uint32Array(n), new Int32Array(n).fill(width), new Int32Array(n).fill(height), new Int32Array(n), new Int32Array(n)];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!red(map, (y * width + x) * 4)) continue;
      const c = Math.floor(y / cell) * cw + Math.floor(x / cell);
      count[c]++;
      x0[c] = Math.min(x0[c], x), y0[c] = Math.min(y0[c], y), x1[c] = Math.max(x1[c], x), y1[c] = Math.max(y1[c], y);
    }
  const seen = new Uint8Array(n);
  const regions = [];
  for (let s = 0; s < n; s++) {
    if (!count[s] || seen[s]) continue;
    const r = { x0: width, y0: height, x1: 0, y1: 0, px: 0 };
    seen[s] = 1;
    for (const stack = [s]; stack.length; ) {
      const c = stack.pop();
      r.px += count[c];
      r.x0 = Math.min(r.x0, x0[c]), r.y0 = Math.min(r.y0, y0[c]), r.x1 = Math.max(r.x1, x1[c]), r.y1 = Math.max(r.y1, y1[c]);
      const [cx, cy] = [c % cw, Math.floor(c / cw)];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [cx + dx, cy + dy];
          const k = ny * cw + nx;
          if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && count[k] && !seen[k]) (seen[k] = 1), stack.push(k);
        }
    }
    const [w, h] = [r.x1 - r.x0 + 1, r.y1 - r.y0 + 1];
    regions.push({ x: r.x0, y: r.y0, width: w, height: h, px: r.px, density: r.px / (w * h) });
  }
  return regions.sort((a, b) => b.px - a.px);
}

// Draws a 2 px blue outline around each box on the map, outside the box where there is room.
export function outlineRegions(map, width, boxes) {
  const height = map.length / 4 / width;
  const dot = (x, y) => x >= 0 && y >= 0 && x < width && y < height && map.set([255, 0, 0, 255], (y * width + x) * 4);
  for (const b of boxes)
    for (let t = 1; t <= 2; t++) {
      const [l, r, top, bot] = [b.x - t, b.x + b.width - 1 + t, b.y - t, b.y + b.height - 1 + t];
      for (let x = l; x <= r; x++) dot(x, top), dot(x, bot);
      for (let y = top; y <= bot; y++) dot(l, y), dot(r, y);
    }
  return map;
}
