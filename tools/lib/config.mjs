// config.mjs
// Local settings read from tools/config.json: the default folders written
// by the tools, so that the projects using the icons do not have to be
// given on every run. "exportTarget" is the icon tree written by export and
// resize, "presetsTarget" the preset icon folder written by export-presets,
// "spriteTarget" the folder of the sprite written by export-sprite, and
// "spritePage" the published page whose sprite version export-sprite checks.
// A relative path is resolved from the project root.

import fs from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

import { PROJECT_ROOT, TOOLS_DIR } from './shared.mjs';

/** Configuration file: <project>/tools/config.json */
export const CONFIG_FILE = join(TOOLS_DIR, 'config.json');

// Settings of CONFIG_FILE, or {} when there is none.
function readConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (err) {
    throw new Error(`cannot read ${CONFIG_FILE}: ${err.message}`);
  }
}

/** Value of the setting `key` in CONFIG_FILE, or null. */
export function configuredSetting(key) {
  const value = readConfig()[key];
  return typeof value === 'string' && value ? value : null;
}

/**
 * Folder named by `target`, or by the setting `key` in CONFIG_FILE.
 * Throws when neither is given.
 */
export function configuredTarget(target, key) {
  if (target) return resolve(target);
  const value = configuredSetting(key);
  if (!value) {
    throw new Error(`no target: give --target <dir>, or set "${key}" in ${CONFIG_FILE}`);
  }
  return isAbsolute(value) ? value : resolve(PROJECT_ROOT, value);
}

/** Icon tree named by --target, or by "exportTarget" in CONFIG_FILE. */
export const exportTarget = (target) => configuredTarget(target, 'exportTarget');
