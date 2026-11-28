// report-template.mjs
// Loader for the HTML reports of the tools. A report is made of three
// template files in lib/: <name>.html, <name>.css and <name>.js. The CSS and
// JS are inlined into the HTML, then the {{PLACEHOLDER}} tokens are replaced
// with the values supplied by the tool, so the report is a single
// self-contained file.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const LIB_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * Render a report from its template files.
 * @param {string} name  Base name of the template files in lib/ (e.g. "compare-template").
 * @param {Record<string, string|number>} data  Values of the data placeholders.
 * @returns {string}
 */
export function renderReport(name, data) {
  const read = (ext) => readFileSync(join(LIB_DIR, `${name}.${ext}`), 'utf8');
  const all = { ...data, CSS: read('css'), JS: read('js') };
  return read('html').replace(/\{\{(\w+)\}\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(all, key) ? String(all[key]) : match));
}
