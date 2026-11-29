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

## Maintaining the icons

The icons are kept in this repository only. The projects that show them
receive generated copies, written by the tools and committed there:

| Project | Command | Written into | What it gets |
| --- | --- | --- | --- |
| OpenRailwayMap-vector | `export` | `symbols/` (`exportTarget`) | the icons, with a display size |
| FrenchRailwaySignalling | `presets` | `presets/icons/` (`presetsTarget`) | the square icons of the JOSM presets |
| noeld-site | `sprite` | `src/assets/catalog/` (`spriteTarget`) | `icons.svg` and `icons.json`, the sprite of the icon catalogue |
| noeld-site | `render` | `src/assets/img/compositions/` | the three images of signal compositions of the graphics page |

The targets are set in `tools/config.json` (see [tools/README.md](tools/README.md));
the projects are expected next to this one.

### Changing icons

1. Edit the icons in `icons/`, or their sources: the aspect templates and
   their spec (`tools/aspects/`), the light box geometry (`tools/boxes/`).
2. Regenerate what comes from the sources:
   `node icons.mjs boxes --refresh` (box templates),
   `node icons.mjs aspects --group <group> --out ../icons/fr` (overlays).
3. `node icons.mjs optimize --subdir <family>` (text to paths, SVGO).
4. Check them: `node icons.mjs audit`, `node icons.mjs check`,
   `node icons.mjs compare` (report against the committed icons) and
   `node icons.mjs render --tags-file compositions.json --png`.
5. Commit here.

The commands are run from `tools/`.

### Publishing them

6. Write the copies of the projects concerned:
   `node icons.mjs export` (map), `node icons.mjs presets` (JOSM presets),
   `node icons.mjs sprite` (icon catalogue of noeld.com).
7. When the compositions changed, the images of the graphics page of
   noeld.com: `node icons.mjs render --tags-file compositions.json --png
   --scale 6 --page-rows 2 --background none --no-labels --out ../compositions.png`
   writes `compositions-1.png` to `-3.png` in the repository root, copied into
   `src/assets/img/compositions/` of noeld-site as `main-signals.png`,
   `speed-boards.png` and `signs-and-markers.png`.
8. Commit them in each project, on a branch when the project is published
   from its main branch (noeld-site deploys `master`).
9. Once the site is deployed, `node icons.mjs sprite --check` shows that the
   icons of this repository, of noeld-site and of noeld.com have the same
   version.

The copies are never edited by hand: a change made there is lost at the
next run. Each command writes only the files whose content changed, so a
run with nothing new leaves the projects untouched.

## License

This repository uses two licenses:

- The icons (`icons/`), the other SVG files (e.g. the aspect templates in
  `tools/aspects/templates/`) and the SNCF Lightbox font
  (`tools/aspects/fonts/SNCF-Lightbox-Regular.otf`) are licensed under the
  [Creative Commons Attribution-ShareAlike 4.0 International License](icons/LICENSE)
  (CC BY-SA 4.0). Attribution: noeldev - railway-signal-icons.
- The tools code (`tools/*.mjs`, `tools/lib/`) is licensed under the
  [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
