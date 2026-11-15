// config.mjs
// Local settings read from tools/config.json. The only one is the default
// icon tree written by export and resize ("exportTarget"), so that the
// project using the icons does not have to be given on every run. A
// relative path is resolved from the project root.

import fs from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

import { PROJECT_ROOT, TOOLS_DIR } from './shared.mjs';

/** Configuration file: <project>/tools/config.json */
export const CONFIG_FILE = join(TOOLS_DIR, 'config.json');

/**
 * Icon tree named by --target, or by "exportTarget" in CONFIG_FILE.
 * Throws when neither is given.
 */
export function exportTarget(target) {
  if (target) return resolve(target);
  let config = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    } catch (err) {
      throw new Error(`cannot read ${CONFIG_FILE}: ${err.message}`);
    }
  }
  if (typeof config.exportTarget !== 'string' || !config.exportTarget) {
    throw new Error(`no target: give --target <dir>, or set "exportTarget" in ${CONFIG_FILE}`);
  }
  return isAbsolute(config.exportTarget) ? config.exportTarget : resolve(PROJECT_ROOT, config.exportTarget);
}
