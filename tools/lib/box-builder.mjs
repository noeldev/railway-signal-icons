// box-builder.mjs
// Builds the drawing of a light box (TI66) from its spec entry: housing,
// front, displays, bolts and mounting base, drawn with plain rect and circle
// elements so the result stays easy to read. The drawing is the <g id="box">
// group of the box template; everything else in the template (letters,
// symbols, aspects) is hand-authored. Optimization (SVGO) is left to
// optimize-svg.mjs, at publication time.

const DEFAULT_SIDE_BOLTS_HIGH = 3;
const DEFAULT_SIDE_BOLTS_LOW = 2;
const HIGH_DISPLAY = 450;
const SIDE_BOLT_INSET = 60;
const BOLT_GRID = 5;

/** Positions of n bolts spread over [start, start + length], symmetric, on a 5 grid. */
function spread(start, length, n) {
  const centre = start + length / 2;
  const positions = [];
  for (let i = 0; i < n; i++) {
    const offset = (length * (2 * i + 1)) / (2 * n) - length / 2;
    const snapped = Math.round(Math.abs(offset) / BOLT_GRID) * BOLT_GRID;
    positions.push(centre + Math.sign(offset) * snapped);
  }
  return positions;
}

/** Positions of n bolts centred on [start, start + length], `spacing` apart. */
function pitch(start, length, n, spacing) {
  const centre = start + length / 2;
  return Array.from({ length: n }, (_, i) => centre + (i - (n - 1) / 2) * spacing);
}

/** Positions of n bolts evenly from `inset` after start to `inset` before the end. */
function betweenInsets(start, length, n, inset) {
  if (n === 1) return [start + length / 2];
  const step = (length - 2 * inset) / (n - 1);
  return Array.from({ length: n }, (_, i) => start + inset + i * step);
}

/**
 * Horizontal positions of the bolts above and below the displays: at given
 * positions from the displays' left edge (boltsAt), spread over all the
 * displays (boltsAcross), or per display (bolts, with boltInset or
 * boltSpacing).
 */
function horizontalBoltXs(box, inset, displaysWidth, displayXs) {
  if (box.boltsAt) return box.boltsAt.map((x) => inset + x);
  if (box.boltsAcross) return spread(inset, displaysWidth, box.boltsAcross);
  return displayXs.flatMap(([dx, w], i) => {
    const n = (box.bolts ?? [])[i] ?? 0;
    if (box.boltInset !== undefined) return betweenInsets(dx, w, n, box.boltInset);
    return box.boltSpacing ? pitch(dx, w, n, box.boltSpacing) : spread(dx, w, n);
  });
}

/** Vertical positions of the side bolts along a display of the given height. */
function sideBoltRows(displayTop, height, count) {
  if (count <= 0) return [];
  if (count === 1) return [displayTop + height / 2];
  if (count === 2) return [displayTop + height / 4, displayTop + (3 * height) / 4];
  const first = displayTop + SIDE_BOLT_INSET;
  const last = displayTop + height - SIDE_BOLT_INSET;
  const step = (last - first) / (count - 1);
  return Array.from({ length: count }, (_, i) => first + i * step);
}

const rect = (x, y, width, height, attrs = '') =>
  `    <rect x="${x}" y="${y}" width="${width}" height="${height}"${attrs} />`;

const circle = (cx, cy, r) =>
  `      <circle cx="${cx}" cy="${cy}" r="${r}" />`;

/**
 * Returns { width, height, markup } for one box, markup being its
 * <g id="box"> group, indented for a template's root.
 * @param {object} box    spec entry (see tools/boxes/spec.json)
 * @param {object} frame  shared frame geometry
 * @param {object} colors shared colors
 */
export function buildBox(box, frame, colors) {
  const top = box.top ?? frame.top;
  const gap = box.gap ?? frame.gap;
  const height = box.height;
  const hasBase = box.base !== false;
  const front = box.front ?? colors.front;

  const displaysWidth = box.displays.reduce((sum, w) => sum + w, 0) + gap * (box.displays.length - 1);
  const inset = frame.side + frame.margin;
  const width = 2 * inset + displaysWidth;
  const housingHeight = top + frame.margin + height + frame.margin;
  const totalHeight = housingHeight + (hasBase ? frame.base : 0);
  const displayTop = top + frame.margin;

  const lines = [];
  lines.push('  <g id="box">');
  lines.push('    <!-- Housing and front -->');
  lines.push(rect(0, 0, width, housingHeight, ` fill="${colors.housing}"`));
  lines.push(rect(frame.side, top, width - 2 * frame.side, housingHeight - top, ` fill="${front}"`));

  if (box.panel) {
    lines.push(rect(inset, displayTop, displaysWidth, height, ` fill="${box.panel}"`));
  }

  lines.push('    <!-- Displays -->');
  let x = inset;
  const displayXs = [];
  for (const w of box.displays) {
    lines.push(rect(x, displayTop, w, height, ` fill="${colors.display}"`));
    displayXs.push([x, w]);
    x += w + gap;
  }

  // Horizontal bolts, in the margin above and below the displays
  const boltXs = horizontalBoltXs(box, inset, displaysWidth, displayXs);
  const sideCount = box.sideBolts ?? (height >= HIGH_DISPLAY ? DEFAULT_SIDE_BOLTS_HIGH : DEFAULT_SIDE_BOLTS_LOW);
  const sideYs = sideBoltRows(displayTop, height, sideCount);
  // The bolts of the margin sit a little closer to the displays than to the housing
  const sideXs = [inset - frame.boltGap, width - inset + frame.boltGap];
  const topY = displayTop - frame.boltGap;
  const bottomY = displayTop + height + frame.boltGap;

  // A column of bolts also runs down every gap wide enough to hold one
  const gapXs = gap >= frame.margin
    ? displayXs.slice(0, -1).map(([dx, w]) => dx + w + gap / 2)
    : [];
  const bolts = [
    ...boltXs.flatMap((bx) => [[bx, topY], [bx, bottomY]]),
    ...[...sideXs, ...gapXs].flatMap((sx) => sideYs.map((sy) => [sx, sy])),
  ];
  if (bolts.length > 0) {
    lines.push('    <!-- Bolts -->');
    lines.push(`    <g fill="${colors.bolt}">`);
    for (const [cx, cy] of bolts) lines.push(circle(cx, cy, frame.boltRadius));
    lines.push('    </g>');
  }

  if (hasBase) {
    // The stroke is drawn inside the base outline: inset by half its width
    const strokeWidth = 2;
    const half = strokeWidth / 2;
    lines.push('    <!-- Mounting base -->');
    lines.push(rect(half, housingHeight + half, width - strokeWidth, frame.base - strokeWidth,
      ` fill="${colors.base}" stroke="${colors.baseStroke}" stroke-width="${strokeWidth}"`));
    const baseXs = box.baseBolts === 'centre'
      ? [width / 2 - 115, width / 2 + 115]
      : [frame.baseBoltInset, width - frame.baseBoltInset];
    const baseYs = [housingHeight + 20, housingHeight + frame.base - 20];
    lines.push(`    <g fill="${colors.baseBolt}">`);
    for (const bx of baseXs) for (const by of baseYs) lines.push(circle(bx, by, frame.baseBoltRadius));
    lines.push('    </g>');
  }

  lines.push('  </g>');
  return { width, height: totalHeight, markup: lines.join('\r\n') };
}
