#!/usr/bin/env node
// export-sprite.mjs
//
// Writes the whole icon tree as one SVG sprite, for a web page that shows the
// icons: icons.svg holds one <symbol> per icon, and icons.json describes them
// (id, path, category, viewBox, size) along with a version, a hash of the
// sprite, to put in its address. The target is --target, or "spriteTarget" in
// tools/config.json.
//
// Each symbol id is "i" followed by a short hash of the icon path relative to
// icons/ (fr/boards/ARRET.svg), so the ids stay the same from one run to the
// next; the ids inside an icon (gradients) are prefixed with it, so they never
// clash inside the sprite. Files whose name starts with "_" are layout helpers
// and are skipped. Only the files whose content changes are written.
//
// Usage:
//   node tools/export-sprite.mjs --dry-run
//   node tools/export-sprite.mjs
//   node tools/export-sprite.mjs --target <dir>

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { PROJECT_ROOT, color } from './lib/shared.mjs';
import { configuredTarget } from './lib/config.mjs';

const ICONS_ROOT = path.join(PROJECT_ROOT, 'icons');
const SPRITE_FILE = 'icons.svg';
const MANIFEST_FILE = 'icons.json';

const SVG_ROOT_RE = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/;
const VIEWBOX_RE = /\bviewBox="([^"]+)"/;
const ID_RE = /\bid="([^"]+)"/g;

const HELP = `
Usage: node tools/export-sprite.mjs [options]

Writes icons/ as one SVG sprite (${SPRITE_FILE}) and its description (${MANIFEST_FILE}).

Options:
  --target <dir>     Output folder (default: "spriteTarget" in tools/config.json)
  --dry-run          List the changes without writing anything
  -h, --help         Show this help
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

function listSvgFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSvgFiles(file);
    return entry.name.endsWith('.svg') && !entry.name.startsWith('_') ? [file] : [];
  });
}

const hashId = (iconPath) => 'i' + createHash('sha1').update(iconPath).digest('hex').slice(0, 10);

// Makes the ids of one icon unique within the sprite.
function prefixIds(content, prefix) {
  const ids = [...content.matchAll(ID_RE)].map(([, id]) => id);
  return ids.reduce((result, id) => result
    .replaceAll(`id="${id}"`, `id="${prefix}-${id}"`)
    .replaceAll(`url(#${id})`, `url(#${prefix}-${id})`)
    .replaceAll(`href="#${id}"`, `href="#${prefix}-${id}"`), content);
}

function readIcon(file) {
  const iconPath = path.relative(ICONS_ROOT, file).split(path.sep).join('/');
  const source = fs.readFileSync(file, 'utf8').replace(/<\?xml[^>]*\?>/, '').trim();
  const match = source.match(SVG_ROOT_RE);
  const viewBox = match?.[1].match(VIEWBOX_RE)?.[1];
  if (!match || !viewBox) throw new Error(`invalid SVG icon (no root element or viewBox): ${iconPath}`);
  const [, , width, height] = viewBox.trim().split(/[\s,]+/).map(Number);
  const id = hashId(iconPath);
  return {
    id,
    path: iconPath,
    name: iconPath.replace(/^[^/]+\//, '').replace(/\.svg$/, ''),
    category: iconPath.split('/')[1],
    viewBox,
    width,
    height,
    size: Math.max(width, height),
    content: prefixIds(match[2].replace(/\r?\n\s*/g, ''), id),
  };
}

// Writes `content` to `file` unless it is already there; true when written.
function writeIfChanged(file, content, dryRun) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
  if (!dryRun) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }
  return true;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const target = configuredTarget(opts.target, 'spriteTarget');
  const icons = listSvgFiles(ICONS_ROOT)
    .map(readIcon)
    .sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }));

  const symbols = icons.map((icon) => `<symbol id="${icon.id}" viewBox="${icon.viewBox}">${icon.content}</symbol>`);
  const sprite = ['<svg xmlns="http://www.w3.org/2000/svg">', ...symbols, '</svg>', ''].join('\r\n');
  const version = createHash('sha1').update(sprite).digest('hex').slice(0, 12);
  const manifest = {
    version,
    icons: icons.map(({ content, ...icon }) => icon),
  };
  const manifestText = JSON.stringify(manifest, null, 2).replace(/\n/g, '\r\n') + '\r\n';

  console.log(`${color.cyan('Icons')}   : ${ICONS_ROOT} (${icons.length})`);
  console.log(`${color.cyan('Target')}  : ${target}\n`);

  let written = 0;
  for (const [name, content] of [[SPRITE_FILE, sprite], [MANIFEST_FILE, manifestText]]) {
    if (writeIfChanged(path.join(target, name), content, opts.dryRun)) {
      console.log(`${opts.dryRun ? 'would write' : 'write'} ${name}`);
      written++;
    }
  }

  const mode = opts.dryRun ? ' (dry-run, no files written)' : '';
  console.log(`\n${color.green(`Done${mode}.`)} Version ${version}, ${written} file(s) written.`);
}

try {
  main();
} catch (err) {
  console.error(color.red(`error: ${err.message}`));
  process.exit(1);
}
