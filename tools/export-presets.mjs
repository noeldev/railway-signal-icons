#!/usr/bin/env node
// export-presets.mjs
//
// Writes the icons of the JOSM presets that are composed from the icon tree
// (a light box and the overlays drawn on it, for instance), as listed in
// tools/presets/icons.json. The target is --target, or "presetsTarget" in
// tools/config.json.
//
// JOSM aligns a non-square icon to the left of its slot, so each icon is
// written square the way SvgSquarer (FrenchRailwaySignalling/tools) does it:
// a square viewBox and the artwork centered in a "josm-square" group, which
// SvgSquarer --unsquare can remove. Only files whose content changes are
// written, so a rerun leaves the target untouched.
//
// Usage:
//   node tools/export-presets.mjs --dry-run
//   node tools/export-presets.mjs
//   node tools/export-presets.mjs --target <dir>

import fs from 'node:fs';
import path from 'node:path';
import { XMLSerializer } from '@xmldom/xmldom';

import { DEFAULT_SVG_ROOT, TOOLS_DIR, color } from './lib/shared.mjs';
import { configuredTarget } from './lib/config.mjs';
import { SVG_NS, round, readViewBox, composeFiles } from './lib/svg-compose.mjs';

const PRESETS_DIR = path.join(TOOLS_DIR, 'presets');
const MAPPING_FILE = path.join(PRESETS_DIR, 'icons.json');
const LOCAL_PREFIX = './';
const SQUARE_GROUP_ID = 'josm-square';

const HELP = `
Usage: node tools/export-presets.mjs [options]

Writes the preset icons listed in tools/presets/icons.json, composed from icons/fr.

Options:
  --target <dir>     Preset icon folder (default: "presetsTarget" in tools/config.json)
  --dry-run          List the changes without writing anything
  -h, --help         Show this help

The icons are written square, as SvgSquarer writes them.
`;

function parseArgs(argv) {
  const opts = { target: null, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target') opts.target = argv[++i];
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else throw new Error(`Unknown option: ${a}`);
  }
  return opts;
}

// File of one layer: an icon of icons/fr, or a preset-only overlay.
function layerFile(layer) {
  const file = layer.startsWith(LOCAL_PREFIX)
    ? path.join(PRESETS_DIR, `${layer.slice(LOCAL_PREFIX.length)}.svg`)
    : path.join(DEFAULT_SVG_ROOT, `${layer}.svg`);
  if (!fs.existsSync(file)) throw new Error(`layer not found: ${file}`);
  return file;
}

// Makes `root` square: viewBox 0 0 side side, side being the longest
// dimension, with the artwork centered in a josm-square group.
function square(root) {
  const viewBox = readViewBox(root);
  if (viewBox.w === viewBox.h) return root;
  const side = Math.max(viewBox.w, viewBox.h);
  const tx = (side - viewBox.w) / 2 - viewBox.x;
  const ty = (side - viewBox.h) / 2 - viewBox.y;
  const g = root.ownerDocument.createElementNS(SVG_NS, 'g');
  g.setAttribute('id', SQUARE_GROUP_ID);
  g.setAttribute('transform', `translate(${round(tx)},${round(ty)})`);
  while (root.firstChild) g.appendChild(root.firstChild);
  root.appendChild(g);
  root.setAttribute('viewBox', `0 0 ${round(side)} ${round(side)}`);
  return root;
}

// Serialized square icon, with CRLF line endings and a final CRLF.
function iconContent(layers) {
  const xml = new XMLSerializer().serializeToString(square(composeFiles(layers.map(layerFile))));
  return '<?xml version="1.0" encoding="UTF-8"?>\r\n' + xml + '\r\n';
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const target = configuredTarget(opts.target, 'presetsTarget');
  const { icons } = JSON.parse(fs.readFileSync(MAPPING_FILE, 'utf8'));
  console.log(`${color.cyan('Mapping')} : ${MAPPING_FILE}`);
  console.log(`${color.cyan('Target')}  : ${target}\n`);

  let written = 0;
  let unchanged = 0;
  for (const [name, layers] of Object.entries(icons)) {
    const file = path.join(target, `${name}.svg`);
    const content = iconContent(layers);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) {
      unchanged++;
      continue;
    }
    console.log(`${opts.dryRun ? 'would write' : 'write'} ${name}.svg`);
    if (!opts.dryRun) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content, 'utf8');
    }
    written++;
  }

  const mode = opts.dryRun ? ' (dry-run, no files written)' : '';
  console.log(`\n${color.green(`Done${mode}.`)} Written: ${written}, unchanged: ${unchanged}.`);
}

try {
  main();
} catch (err) {
  console.error(color.red(`error: ${err.message}`));
  process.exit(1);
}
