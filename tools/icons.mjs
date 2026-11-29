#!/usr/bin/env node
// icons.mjs
// Single entry point for all tools.
//
// Usage:
//   node tools/icons.mjs <command> [args...]
//   node tools/icons.mjs --help
//
// Commands:
//   audit            Run audit-svg.mjs
//   check            Run check-yaml.mjs
//   optimize         Run optimize-svg.mjs
//   aspects          Run generate-aspects.mjs
//   boxes            Run generate-boxes.mjs
//   compare          Run compare-icons.mjs
//   clean-templates  Run clean-templates.mjs
//   render           Run render-node.mjs
//   export           Run export-icons.mjs
//   presets          Run export-presets.mjs
//   sprite           Run export-sprite.mjs
//   resize           Run resize-icons.mjs
//
// Implementation note:
//   spawnSync is used instead of spawn() or import(). It blocks until the
//   child terminates, inherits stdio directly, and leaves no background
//   event loop running. This avoids two Windows-specific pitfalls:
//     - Ctrl+C not propagating cleanly to a spawned child,
//     - the parent exiting before the child has flushed its output.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const COMMANDS = {
  'audit': { file: 'audit-svg.mjs', desc: 'HTML/text/JSON audit of icons/fr' },
  'check': { file: 'check-yaml.mjs', desc: 'Static analysis of the signal definitions (signals/fr.yaml)' },
  'optimize': { file: 'optimize-svg.mjs', desc: 'Text-to-path + SVGO on icons/fr' },
  'aspects': { file: 'generate-aspects.mjs', desc: 'Generate overlay SVGs (numbers, signal aspects) from templates' },
  'boxes': { file: 'generate-boxes.mjs', desc: 'Create or refresh the light box drawings of the box templates' },
  'compare': { file: 'compare-icons.mjs', desc: 'HTML report comparing new icons with the current ones' },
  'clean-templates': { file: 'clean-templates.mjs', desc: 'Resolve leftover transforms on the aspect templates' },
  'render': { file: 'render-node.mjs', desc: 'Render OSM nodes or tag sets as SVG/PNG' },
  'export': { file: 'export-icons.mjs', desc: 'Copy icons/ into another icon tree, with width/height from viewBox' },
  'presets': { file: 'export-presets.mjs', desc: 'Write the preset icons composed from icons/ (tools/presets/icons.json)' },
  'sprite': { file: 'export-sprite.mjs', desc: 'Write icons/ as one SVG sprite and its description (web pages)' },
  'resize': { file: 'resize-icons.mjs', desc: 'Set width/height from viewBox on exported icons' },
};

function printHelp() {
  console.log('Usage: node tools/icons.mjs <command> [args...]\n');
  console.log('Commands:');
  for (const [name, { desc }] of Object.entries(COMMANDS)) {
    console.log(`  ${name.padEnd(16)} ${desc}`);
  }
  console.log('\nRun a command with --help for its specific options:');
  console.log('  node tools/icons.mjs audit --help');
}

const [cmd, ...rest] = process.argv.slice(2);

if (!cmd || cmd === '-h' || cmd === '--help') { printHelp(); process.exit(0); }
if (!COMMANDS[cmd]) {
  console.error(`✗ Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

const targetPath = join(__dirname, COMMANDS[cmd].file);

const result = spawnSync(
  process.execPath,
  [targetPath, ...rest],
  { stdio: 'inherit', windowsHide: false },
);

// spawnSync sets result.error when the child could not be launched at all
// (e.g. process.execPath not found). Distinguish that from a non-zero exit.
if (result.error) {
  console.error(`✗ Failed to launch ${COMMANDS[cmd].file}:`);
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
