// svg-compose.mjs
// Stacks SVG layers into one icon: the layers are drawn bottom first, each
// centered in a viewBox as large as the largest layer, the way the renderer
// and ORM composite the icons of one feature. Used by the compose jobs of
// generate-aspects and by export-presets.

import fs from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';

export const SVG_NS = 'http://www.w3.org/2000/svg';

export const round = (n) => Math.round(n * 1000) / 1000;

// Parses the "x y w h" viewBox of an <svg> element into numbers.
export function readViewBox(svg) {
  const parts = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) {
    throw new Error('template has no valid viewBox');
  }
  return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
}

// Creates an <svg> root with an explicit viewBox. No width/height is
// written: a source icon only has its viewBox, and export derives the
// display size from it, so all layers of a target keep the same scale.
export function createViewBoxRoot(doc, viewBox) {
  const root = doc.createElementNS(SVG_NS, 'svg');
  root.setAttribute('viewBox', [viewBox.x, viewBox.y, viewBox.w, viewBox.h].map(round).join(' '));
  return root;
}

/**
 * Composes the SVG files `files` (bottom first) into one <svg> element.
 * @param {string[]} files  Paths of the layer files.
 * @returns {Element}       Root element of the composed icon.
 */
export function composeFiles(files) {
  const layers = files.map((file) => {
    const svg = new DOMParser().parseFromString(fs.readFileSync(file, 'utf8'), 'text/xml').documentElement;
    return { svg, viewBox: readViewBox(svg) };
  });

  const width = Math.max(...layers.map((layer) => layer.viewBox.w));
  const height = Math.max(...layers.map((layer) => layer.viewBox.h));
  const doc = layers[0].svg.ownerDocument;
  const root = createViewBoxRoot(doc, { x: 0, y: 0, w: width, h: height });

  for (const { svg, viewBox } of layers) {
    const g = doc.createElementNS(SVG_NS, 'g');
    const dx = (width - viewBox.w) / 2 - viewBox.x;
    const dy = (height - viewBox.h) / 2 - viewBox.y;
    if (dx || dy) g.setAttribute('transform', `translate(${round(dx)} ${round(dy)})`);
    while (svg.firstChild) g.appendChild(svg.firstChild);
    root.appendChild(g);
  }
  return root;
}
