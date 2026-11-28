#!/usr/bin/env node
// compare-icons.mjs
//
// HTML report comparing newly generated icons (e.g. the temp folder of
// generate-aspects.mjs) with the current icons of the repository, before
// copying them over. Each icon present on either side is shown once, its
// current and new versions side by side at the same scale, with a status:
//   changed  - both exist and differ (line endings ignored)
//   added    - only in the new folder
//   removed  - only in the current folder, in a folder the new one also has
//              (a hand-drawn icon, or one no longer generated)
//   same     - identical
//
// An overlay is drawn over its base when the base is named after the
// overlay's folder (boxes/double/D_left.svg over boxes/double.svg), each
// side over its own base.
//
// Usage:
//   node compare-icons.mjs --new <dir> [options]
//
// Options:
//   --new <dir>     Folder of the new icons (required)
//   --old <dir>     Folder of the current icons (default: icons/fr)
//   --out <file>    Report file (default: tools/compare-icons.html)
//   -h, --help      Show this help
//
// The text of icons not yet optimized (TIV-R digits, GIVRE...) is drawn with
// the fonts of tools/aspects/fonts, embedded in the report.
//
// The HTML/CSS/JS template lives in lib/compare-template.{html,css,js}.

import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

import {
  DEFAULT_SVG_ROOT,
  TOOLS_DIR,
  color,
  escHtml as esc,
  parseSvgOpenTag,
  parseViewBox,
  toPosix,
  walkFiles,
} from './lib/shared.mjs';
import { fontFaceRules } from './lib/font-faces.mjs';
import { renderReport } from './lib/report-template.mjs';
import { canInline, renderSprite, symbolIdOf, toSymbol } from './lib/svg-sprite.mjs';

const DEFAULT_OUT = join(TOOLS_DIR, 'compare-icons.html');

// Largest drawing of a side, in pixels (both sides share the same scale)
const THUMB_WIDTH = 190;
const THUMB_HEIGHT = 190;

const HELP = `
Icon comparison report

Usage:
  node tools/compare-icons.mjs --new <dir> [options]

Options:
  --new <dir>     Folder of the new icons (required)
  --old <dir>     Folder of the current icons (default: icons/fr)
  --out <file>    Report file (default: tools/compare-icons.html)
  -h, --help      Show this help

Example:
  node tools/icons.mjs aspects --group boxes
  node tools/compare-icons.mjs --new <temp folder printed by aspects>
`;

const STATUS_LABELS = {
  changed: 'Changed',
  added: 'New',
  removed: 'Only in current',
  same: 'Identical',
};

function parseArgs(argv) {
  const opts = { newRoot: null, oldRoot: DEFAULT_SVG_ROOT, out: DEFAULT_OUT };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '--new': opts.newRoot = argv[++i]; break;
      case '--old': opts.oldRoot = argv[++i]; break;
      case '--out': opts.out = argv[++i]; break;
      case '-h':
      case '--help': return { help: true };
      default: return { error: `Unknown option: ${arg}` };
    }
  }
  if (!opts.newRoot) return { error: '--new <dir> is required' };
  return { opts };
}

/** Relative paths (posix) of the SVG files under root. */
async function listIcons(root) {
  const files = [];
  for await (const file of walkFiles(root, { ext: '.svg' })) files.push(toPosix(relative(root, file)));
  return files;
}

/** Source, viewBox string and size of an icon, or null when it does not exist. */
async function loadIcon(root, rel) {
  let source;
  try { source = await readFile(join(root, rel), 'utf8'); }
  catch { return null; }
  const viewBox = parseSvgOpenTag(source)?.viewBox ?? null;
  const box = parseViewBox(viewBox);
  return { source, viewBox, width: box?.w ?? 0, height: box?.h ?? 0 };
}

const normalize = (text) => text.replace(/\r\n/g, '\n').trimEnd();

/** Pairs of icons with their status, sorted by path. */
async function comparePairs(oldRoot, newRoot) {
  const newPaths = await listIcons(newRoot);
  const newDirs = new Set(newPaths.map((rel) => dirname(rel)));
  const oldPaths = (await listIcons(oldRoot)).filter((rel) => newDirs.has(dirname(rel)));
  const paths = [...new Set([...newPaths, ...oldPaths])].sort((a, b) => a.localeCompare(b, 'en'));

  const pairs = [];
  for (const rel of paths) {
    const current = await loadIcon(oldRoot, rel);
    const next = await loadIcon(newRoot, rel);
    const status = !current ? 'added'
      : !next ? 'removed'
        : normalize(current.source) === normalize(next.source) ? 'same' : 'changed';
    const sameBase = (icon, base) => base && icon && base.viewBox === icon.viewBox ? base : null;
    pairs.push({
      rel, status, current, next,
      currentBase: sameBase(current, await baseOf(oldRoot, rel)),
      nextBase: sameBase(next, await baseOf(newRoot, rel)),
    });
  }
  return pairs;
}

/** Base icon of an overlay: the icon named after its folder, or null. */
const baseOf = (root, rel) => (dirname(rel) === '.' ? null : loadIcon(root, `${dirname(rel)}.svg`));

/** Symbol id of an icon, its <symbol> added to the sprite once. */
function symbolOf(key, icon, symbols) {
  const id = symbolIdOf(key);
  if (!symbols.has(id)) symbols.set(id, toSymbol(id, icon.source, icon.viewBox));
  return id;
}

/** One side of a card: the icon (over its base) drawn at the card scale, or a placeholder. */
function sideHtml(label, key, icon, base, scale, symbols) {
  if (!icon) return `<div class="side"><div class="label">${label}</div><div class="thumb"><span class="none">None</span></div></div>`;
  const w = Math.max(1, Math.round(icon.width * scale));
  const h = Math.max(1, Math.round(icon.height * scale));
  let drawing;
  if (canInline(icon.source) && (!base || canInline(base.source))) {
    const layers = [base && symbolOf(`${key}#base`, base, symbols), symbolOf(key, icon, symbols)].filter(Boolean);
    drawing = `<svg width="${w}" height="${h}">${layers.map((id) => `<use href="#${id}"/>`).join('')}</svg>`;
  } else {
    const data = Buffer.from(icon.source).toString('base64');
    drawing = `<img width="${w}" height="${h}" alt="" src="data:image/svg+xml;base64,${data}">`;
  }
  const vb = icon.width && icon.height ? `${icon.width} x ${icon.height}` : 'no viewBox';
  return `<div class="side"><div class="label">${label} - ${esc(vb)}</div><div class="thumb">${drawing}</div></div>`;
}

function renderHtml(pairs, oldRoot, newRoot) {
  const symbols = new Map();
  const cards = pairs.map(({ rel, status, current, next, currentBase, nextBase }) => {
    const sized = [current, next].filter((icon) => icon && icon.width && icon.height);
    const scale = Math.min(...sized.map((icon) => Math.min(THUMB_WIDTH / icon.width, THUMB_HEIGHT / icon.height)), 1);
    return [
      `<article class="card ${status}" data-status="${status}" data-path="${esc(rel)}">`,
      `  <div class="path">${esc(rel)}</div>`,
      `  <div class="status">${STATUS_LABELS[status]}</div>`,
      `  <div class="pair">`,
      `    ${sideHtml('Current', `old/${rel}`, current, currentBase, scale, symbols)}`,
      `    ${sideHtml('New', `new/${rel}`, next, nextBase, scale, symbols)}`,
      `  </div>`,
      `</article>`,
    ].join('\n');
  }).join('\n');

  const counts = Object.fromEntries(Object.keys(STATUS_LABELS).map((s) => [s, pairs.filter((p) => p.status === s).length]));
  return renderReport('compare-template', {
    TITLE: esc(toPosix(relative(dirname(oldRoot), oldRoot))),
    OLD_ROOT: esc(oldRoot),
    NEW_ROOT: esc(newRoot),
    CHANGED: counts.changed,
    ADDED: counts.added,
    REMOVED: counts.removed,
    SAME: counts.same,
    CARDS: cards,
    SPRITE: renderSprite([...symbols.values()]),
    FONTS: fontFaceRules(),
  });
}

async function isDirectory(dir) {
  try { return (await stat(dir)).isDirectory(); }
  catch { return false; }
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(HELP);
    return 0;
  }
  if (parsed.error) {
    console.error(color.red(parsed.error));
    console.log(HELP);
    return 1;
  }

  const oldRoot = resolve(parsed.opts.oldRoot);
  const newRoot = resolve(parsed.opts.newRoot);
  for (const dir of [oldRoot, newRoot]) {
    if (!(await isDirectory(dir))) {
      console.error(color.red(`Not a folder: ${dir}`));
      return 1;
    }
  }

  const pairs = await comparePairs(oldRoot, newRoot);
  await writeFile(parsed.opts.out, renderHtml(pairs, oldRoot, newRoot), 'utf8');

  const by = (status) => pairs.filter((p) => p.status === status).length;
  console.log(`${by('changed')} changed, ${by('added')} new, ${by('removed')} only in current, ${by('same')} identical`);
  console.log(color.cyan(`Report: ${resolve(parsed.opts.out)}`));
  return 0;
}

process.exitCode = await main();
