#!/usr/bin/env node
// render-node.mjs
// Renders the signals of OSM nodes, or of hand-written tag sets, as one SVG
// (or PNG) image. The signal definitions (signals/fr.yaml) give the icons
// of every signal, read from the source icons (icons/); the unknown signal
// and the cross of a deactivated signal come from tools/render-assets. The
// output embeds the icons it uses so it stays viewable on its own. Scenes
// (nodes or tag sets) are drawn side by side, each signal (feature) of a
// scene is its own <g>. With --page-rows, the rows of scenes are split into
// pages of the same size, one image each, ready to be published one after
// the other. A node shows one pile of at most MAX_FEATURES rows (inline
// features side by side, other features alone), filtered by the selected
// signal categories.
//
// Usage:
//   node tools/render-node.mjs <node id>... [options]
//   node tools/render-node.mjs --tags-file <file> [options]
//   node tools/render-node.mjs --tag <key=value>... [options]

import fs from 'node:fs';
import path from 'node:path';

import { DEFAULT_SIGNALS_FILE, ICONS_ROOT, TOOLS_DIR, color, relToProject } from './lib/shared.mjs';
import { MAX_FEATURES, loadSignalConfig, matchSignals, groupRows } from './lib/signal-matcher.mjs';
import { composeSvg } from './lib/icon-composer.mjs';
import { fetchNodeTags } from './lib/osm-api.mjs';

const DEFAULT_BACKGROUND = '#e0e0e0';
// Maximum image width in map pixels before wrapping to a new row.
const DEFAULT_WIDTH = 400;
// Ready-made tag files: a --tags-file not found as given is looked up here.
const EXAMPLES_DIR = path.join(TOOLS_DIR, 'render-examples');
// Icons of the renderer itself: unknown signal, deactivated cross.
const RENDER_ASSETS_DIR = path.join(TOOLS_DIR, 'render-assets');
// Template fonts, so that icons still holding <text> render in a PNG.
const FONTS_DIR = path.join(TOOLS_DIR, 'aspects', 'fonts');

const HELP = `
Usage: node tools/render-node.mjs [<node id>...] [options]

Scenes (at least one source is required; scenes are drawn side by side):
  <node id>           OSM node whose tags are read from the OSM API
  --tags-file <file>  Tag sets read from a file: a JSON object of tags, an
                      array of { "name": ..., "tags": {...} }, an object of
                      name -> tags, or plain "key=value" lines (one set).
                      A file not found as given is read from
                      tools/render-examples (e.g. compositions.json)
  --tag <key=value>   Tag added to (or overriding) every scene; alone, it
                      builds a single scene. Repeatable
  --aspect <values>   Aspects shown as lit, ";"-separated (e.g. FR:A or
                      FR:A;FR:ID2): each signal lights the given aspects
                      found in its :states. With this repository's YAML,
                      masking stays driven by the full :states (through a
                      test-only :lit tag); with a YAML without :lit (ORM
                      fork), the aspects replace :states. A per-scene
                      "aspect" field in --tags-file wins over this for
                      that scene. Test tool only.

Options:
  --category <names>  Comma-separated signal categories to show (main,
                      distant, speed, ...; default: all)
  --scale <n>         Display size multiplier of the map pixel size (default: 10)
  --width <px>        Maximum image width in map pixels; scenes wrap to a new
                      row past it, 0 for a single row (default: ${DEFAULT_WIDTH})
  --page-rows <n>     Page height, as the tallest run of n rows of scenes:
                      a page takes every row that fits in it, and every
                      page is written as <out>-1, <out>-2... all of the
                      same size (default: 0, one image)
  --background <c>    Background color, drawn with a soft shadow under each
                      signal, or "none" for transparent (default: ${DEFAULT_BACKGROUND})
  --no-labels         No name below the scenes, their room kept so the pages
                      are the same as with names (images to publish)
  --png               Write a PNG instead of an SVG (also implied by --out *.png)
  --out <file>        Output file (default: the tags file name, or the first
                      scene name, with .svg|.png)
  --verbose           Also list the fallback sections that match but are not
                      used (a more general section behind the one drawn)
  --yaml <file>       Signal definitions (default: ${relToProject(DEFAULT_SIGNALS_FILE)})
  --symbols <dir>     Icon tree, searched in the order given. Repeatable
                      (default: icons, then tools/render-assets)
  -h, --help          Show this help
`;

function parseTagAssignment(text) {
  const index = text.indexOf('=');
  if (index <= 0) throw new Error(`invalid tag "${text}" (expected key=value)`);
  return [text.slice(0, index).trim(), text.slice(index + 1).trim()];
}

function parseArgs(argv) {
  const opts = {
    nodeIds: [], tagsFiles: [], tags: {}, aspect: null, categories: null, scale: 10, width: DEFAULT_WIDTH, pageRows: 0, background: DEFAULT_BACKGROUND,
    labels: true, png: false, verbose: false, out: null, yaml: null, symbols: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tags-file') opts.tagsFiles.push(argv[++i]);
    else if (a === '--tag') { const [k, v] = parseTagAssignment(argv[++i] ?? ''); opts.tags[k] = v; }
    else if (a === '--aspect') opts.aspect = argv[++i];
    else if (a === '--category') opts.categories = (argv[++i] ?? '').split(',').map((c) => c.trim()).filter(Boolean);
    else if (a === '--scale') opts.scale = Number(argv[++i]);
    else if (a === '--width') opts.width = Number(argv[++i]);
    else if (a === '--page-rows') opts.pageRows = Number(argv[++i]);
    else if (a === '--background') { const c = argv[++i]; opts.background = c === 'none' ? null : c; }
    else if (a === '--no-labels') opts.labels = false;
    else if (a === '--png') opts.png = true;
    else if (a === '--verbose') opts.verbose = true;
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--yaml') opts.yaml = argv[++i];
    else if (a === '--symbols') opts.symbols.push(argv[++i]);
    else if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
    else if (/^\d+$/.test(a)) opts.nodeIds.push(a);
    else throw new Error(`Unknown option: ${a}`);
  }
  if (opts.nodeIds.length === 0 && opts.tagsFiles.length === 0 && Object.keys(opts.tags).length === 0) {
    throw new Error('a node id, --tags-file or --tag is required');
  }
  if (!Number.isFinite(opts.scale) || opts.scale <= 0) throw new Error('invalid --scale value');
  if (!Number.isFinite(opts.width) || opts.width < 0) throw new Error('invalid --width value');
  if (!Number.isInteger(opts.pageRows) || opts.pageRows < 0) throw new Error('invalid --page-rows value');
  if (opts.out && path.extname(opts.out).toLowerCase() === '.png') opts.png = true;
  opts.tagsFiles = opts.tagsFiles.map(resolveTagsFile);
  if (!opts.yaml) opts.yaml = DEFAULT_SIGNALS_FILE;
  if (opts.symbols.length === 0) opts.symbols = [ICONS_ROOT];
  // Always last, so that the renderer icons are found whatever the trees.
  opts.symbols.push(RENDER_ASSETS_DIR);
  return opts;
}

// A tags file as given (relative to the current folder), or else in the
// ready-made examples.
function resolveTagsFile(file) {
  if (!file) throw new Error('--tags-file needs a file name');
  if (fs.existsSync(file)) return file;
  const example = path.join(EXAMPLES_DIR, file);
  if (fs.existsSync(example)) return example;
  throw new Error(`tags file not found: ${file} (nor in ${relToProject(EXAMPLES_DIR)})`);
}

const isTagObject = (value) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.values(value).every((v) => typeof v === 'string');

// Scenes of one tags file (see HELP for the accepted forms). A scene may
// carry an optional "aspect" field (test tool only, never a real OSM tag):
// the aspects to show lit, see applyAspects below.
function readTagsFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const base = path.basename(file, path.extname(file));
  if (!/^\s*[[{]/.test(text)) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    return [{ name: base, tags: Object.fromEntries(lines.map(parseTagAssignment)) }];
  }
  const data = JSON.parse(text);
  if (Array.isArray(data)) return data.map((s, i) => ({ name: s.name ?? `${base}-${i + 1}`, tags: s.tags, aspect: s.aspect }));
  if (isTagObject(data)) return [{ name: base, tags: data }];
  return Object.entries(data).map(([name, s]) => (
    isTagObject(s) ? { name, tags: s } : { name, tags: s.tags, aspect: s.aspect }
  ));
}

const STATES_KEY = /^(railway:signal:.+):states$/;

const splitValues = (value) => value.split(';').map((v) => v.trim()).filter(Boolean);

// Applies the aspects a scene asks to show lit (scene.aspect or --aspect,
// ";"-separated) to each signal of the scene whose :states contain them, so
// one value can serve a whole composition (e.g. FR:A;FR:ID2 for a main
// signal and its direction indicator). Two kinds of signal definitions:
// - this repository's YAML declares a test-only ":lit" tag per signal: :lit
//   holds the forced aspects, or a copy of :states when none is forced, so
//   the usual first-match priority order applies; masking layers keep
//   reading the full :states;
// - a YAML without ":lit" (e.g. the ORM fork): the forced aspects replace
//   :states, the first match over them giving the lit aspect.
function applyAspects(tags, aspect, tagTypes) {
  const result = { ...tags };
  const forced = aspect ? splitValues(aspect) : [];
  const used = new Set();
  for (const [key, states] of Object.entries(tags)) {
    const signal = key.match(STATES_KEY)?.[1];
    if (!signal || typeof states !== 'string') continue;
    const values = splitValues(states);
    const lit = forced.filter((value) => values.includes(value));
    lit.forEach((value) => used.add(value));
    if (`${signal}:lit` in tagTypes) result[`${signal}:lit`] = lit.length > 0 ? lit.join(';') : states;
    else if (lit.length > 0) result[key] = lit.join(';');
  }
  const unknown = forced.filter((value) => !used.has(value));
  if (unknown.length > 0) console.warn(`Aspect(s) not found in any :states, ignored: ${unknown.join(', ')}`);
  return result;
}

async function loadScenes(opts, tagTypes) {
  const scenes = [];
  for (const id of opts.nodeIds) scenes.push({ name: `node-${id}`, tags: await fetchNodeTags(id) });
  for (const file of opts.tagsFiles) scenes.push(...readTagsFile(file));
  if (scenes.length === 0) scenes.push({ name: 'tags', tags: {} });
  return scenes.map((scene) => ({ ...scene, tags: applyAspects({ ...scene.tags, ...opts.tags }, opts.aspect ?? scene.aspect, tagTypes) }));
}

async function writePng(file, svg) {
  let Resvg;
  try {
    ({ Resvg } = await import('@resvg/resvg-js'));
  } catch {
    throw new Error('PNG output needs @resvg/resvg-js (run npm install in tools/)');
  }
  const fontFiles = fs.existsSync(FONTS_DIR) ? fs.readdirSync(FONTS_DIR).map((f) => path.join(FONTS_DIR, f)) : [];
  fs.writeFileSync(file, new Resvg(svg, { font: { loadSystemFonts: true, fontFiles } }).render().asPng());
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(color.red(`ERROR: ${err.message}`));
    console.log(HELP);
    return 1;
  }

  let config;
  try {
    config = loadSignalConfig(opts.yaml);
  } catch (err) {
    console.error(color.red(`ERROR: ${err.message}`));
    return 1;
  }
  const unknown = (opts.categories ?? []).filter((c) => !config.categories.includes(c));
  if (unknown.length) {
    console.error(color.red(`ERROR: unknown categories: ${unknown.join(', ')} (known: ${config.categories.join(', ')})`));
    return 1;
  }
  const selected = (f) => !opts.categories || opts.categories.includes(f.category);

  const scenes = [];
  for (const { name, tags } of await loadScenes(opts, config.tagTypes)) {
    const pile = groupRows(matchSignals(config, tags));
    console.log(color.cyan(`${name}:`));
    // Bottom first: the first MAX_FEATURES rows of the pile are drawn,
    // without the rows of unselected categories.
    pile.forEach((row, index) => {
      row.members.forEach((f, column) => {
        const side = row.members.length > 1 ? ` (side by side, ${column + 1}/${row.members.length})` : '';
        const line = `  ${f.description} [${row.category}]${f.deactivated ? ' (deactivated)' : ''}${side}: ${f.icons.map((i) => i.position === 'center' ? i.id : `${i.id}@${i.position}`).join(' | ')}`;
        if (index >= MAX_FEATURES) console.log(color.yellow(`${line}  [not shown: ${MAX_FEATURES} features per node]`));
        else if (!selected(row)) console.log(color.yellow(`${line}  [not shown: category filtered out]`));
        else console.log(line);
        for (const shadowed of f.shadowed ?? []) {
          if (!shadowed.fallback) {
            console.log(color.yellow(`  ${shadowed.description}  [not shown: same signal type (${f.type}) as ${f.description}]`));
          } else if (opts.verbose) {
            console.log(`  ${shadowed.description}  [fallback section, not used]`);
          }
        }
      });
    });
    const rows = pile.slice(0, MAX_FEATURES).filter(selected);
    if (rows.length === 0) {
      console.log(color.yellow('  no signal feature, skipped'));
      continue;
    }
    scenes.push({ name, rows });
  }
  if (scenes.length === 0) {
    console.error(color.yellow('Nothing to render.'));
    return 1;
  }

  // One tags file and nothing else: the image is named after the file.
  const single = opts.tagsFiles.length === 1 && opts.nodeIds.length === 0;
  const baseName = single ? path.basename(opts.tagsFiles[0], path.extname(opts.tagsFiles[0])) : scenes[0].name;
  const out = opts.out ?? `${baseName}.${opts.png ? 'png' : 'svg'}`;
  const pages = composeSvg(scenes, opts.symbols, {
    scale: opts.scale, title: scenes.map((s) => s.name).join(', '), background: opts.background, labels: scenes.length > 1, drawLabels: opts.labels,
    maxWidth: opts.width, pageRows: opts.pageRows,
  });
  // Several pages: <out>-1, <out>-2... (zero-padded past 9 pages).
  const ext = path.extname(out);
  const digits = String(pages.length).length;
  const pageFile = (index) => (pages.length === 1 ? out : `${out.slice(0, out.length - ext.length)}-${String(index + 1).padStart(digits, '0')}${ext}`);
  try {
    for (const [index, svg] of pages.entries()) {
      const file = pageFile(index);
      if (opts.png) await writePng(file, svg);
      else fs.writeFileSync(file, svg, 'utf8');
      console.log(color.green(`Written: ${file}`));
    }
  } catch (err) {
    console.error(color.red(`ERROR: ${err.message}`));
    return 1;
  }
  return 0;
}

process.exitCode = await main();
