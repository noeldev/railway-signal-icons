#!/usr/bin/env node
// generate-boxes.mjs
//
// Creates the light box (TI66) templates used by generate-aspects.mjs, from
// tools/boxes/spec.json. Each template holds the box drawing in a
// <g id="box"> group (housing, displays 450 or 250 high, bolts, mounting
// base) next to its hand-authored content (letters, symbols, aspects).
// A template is created once, with the box alone, and is the reference from
// then on: an existing template is left untouched unless --refresh is
// given, which replaces only its box group and root viewBox (e.g. after a
// change of the frame geometry) and keeps the rest. The icons themselves
// are produced from the templates by generate-aspects.mjs.
//
// Usage:
//   node generate-boxes.mjs [options]
//
// Options:
//   --spec <file>        JSON box spec (default: tools/boxes/spec.json)
//   --templates <dir>    Box templates read (default: tools/aspects/templates/boxes)
//   --only <names>       Comma-separated box names (default: every box)
//   --refresh            Also rebuild the box group of existing templates
//   --out <dir>          Output folder (default: a fresh temp folder - pass
//                        the templates folder explicitly to update it in place)
//   -h, --help           Show this help

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { TOOLS_DIR, color } from './lib/shared.mjs';
import { buildBox } from './lib/box-builder.mjs';

const DEFAULT_SPEC = path.join(TOOLS_DIR, 'boxes', 'spec.json');
const DEFAULT_TEMPLATES_DIR = path.join(TOOLS_DIR, 'aspects', 'templates', 'boxes');

const HELP = `
Usage: node tools/generate-boxes.mjs [options]

Options:
  --spec <file>        JSON box spec (default: ${path.relative(TOOLS_DIR, DEFAULT_SPEC)})
  --templates <dir>    Box templates read (default: ${path.relative(TOOLS_DIR, DEFAULT_TEMPLATES_DIR)})
  --only <names>       Comma-separated box names (default: every box)
  --refresh            Also rebuild the box group of existing templates
  --out <dir>          Output folder (default: a fresh temp folder - pass
                       the templates folder explicitly to update it in place)
  -h, --help           Show this help
`;

// The box group of a template: from its opening tag to the matching
// closing tag, nested groups included.
const BOX_GROUP_OPEN = /<g\s+id="box"\s*>/;

function parseArgs(argv) {
  const opts = { spec: DEFAULT_SPEC, templates: DEFAULT_TEMPLATES_DIR, only: null, refresh: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '--spec': opts.spec = argv[++i]; break;
      case '--templates': opts.templates = argv[++i]; break;
      case '--only': opts.only = argv[++i].split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--refresh': opts.refresh = true; break;
      case '--out': opts.out = argv[++i]; break;
      case '-h':
      case '--help': console.log(HELP); process.exit(0);
      default:
        console.error(color.red(`Unknown option: ${arg}`));
        console.log(HELP);
        process.exit(1);
    }
  }
  return opts;
}

/** Returns [start, end) of the <g id="box"> group in `xml`, or null. */
function findBoxGroup(xml) {
  const open = BOX_GROUP_OPEN.exec(xml);
  if (!open) return null;
  const tags = /<g\b[^>]*?(\/?)>|<\/g\s*>/g;
  tags.lastIndex = open.index + open[0].length;
  let depth = 1;
  for (let m = tags.exec(xml); m; m = tags.exec(xml)) {
    if (m[0].startsWith('</')) depth--;
    else if (m[1] !== '/') depth++;
    if (depth === 0) return [open.index, m.index + m[0].length];
  }
  throw new Error('unclosed <g id="box"> group');
}

/** Template text with the box group and viewBox set, or a new template. */
function refreshTemplate(existing, { width, height, markup }) {
  const viewBox = `viewBox="0 0 ${width} ${height}"`;
  if (existing === null) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<svg xmlns="http://www.w3.org/2000/svg" ${viewBox}>`,
      markup,
      '</svg>',
      '',
    ].join('\r\n');
  }
  const range = findBoxGroup(existing);
  if (!range) throw new Error('no <g id="box"> group found');
  const indent = existing.slice(existing.lastIndexOf('\n', range[0]) + 1, range[0]);
  if (!/^\s*$/.test(indent)) throw new Error('<g id="box"> must start its own line');
  const text = existing.slice(0, range[0]) + markup.replace(/^\s+/, '') + existing.slice(range[1]);
  return text.replace(/(<svg\b[^>]*?)viewBox="[^"]*"/, `$1${viewBox}`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const spec = JSON.parse(fs.readFileSync(opts.spec, 'utf8'));

  if (opts.only) {
    const missing = opts.only.filter((name) => !spec.boxes.some((box) => box.name === name));
    if (missing.length > 0) {
      console.error(color.red(`Unknown box(es): ${missing.join(', ')}`));
      process.exit(1);
    }
  }
  const boxes = opts.only ? spec.boxes.filter((box) => opts.only.includes(box.name)) : spec.boxes;

  const usingTempOut = !opts.out;
  const outDir = opts.out || fs.mkdtempSync(path.join(os.tmpdir(), 'svg-boxes-'));
  fs.mkdirSync(outDir, { recursive: true });

  // A box drawn by several templates (e.g. TIV-R and TIV-R_open) lists them
  let written = 0;
  let skipped = 0;
  let failed = 0;
  for (const box of boxes) {
    const built = buildBox(box, spec.frame, spec.colors);
    for (const name of box.templates ?? [box.name]) {
      const file = path.join(opts.templates, `${name}.svg`);
      const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
      if (existing !== null && !opts.refresh) {
        console.log(`${name.padEnd(16)} exists, kept (--refresh to rebuild its box)`);
        skipped++;
        continue;
      }
      try {
        const text = refreshTemplate(existing, built);
        fs.writeFileSync(path.join(outDir, `${name}.svg`), text, 'utf8');
        const action = existing === null ? 'created' : 'refreshed';
        console.log(`${name.padEnd(16)} ${built.width} x ${built.height}  ${action}`);
        written++;
      } catch (err) {
        console.error(color.red(`${name}: ${err.message}`));
        failed++;
      }
    }
  }

  console.log();
  if (skipped) console.log(`${skipped} existing template(s) kept`);
  console.log(usingTempOut
    ? color.yellow(`${written} template(s) written to ${outDir} (temporary - pass --out <dir> to write elsewhere)`)
    : color.cyan(`${written} template(s) written to ${outDir}`));
  if (failed) process.exit(1);
}

main();
