// font-faces.mjs
// CSS @font-face rules embedding the fonts of tools/aspects/fonts, so that
// an HTML report draws the text of not yet optimized icons (TIV-R digits,
// GIVRE...) with the right fonts, whatever is installed on the computer.
// Each font is declared under its own family name, read from its name table.

import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

import { TOOLS_DIR } from './shared.mjs';

const FONTS_DIR = join(TOOLS_DIR, 'aspects', 'fonts');
const FORMATS = { '.otf': 'opentype', '.ttf': 'truetype' };
const MIME_TYPES = { '.otf': 'font/otf', '.ttf': 'font/ttf' };

// name table IDs: typographic family first, then the legacy family
const FAMILY_NAME_IDS = [16, 1];

/**
 * Family name of an OpenType/TrueType font, from its name table.
 * @param {Buffer} data
 * @returns {string|null}
 */
export function fontFamilyName(data) {
  const numTables = data.readUInt16BE(4);
  let nameTable = -1;
  for (let i = 0; i < numTables; i++) {
    const record = 12 + i * 16;
    if (data.toString('latin1', record, record + 4) === 'name') nameTable = data.readUInt32BE(record + 8);
  }
  if (nameTable < 0) return null;

  const count = data.readUInt16BE(nameTable + 2);
  const strings = nameTable + data.readUInt16BE(nameTable + 4);
  const names = new Map();
  for (let i = 0; i < count; i++) {
    const record = nameTable + 6 + i * 12;
    const platform = data.readUInt16BE(record);
    const nameId = data.readUInt16BE(record + 6);
    const length = data.readUInt16BE(record + 8);
    const start = strings + data.readUInt16BE(record + 10);
    const raw = data.subarray(start, start + length);
    // Windows names are UTF-16BE, Macintosh names single-byte
    const text = platform === 3 ? Buffer.from(raw).swap16().toString('utf16le') : raw.toString('latin1');
    if (!names.has(nameId) || platform === 3) names.set(nameId, text);
  }
  return FAMILY_NAME_IDS.map((id) => names.get(id)).find(Boolean) ?? null;
}

/**
 * @font-face rules of every font in tools/aspects/fonts.
 * @returns {string}
 */
export function fontFaceRules() {
  return readdirSync(FONTS_DIR)
    .filter((file) => FORMATS[extname(file).toLowerCase()])
    .sort()
    .map((file) => {
      const ext = extname(file).toLowerCase();
      const data = readFileSync(join(FONTS_DIR, file));
      const family = fontFamilyName(data);
      if (!family) return '';
      return `@font-face { font-family: '${family}'; src: url(data:${MIME_TYPES[ext]};base64,${data.toString('base64')}) format('${FORMATS[ext]}'); }`;
    })
    .filter(Boolean)
    .join('\n');
}
