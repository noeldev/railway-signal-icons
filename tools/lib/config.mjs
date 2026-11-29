// config.mjs
// Local settings read from tools/config.json: the default folders written
// by the tools, so that the projects using the icons do not have to be
// given on every run. "exportTarget" is the icon tree written by export and
// resize, "presetsTarget" the preset icon folder written by export-presets,
// "spriteTarget" the folder of the sprite written by export-sprite.
// A relative path is resolved from the project root.

import fs from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

import { PROJECT_ROOT, TOOLS_DIR } from './shared.mjs';

/** Configuration file: <project>/tools/config.json */
export const CONFIG_FILE = join(TOOLS_DIR, 'config.json');

/**
 * Folder named by `target`, or by the setting `key` in CONFIG_FILE.
 * Throws when neither is given.
 */
export function configuredTarget(target, key) {
  if (target) return resolve(target);
  let config = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    } catch (err) {
      throw new Error(`cannot read ${CONFIG_FILE}: ${err.message}`);
    }
  }
  const value = config[key];
  if (typeof value !== 'string' || !value) {
    throw new Error(`no target: give --target <dir>, or set "${key}" in ${CONFIG_FILE}`);
  }
  return isAbsolute(value) ? value : resolve(PROJECT_ROOT, value);
}

/** Icon tree named by --target, or by "exportTarget" in CONFIG_FILE. */
export const exportTarget = (target) => configuredTarget(target, 'exportTarget');
