# Railway signal icons

Vector icons of railway signals, drawn to the scale of the real signals,
with the definitions that map OSM tags to them and the tools that check
them, render them and export them for map use. The repository is
self-contained.

The icons were first drawn for the French railway signalling of
[OpenRailwayMap-vector](https://github.com/hiddewie/OpenRailwayMap-vector),
and are kept here so they can be reused by other projects.

## Icons

```
icons/
  fr/          French signals (SNCF network)
    boards/    illuminated boards
    boxes/     light boxes, as a base box plus one overlay per aspect
    plates/    plates
    signals/   light signals, as a head plus one overlay per aspect
    signs/     signs
```

Every icon is an SVG whose `viewBox` is in millimetres: 1 unit is 1 mm of
the real signal, so all icons share the same scale. A source icon has no
`width`/`height`; the display size is set when the icons are exported for a
given use (2.5 % of the `viewBox` for the map).

Many signals are made of layers drawn on top of each other: a base (box,
head, empty sign) and one overlay per aspect or value, never a single file
with both.

Files whose name starts with `_` (e.g. `_spacer.svg`) are layout helpers,
not icons.

## Signal definitions

`signals/fr.yaml` says which icons a signal is made of, from its OSM tags
(`railway:signal:*`). The renderer reads it to draw the signals of an OSM
node or of a set of tags.

## Tools

The `tools/` folder holds the command-line tools (Node.js): audit, SVG
optimization, check of the signal definitions, rendering of OSM nodes or
tag sets, and export of the icons with a display size. See [tools/README.md](tools/README.md).

```
cd tools
npm install
node icons.mjs --help
```

## Workflow

1. Edit or add icons in `icons/`.
2. `node tools/icons.mjs optimize --subdir <family>` (text to paths, SVGO).
3. `node tools/icons.mjs audit` to review them.
4. `node tools/icons.mjs render ...` to check them in signal compositions.
5. `node tools/icons.mjs export` to copy them into a project using them,
   then commit them there.

## License

This repository uses two licenses:

- The icons (`icons/`), the other SVG files (e.g. the aspect templates in
  `tools/aspects/templates/`) and the SNCF Lightbox font
  (`tools/aspects/fonts/SNCF-Lightbox-Regular.otf`) are licensed under the
  [Creative Commons Attribution-ShareAlike 4.0 International License](icons/LICENSE)
  (CC BY-SA 4.0). Attribution: noeldev - railway-signal-icons.
- The tools code (`tools/*.mjs`, `tools/lib/`) is licensed under the
  [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
