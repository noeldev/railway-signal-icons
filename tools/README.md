# Tools

Command-line tools for the railway signal icons: auditing the SVGs,
static-checking the signal definitions, optimizing the icons, rendering
signals from OSM nodes or tag sets, exporting the icons with their display
size for a project using them, and generating the digit/number overlay SVGs
used by the speed/length/vehicle-count plates and the layered light signal
icons.

Everything the tools need is in this repository: the icons (`icons/`), the
signal definitions (`signals/`) and the icons of the renderer itself
(`tools/render-assets/`).

## Signal definitions

`signals/fr.yaml` says how the OSM tags of a signal map to icons. It is
read by `render` and checked by `check`:

| Section | Content |
|---|---|
| `tags` | the tags read by the features, with their value type (`array`: values separated by `;`, `boolean`) |
| `types` | the signal types (`railway:signal:<type>`), their category, and their subtypes (`railway:signal:<type>:<subtype>`, a signal of its own) |
| `features` | one entry per signal: the tags it matches (`tags`) and its icon layers (`icon`), each layer being a fixed icon (`default`) or chosen from a tag value (`match`/`cases`), with a `position` (`center` by default, `top`, `bottom`, `left`, `right`) |

Per signal type (and subtype) of a node, the first matching feature is
drawn. The order of the features is also the drawing order of the signals
of a node, from the bottom to the top. `inline: true` draws a feature side
by side with the next inline one (e.g. the single light boxes).

## Configuration

`config.json` holds the default targets, either absolute or relative to
the project root: `exportTarget`, the icon tree written by `export` and
`resize`, `presetsTarget`, the preset icon folder written by `presets`,
`spriteTarget`, the folder of the sprite written by `sprite`, and
`spritePage`, the published page whose sprite version `sprite --check`
reads. They are not needed by the other commands, and `--target` (or
`--page`) replaces them.

```json
{
  "exportTarget": "../OpenRailwayMap-vector/symbols",
  "presetsTarget": "../FrenchRailwaySignalling/presets/icons",
  "spriteTarget": "../noeld-site/src/assets/catalog",
  "spritePage": "https://noeld.com/railway/graphics/icons/"
}
```

## Source icons and exported icons

A source icon (`icons/<country>/...`) only has a `viewBox`, in millimetres
(1 unit = 1 mm of the real signal). It has no `width`/`height`: `export`
sets them from the `viewBox` at the map scale (`MAP_SCALE_PERCENT` in
`lib/shared.mjs`, 2.5 %) when it copies the icons to the export target, and
`render` uses the same scale. The icons are only edited here; the export
target holds exported copies.

## Requirements

- Node.js 18+
- `npm install` in this folder (installs `@xmldom/xmldom`, `svgo`, `yaml`,
  and `@resvg/resvg-js` for the PNG output of `render`)
- Inkscape on `PATH` (only needed by `optimize`, for text-to-path conversion)

## Running a tool

Everything goes through the single entry point `icons.mjs`:

```
node tools/icons.mjs <command> [args...]
node tools/icons.mjs <command> --help
node tools/icons.mjs --help
```

| Command    | Script               | Purpose                                             |
|------------|-----------------------|------------------------------------------------------|
| `audit`    | `audit-svg.mjs`       | HTML/text/JSON audit of `icons/fr`                  |
| `check`    | `check-yaml.mjs`      | Static analysis of `signals/fr.yaml`                 |
| `optimize` | `optimize-svg.mjs`    | Text-to-path (Inkscape) + SVGO on `icons/fr`        |
| `aspects`  | `generate-aspects.mjs`| Generate overlay SVGs (numbers, signal aspects) from templates |
| `boxes`    | `generate-boxes.mjs`  | Create or refresh the light box drawings of the box templates |
| `compare`  | `compare-icons.mjs`   | HTML report comparing new icons with the current ones |
| `clean-templates` | `clean-templates.mjs` | Resolve leftover transforms on the aspect templates   |
| `render`   | `render-node.mjs`     | Render OSM nodes or tag sets as SVG/PNG              |
| `export`   | `export-icons.mjs`    | Copy `icons/` to the export target, with width/height from viewBox |
| `resize`   | `resize-icons.mjs`    | Set width/height from viewBox on exported icons      |
| `presets`  | `export-presets.mjs`  | Write the preset icons composed from `icons/` (`presets/icons.json`) |
| `sprite`   | `export-sprite.mjs`   | Write `icons/` as one SVG sprite and its description, for a web page |

Each command can also be run directly (`node tools/audit-svg.mjs ...`);
`icons.mjs` just saves having to remember which file does what.

### audit

```
node tools/icons.mjs audit                        # HTML report (default)
node tools/icons.mjs audit --format text          # plain text table on stdout
node tools/icons.mjs audit --format json          # machine-readable
node tools/icons.mjs audit --root icons/fr/boxes --min 100
node tools/icons.mjs audit --out report.html
```

The HTML report is a single self-contained file. Each icon is defined once
as a `<symbol>` of an SVG sprite at the end of the page, with an id hashed
from its path, and every card draws it with `<use>`; ids inside an icon
(gradients, clip paths) are prefixed with that hash so icons never clash.
An icon containing `<style>` or `<script>` is shown as an isolated `<img>`
instead, so its rules cannot leak into the page.

Besides size and text warnings, an icon carrying `width`/`height` is
flagged: a source icon only has its `viewBox`, `export` sets the size.

### check

```
node tools/icons.mjs check                        # checks signals/fr.yaml
node tools/icons.mjs check path/to/other.yaml      # checks a different file
node tools/icons.mjs check --verbose               # also lists sections 5 and 6 in full
```

Six report sections. Sections 1-4 are correctness checks: undeclared tags,
tags declared more than once, duplicated features (same country,
description *and* tag set), and tags repeated within one feature - every
line they print is worth a look. Sections 5-6 are cross-reference listings
that are informative even when nothing is wrong (a plate icon reused by
dozens of features, or a tag that documents more of the OSM schema than
this file currently exercises), so by default they only print a count;
pass `--verbose` to see the full listing.

### optimize

```
node tools/icons.mjs optimize --subdir signals     # one family, recursively
node tools/icons.mjs optimize --all                # the whole icons/fr tree
node tools/icons.mjs optimize --help
```

One of `--subdir` or `--all` is required, since files are rewritten in
place. Runs the same tidy pass as `clean-templates` (see below), then
Inkscape text-to-path conversion (retried up to 5 passes on files that
still contain text), then SVGO, and removes any `width`/`height` left on
the root `<svg>` (Inkscape or a hand edit may add them; layout helpers keep
theirs). A pristine copy of every file it touches is saved once before the
first modification: `tools/_backup/<subdir>/` for a `--subdir` run,
`tools/_backup/` for `--all`.

### render

```
node tools/icons.mjs render 123456789                      # node id, tags from the OSM API
node tools/icons.mjs render 123456789 987654321            # several nodes side by side
node tools/icons.mjs render 123456789 --png                # PNG instead of SVG
node tools/icons.mjs render --tags-file compositions.json   # a file of tools/render-examples
node tools/icons.mjs render --tags-file compositions.json --page-rows 2 --png
node tools/icons.mjs render --tags-file compositions.json --page-rows 2 --png --background none --no-labels
node tools/icons.mjs render 123456789 --tag railway:signal:main:states=FR:VL
node tools/icons.mjs render --tag railway:signal:main=FR:C --tag railway:signal:main:form=light
node tools/icons.mjs render 123456789 --category main,distant --scale 20 --background none
```

Resolves the signals from `signals/fr.yaml` (per signal type, the first
matching feature wins; features ordered by their position in the file,
lowest at the bottom) and lays them out: the icons of a feature composited
by position, inline features (`inline: true`, e.g. the single light boxes)
drawn side by side, two per row, features and rows stacked in one centered
pile with a 2 px gap, a St Andrew's cross over deactivated features. In
the console, `[category]` is the category the feature (or its row) is
filtered under.

Scenes: every node id, every tag set of a `--tags-file`, is drawn side by
side with its name below, which makes before/after or variant comparisons
easy. Scenes wrap to a new row past `--width` map pixels (default 400, i.e.
4000 px at the default scale; `--width 0` keeps one row); the scenes of a
row share the same baseline, and long names wrap over several lines. Every
row is its own `<g>`. `--page-rows` splits the rows into pages as tall as
the tallest run of that many rows: every page takes the rows that fit in
that height, so short rows share a page. The pages, all of the same size
(the widest row, the tallest page), are written as `<out>-1`, `<out>-2`...
so a long set of examples can be published page by page; with the default
width, 2 rows per page give landscape pages. `--tag key=value` adds or
overrides a tag in every scene, or builds a single scene on its own. A tags
file is either a JSON object of tags (one scene), an array of 
`{ "name": ..., "tags": {...} }`, an object of `name -> tags`, or plain 
`key=value` lines as copied from an editor's text view (one scene, `#` 
comments allowed):

```json
{
  "Carre": { "railway:signal:main": "FR:C", "railway:signal:main:form": "light", "railway:signal:main:shape": "FR:C" },
  "Carre VL": { "railway:signal:main": "FR:C", "railway:signal:main:form": "light", "railway:signal:main:shape": "FR:C", "railway:signal:main:states": "FR:VL" }
}
```

The definitions and the icons are read in place (uncommitted work
included): an icon is taken from `icons/`, or from the trees given with
`--symbols`, in the order given, then from `tools/render-assets/` (the
unknown signal and the cross of a deactivated signal). A source icon is
drawn at the map scale, so the image is the same as with the exported
icons; the output embeds a copy of every icon it uses, so it can be opened
or shared on its own. Every scene and feature is its own `<g>` (the
feature description as `<title>`), every icon a nested `<svg>` whose ids
are prefixed, so icons using the same ids (gradients `a`, `b`...) do not
pick up each other's definitions.

`--scale` multiplies the map pixel size (an icon is about 20 px wide on
the map): it sets the SVG width/height, i.e. the size it opens at, and
the resolution of a PNG. The default background is a neutral grey with a
soft shadow under each signal, since many icons have white edges;
`--background none` makes it transparent, without shadow. A missing icon
is reported and drawn as the unknown signal. A PNG is rendered with
the template fonts of `tools/aspects/fonts`, so icons still holding
`<text>` (not yet optimized) render with the SNCF digits.

Ready-made tag files are in `tools/render-examples/`: `cibles.json` (every
light signal target) and `compositions.json` (signals combined on one node),
both objects of `name -> tags`, and `carre.txt` (the `key=value` form).
A `--tags-file` not found as given (relative to the current folder) is
read from that folder, so `--tags-file compositions.json` is enough.

`--no-labels` leaves out the names below the scenes but keeps their room,
so the pages hold the same scenes at the same places as with the names: for
images published with their own captions (the signal compositions of the
website: `--scale 6 --page-rows 2 --png --background none --no-labels`).

A node shows one feature per signal type
(`railway:signal:<type>` keys listed under `types`), the first matching
section winning, a feature being drawn only for the first type it carries.
All features of a node form a single pile of at most 12 (lowest YAML
position first, unknown signals last); `--category` hides the features of
the other categories (`types[].category`). The console lists the category of every feature, and what is not
shown and why. A section that also matches but only checks tags the drawn
section checks too (e.g. the reporting plate without arrow, behind the one
with arrow) is a fallback: it is listed only with `--verbose`. The image is
named after the tags file when it is the only source, otherwise after the
first scene (`--out` overrides both).

Signals sharing a type (e.g. a B and a C TIV-D, both `speed_limit_distant`,
or the R and Km signs) are drawn together when their subkeys are declared as
subtypes of the type (`types[].subtypes`, e.g.
`railway:signal:speed_limit_distant:fast` and `:railcar`): every subtype
is then a signal of its own. Otherwise they need one section drawing
them together, as the TVM stop marker does with the transition marker.
`compositions.json` holds such nodes (e.g. R + Km + B and C TIV-D).

### export

```
node tools/icons.mjs export --dry-run              # list the changes only
node tools/icons.mjs export
node tools/icons.mjs export --prune                # also delete target icons without source
node tools/icons.mjs export --target <dir> --scale 5
```

Copies every icon of `icons/` to the export target (`--target`, or
`exportTarget` of `config.json`), at the same relative path, with
`width`/`height` computed from its `viewBox` (scaled by `--scale` percent,
2.5 by default, rounded to the nearest 0.25) and written just before the
`viewBox` attribute. Nothing else in the file changes. Only the files whose
content changes are written, so a rerun leaves the target untouched and its
commits only hold real changes.

Target icons of the exported country folders (e.g. `icons/fr`) that have
no source icon (renamed or removed) are listed, and deleted with
`--prune`. The other folders of the target are never touched.

Files whose name starts with `_` (e.g. `_spacer.svg`) are layout helpers,
not icons: their width/height is set by hand, so `export` copies them as
they are, and `audit` leaves them out of the report.

### presets

```
node tools/icons.mjs presets --dry-run             # list the changes only
node tools/icons.mjs presets
node tools/icons.mjs presets --target <dir>
```

Writes the JOSM preset icons listed in `presets/icons.json` into the preset
icon folder (`--target`, or `presetsTarget` of `config.json`). Each entry
maps an icon path of that folder, without extension, to its layers, bottom
first: an icon of `icons/fr` (`"boxes/double"`, `"boxes/double/D_left"`),
or a preset-only overlay of `presets/` written `"./overlays/TLD_DAX"`
(sample lettering the icon tree does not need). The layers are stacked
centered like a `compose` job.

JOSM aligns a non-square icon to the left of its slot, so the icons are
written square the way SvgSquarer (FrenchRailwaySignalling) does it: a
square `viewBox` and the artwork centered in a `josm-square` group. Only
the files whose content changes are written.

### sprite

```
node tools/icons.mjs sprite --check                # compare the versions only
node tools/icons.mjs sprite --dry-run              # list the changes only
node tools/icons.mjs sprite
node tools/icons.mjs sprite --target <dir>
```

Writes the whole icon tree as one SVG sprite, for a web page that shows the
icons (the icon catalogue of noeld.com), into `--target`, or `spriteTarget`
of `config.json`:

- `icons.svg`: one `<symbol>` per icon, shown with `<use href="#id">` once
  the sprite is in the page;
- `icons.json`: `version`, a hash of the sprite to put in its address so a
  browser keeps it until an icon changes, and for each icon its `id`, `path`
  (`fr/boards/ARRET.svg`), `name`, `category`, `viewBox`, `width`, `height`
  and `size`.

Each symbol id is `i` and a short hash of the icon path, so the ids do not
change from one run to the next; the ids inside an icon (gradients) are
prefixed with it. Files whose name starts with `_` are helpers and are
skipped. Only the files whose content changes are written.

`--check` writes nothing: it shows the version of the icons of this
repository, then whether the target (its `icons.json`) and the published
page (the `?v=` of the sprite address, read from `--page` or `spritePage`)
have the same one. It exits with code 1 when one of them differs, or when
the page cannot be read.

### resize

```
node tools/icons.mjs resize --dry-run              # list the changes only
node tools/icons.mjs resize --scale 3
node tools/icons.mjs resize --target <dir> --scale 5
```

Sets `width`/`height` from the `viewBox` on icons already in place,
without copying the source icons again: `export` does both, `resize` only
changes the display size (same computation, shared in `lib/svg-size.mjs`).
With no `--target`, it works on the folders of the countries present in
`icons/` in the export target (e.g. `<exportTarget>/fr`), never on its
other folders. Only the files whose content changes are written, and no
backup is made: the target is expected to be under version control. Layout
helpers keep their size.

### aspects

See the dedicated section below.

### compare

HTML report comparing newly generated icons with the current ones before
copying them over: each icon shown once, current and new versions side by
side at the same scale, an overlay drawn over its base box (the icon named
after its folder: `boxes/double/D_left.svg` over `boxes/double.svg`).
Statuses: changed, new, only in current (hand-drawn or no longer
generated), identical; the report filters on status and path.

```
node tools/icons.mjs aspects --group boxes                     # prints the temp folder
node tools/icons.mjs compare --new <temp folder>               # writes tools/compare-icons.html
node tools/icons.mjs compare --new <dir> --old icons/fr --out report.html
```

The text of icons not yet optimized (TIV-R digits, GIVRE...) is drawn
with the fonts of `tools/aspects/fonts`, embedded in the report, whatever
is installed on the computer. Icons are compared as files: a generated icon
not yet optimized differs from its optimized version even when it looks the
same.

### boxes

Creates the box templates of the light boxes (TI66) in
`tools/aspects/templates/boxes/`, from `tools/boxes/spec.json`: every
display is 450 or 250 high, and the housing, bolts and mounting base follow
from the shared frame geometry. The box drawing of a template is its
`<g id="box">` group, made of plain `rect` and `circle` elements.

A template is created once, with the box alone, and is the reference from
then on: its parts (letters, symbols, aspects) are drawn by hand, and an
existing template is never touched unless `--refresh` is given. A refresh
replaces only the box group and the root `viewBox` (e.g. after a change of
the frame geometry) and keeps the rest. A box drawn by several templates
(`TIV-R` and `TIV-R_open`) lists them in its `templates` entry. The icons
are then produced from the templates by `aspects`, which never draws a box
itself.

```
node tools/icons.mjs boxes                                          # create the missing templates, into a temp folder
node tools/icons.mjs boxes --only RLI                                # one box
node tools/icons.mjs boxes --out tools/aspects/templates/boxes       # write them into the templates folder
node tools/icons.mjs boxes --refresh --only SLD --out tools/aspects/templates/boxes   # rebuild a box group
```

## Regenerating the aspect overlays

"Aspects" are the per-value SVGs a plate or board needs: a `TIV-D_B_{90}.svg`
overlay for a speed plate, a `V_split_{10}V_top.svg` overlay for a split
vehicle-count sign, a whole `L{170}.svg` file for a train-length plate, and
so on. There are 400+ of these on disk, all mechanically derived from a much
smaller set of hand-drawn templates - `generate-aspects.mjs` is what
(re)derives them, so a template fix doesn't mean redrawing every value by
hand.

#### Inputs

```
tools/aspects/
  spec.json           # the job list: which template produces which files
  templates/
    signs/*.svg        # hand-drawn templates, one per plate/board family
    boards/*.svg
    boxes/*.svg
    signals/*.svg      # light signal targets (C, F, H, A, R, dwarf...)
```

The first folder of a job's template path is its *group* (`signs`,
`boards`, `boxes`, `signals`), used to select which jobs to run.

A template is a normal SVG containing the plate's shape plus one or more
placeholder `<text>` elements (whatever value they currently show is
irrelevant - it's replaced for every generated file).

The light box templates (`boxes/`) hold their box drawing in a
`<g id="box">` group maintained by `boxes` (see above); the rest is drawn
by hand.

#### What a job does

`spec.json` is `{ "jobs": [...] }`. Each job names one template and the set
of values to render it with. A job runs in one of seven modes:

| Mode (`job.mode`) | Produces | Used for |
|---|---|---|
| `split` (default) | one shape-only base file, plus one text-only overlay file per value (per slot, if more than one) | the usual case: speed/length plates whose shape and number are separate, composited layers (every TIV) |
| `digits` | one shape-only base, plus one overlay per value with *all* its digits set at once | a template that spells a number out as several separately-positioned `<text>` elements instead of one multi-character tspan, for a family that still needs the shape/number split (base+overlay) |
| `fused` | one self-contained file per value (shape + number together), plus an optional shape-only "empty"/placeholder base | a family whose YAML icon has only one state, so a separate base+overlay pair would be pointless (e.g. the `L...` train-length plates). Works with a single `<text>` element (whole value as one string) or several (one digit per element, left-to-right by x position, same per-element assignment as `digits` mode - e.g. the SNCF-Lightbox box digit displays) - the difference from `digits` is that the shape is never stripped out, so each value's file is complete and self-contained |
| `lights` | one all-unlit base, one layer per aspect and per optional part, plus flattened examples | light signal targets: every signal type drawn on the same target (Carre, Carre violet, Semaphore...) shares the same base and layers. See "Light signal targets" below |
| `parts` | the template without its parts as the base, plus one overlay per `<g class="part" id="...">` group, named after its id | a light box and what its displays can show (the T, SLD and C cells of the TLC), each part drawn in place on the box; a template with no part gives its base alone (SLD, GIVRE): `{ "name", "mode": "parts", "template": "boxes/TLC.svg", "base": "boxes/TLC", "overlayDir": "boxes/TLC" }`. See "Light box parts" below |
| `matrix` | one overlay per glyph per slot, each lit dot a square `rect` | a dot-matrix display (the TIP digits): glyphs drawn as ASCII art in the job, `"1": [ "...#.", "..##.", ... ]` with `#` lit and `.` dark, plus `dot` (side), `pitch` (`[x, y]` between dots), `slots` (`{ "left": [x, y], ... }`, top-left corner of each grid) and `fill`; the template only gives the viewBox |
| `compose` | one example file flattening icons generated by the same run, or else existing icons of the symbols tree (`--symbols`, default `icons/fr`), each layer centered on the first | the `exampleIcon` of a feature whose icon is only a stack of layers (e.g. a lightbox and its lettering): `{ "name", "mode": "compose", "layers": [ "boxes/double", "boxes/double/D_left", ... ] }` |

Job fields:

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Used in the console summary and in the default filename templates |
| `template` | yes | Template path, relative to `--templates` |
| `base` | split/digits: yes; fused: optional | Output path (no extension) for the shape-only base/placeholder file |
| `overlayDir` | split/digits/fused: yes | Directory the per-value file(s) are written into |
| `values` | yes (unless `valuesBySlot` is used) | Values to render |
| `valuesBySlot` | split only, optional | `{ slotName: [values] }`, when slots don't share the same range (overrides `values`) |
| `slots` | split only, optional | Slot names, **top-to-bottom** (text elements are matched to slots by vertical position in the template, not document order). Defaults to `["centered"]` for a single `<text>`, or `["slot0", "slot1", ...]` |
| `fileName` | optional | Filename template; see below. Defaults to `"{name}_{v}"` (centered) or `"{name}_{v}_{slot}"` (slotted) |
| `textByLength` | split only, optional | Text attributes per value length, e.g. `{ "3": { "y": 820, "font-size": 400 } }`: a smaller font for 3-digit speeds, so one template covers the whole family |
| `displayDivisor` | split/fused, optional | When set, the text shows `floor(value / displayDivisor)` while the filename still uses the raw value (e.g. a pentagonal sign named `..._{30}.svg` that only ever displays the tens digit, "3") |
| `example` | split/digits, optional | Generates one extra composite file, `<group>/examples/<base name>.svg`: the base shape with each slot's overlay baked in, for use as a YAML `exampleIcon:`. A single value for a one-slot job, or `{ slotName: value, ... }` for a multi-slot job (see below) |

A `fused` job's `base` and a `split`/`digits` job's `example` are both
optional convenience outputs, not required by the mode itself - most jobs in
`spec.json` omit them once that family's "nothing selected" icon or
composite preview is finalized and already committed under `icons/fr`, so
re-running `aspects --out icons/fr` never regenerates or overwrites it
(same reasoning as `V_U-turn`'s hand-drawn empty icon). Set `base`/`example`
only while a new family has no such file yet.

`fileName` tokens: `{name}` (the job's `name`), `{v}` (the value, always
rendered brace-wrapped, e.g. `50` -> `{50}`, matching the on-disk naming
convention the renderer expects), `{slot}` (slot name). Most families use
the value-last default (`TIV-D_B_{100}`), but some put it first instead
(`fileName: "{v}{name}"` for the V signs: `{5}V`).

#### Light box parts (`mode: "parts"`)

A part is a `<g class="part" id="...">` group of a box template, drawn in
place on its display. Its file is named after its id, or after its
`data-name` attribute when the name is not a valid id (`TLD_{2}`).

A box whose displays show the same parts draws each part once, on its
first display, and the job writes it for every display listed in `slots`
(`{ "left": [ 0, 0 ], "right": [ 360, 0 ] }`: offset of each display), as
`<name>_<slot>`. A part shown on some displays only lists them in
`data-slots` (`data-slots="right"`); two parts can share a name for
different slots, e.g. a symbol mirrored on the right display (`TIDD`).
`partsFrom` adds the parts of other templates drawn for the same display:
the double box shows the parts of the single box, less those listed in
`exclude` (the B board).

#### Light signal targets (`mode: "lights"`)

Template elements carry class tokens, nothing else:

| Class | Meaning |
|---|---|
| aspect tokens, e.g. `class="S C"` | a light, drawn unlit in the base and lit in each aspect layer using one of its tokens |
| the clearing light token (`class="O"`) | the clearing light (oeilleton), lit by every aspect except those listed in `clearingLight.offWith` |
| a token listed in `parts`, e.g. `class="cache"` | equipment only some signal types have (the mask of a light that is not fitted: the white light on a Carre or Semaphore, absent on a Carre violet; the Disque lights on an Avertissement): left out of the base, written as its own `<target>-<token>` layer |

Spec-wide settings:

| Field | Meaning |
|---|---|
| `lightColors` | lit color per token; an object gives one color per element name, e.g. `"X": { "circle": "#484c63", "path": "#fff" }` for the background and cross of the intermediate signal |
| `clearingLight` | `{ token, color, offWith }` |

Job fields (besides `name`, `template`, `base`, `overlayDir`):

| Field | Required | Meaning |
|---|---|---|
| `aspects` | yes | `{ "<aspect>": "<token>+<token>" }`, one layer `<name>-<aspect>.svg` each, e.g. `"R-A": "R+A"`, `"D": "DJ+DR"` |
| `parts` | optional | tokens written as separate layers instead of being in the base |
| `deactivated` | optional | `{ cx, cy, width, height, thickness }`: St Andrew's cross drawn by the example-only layer `deactivated`, in base coordinates; the example viewBox is grown around the base center |
| `examples` | optional | `[ [ "<layer>", ... ], ... ]`: layers flattened onto the base into `<group>/examples/<name>-<aspect>.svg` (parts are drawn but not named), used as the YAML `exampleIcon` |

`render` draws its own cross (`tools/render-assets/signal-deactivated`)
over any feature whose `railway:signal:<type>:deactivated` is set; the "(Annule)"
YAML sections only draw the target unlit. The `deactivated` job field
adds a cross to the `deactivated` examples (used as their `exampleIcon`),
without writing a layer file.

Template coordinates are whole numbers (or .5 to center a stroke or a
light), and curves are plain arcs. No width/height is written: `export`
sets them from the viewBox.

The viewBox of a target with a clearing light is widened symmetrically
around the mast (empty space on the right, or a negative x on F/H), so
the renderer, which composites every icon center on center, centers the
plates below, and the band or boxes above, on the mast rather than on the
mast plus the clearing light.

Target names: `C`, `F`, `H` (tall), `A`, `A_BAL`, `R`, `Cn` / `Cn_V`
(dwarf Carre), `X` (intermediate), `Cv_bas` / `Cv_bas_V` (low Carre violet).

```yaml
exampleIcon: 'fr/signals/examples/C-C'
icon:
  - default: 'fr/signals/C'                    # unlit base, always first
  - default: 'fr/signals/aspects/C-cache'      # Carre and Semaphore only (R-cache: Avertissement)
  - match: 'railway:signal:main:states'
    cases:
      - { any: [ 'FR:A', 'FR:(A)' ], value: 'fr/signals/aspects/C-A' }
    default: 'fr/signals/aspects/C-C'
```

#### Composite examples

Every flattened example, whatever the mode, is written to an `examples`
folder at the root of its group (`signs/examples`, `boards/examples`,
`signals/examples`...), so examples never mix with the icons the renderer
composites.

A plate built from a separate base + overlay pair has no single file that
shows "what does this whole thing look like" - which is what a YAML
`exampleIcon:` needs. Setting `job.example` on a `split` job generates one
extra file, `<group>/examples/<base name>.svg`, with the chosen value's overlay(s)
already composited onto the base:

```json
{ "...": "...", "slots": ["top", "bottom"], "example": { "top": 60, "bottom": 80 } }
```

For a single-slot job, `example` is just the value itself (`"example": 90`).
A split job with an empty `values` list and an `example` writes a second
base of the same drawing and its example only: the mobile TIV-D
(`TIV-D_diamond_switchable`) uses it to share the overlays of the fixed
TIV-D while keeping its own base, hence distinct icon combinations.
This only covers jobs you opt into - it does not run for every job, so a
family with no `example` field keeps producing base + overlays only, same
as before.

A `fused` template whose text is a mix of fixed wording and a value (e.g.
"L 200 RBT") only has its digit run replaced - "L" and "RBT" pass through
untouched. Centering such a plate, including a leading decorative letter
like the "L" on the length plates, just needs `text-anchor="middle"` and a
single `<text>`/`<tspan>` holding the whole string: the renderer's own text
layout keeps it centered for every value, with no per-template font-metrics
configuration needed.

A non-numeric value (e.g. the Roman numerals of the SLM identification
plates) replaces the whole text instead of a digit run: such a template
holds the value alone.

#### Running it

```
node tools/icons.mjs aspects --all
node tools/icons.mjs aspects --group signals
node tools/icons.mjs aspects --group signs,boards
```

One of `--group` or `--all` is required, so a commit touching one family
only regenerates that family.

With no `--out`, nothing in the project is touched: output goes to a fresh
temp folder (printed at the top of the run) so you can review the result
before it goes anywhere near `icons/fr`. Once you're happy with it:

```
node tools/icons.mjs aspects --group signals --out icons/fr
```

This writes straight into the real icon tree, overwriting any existing file
at the same path. Useful options:

```
node tools/icons.mjs aspects --all --spec tools/aspects/spec.json      # default spec
node tools/icons.mjs aspects --all --templates tools/aspects/templates # default templates
node tools/icons.mjs aspects --all --symbols icons/fr                # default icon tree (compose jobs)
node tools/icons.mjs aspects --all --out icons/fr
node tools/icons.mjs aspects -h
```

Re-running regenerates every selected job's files from the current templates - it's
meant to be re-run as a whole after touching a template, not patched by
hand. If a template changed shape but not text layout, this is also the
simplest way to propagate that change to all its generated values at once.

#### Cleaning the templates

```
node tools/icons.mjs clean-templates
node tools/icons.mjs clean-templates --no-backup
```

Resolves leftover `transform="..."` attributes on the hand-drawn templates
(Inkscape rotate/scale/skew noise) into plain coordinates - deliberately
not via SVGO, which would also rewrite every untransformed shape into a
`<path>`. Also runs the shared cosmetic tidy pass from
`tools/lib/svg-tidy.mjs` (the same one `optimize` runs on `icons/fr`):
shorter colors, no stray `px`/decimal noise, no dead text attributes - see
that file's comments for the exact rules. That pass snaps over-precise
coordinates to a 2.5-unit design grid, but never on a file whose viewBox is
smaller than `audit`'s own `--min` warning threshold (100 by default,
`DEFAULT_MIN_VIEWBOX_DIM` in `tools/lib/shared.mjs`) - on a small icon that
step is large enough to visibly distort it, so those are left exactly as
drawn and are meant to be checked by hand, the same ones `audit` flags.

Run this once after drawing or editing a template, before `aspects`.
Backs up each file it changes to `tools/_backup/aspects-templates/` first,
same convention as `optimize`; pass `--no-backup` to skip it. Templates
are written with CRLF line endings, like every other file.

#### Adding a new family

1. Drop the hand-drawn template SVG into `tools/aspects/templates/signs/` or
   `.../boards/`.
2. Add a job to `spec.json` (copy the closest existing one and adjust
   `template`/`base`/`overlayDir`/`values`/`mode`). A `_source` comment next
   to the job documenting which YAML regex/tag it corresponds to is not
   required by the script but keeps the two in sync by eye - every existing
   job has one.
3. Run `node tools/icons.mjs aspects --group <group>` (no `--out`) and check the files in the
   temp folder.
4. Re-run with `--out icons/fr` once satisfied.

A few jobs in `spec.json` are flagged `PROVISIONAL` in their `_source`
comment - their base filenames have no prior example file to confirm them
against, unlike the others. Treat those filenames as not yet final.

## Project layout

```
<project root>/
  icons/                           # ICONS_ROOT - the source icon tree
    fr/                            # DEFAULT_SVG_ROOT
  signals/                         # SIGNALS_ROOT - the signal definitions
    fr.yaml                        # DEFAULT_SIGNALS_FILE
  tools/
    icons.mjs                      # entry point
    config.json                    # default targets of export, resize, presets and sprite
    audit-svg.mjs
    check-yaml.mjs
    optimize-svg.mjs
    export-icons.mjs
    export-presets.mjs
    export-sprite.mjs
    resize-icons.mjs
    generate-aspects.mjs
    generate-boxes.mjs
    compare-icons.mjs
    clean-templates.mjs
    render-node.mjs
    render-examples/               # tag files for render
    render-assets/                 # icons of the renderer (unknown signal, deactivated cross)
    lib/
      shared.mjs                   # PROJECT_ROOT / ICONS_ROOT / DEFAULT_* / MAP_SCALE_PERCENT / shared helpers
      config.mjs                   # default targets read from config.json
      svg-compose.mjs              # layers stacked into one icon (compose jobs, presets)
      svg-size.mjs                 # width/height of the root <svg> (export, resize, optimize, render)
      svg-tidy.mjs                 # tidy pass shared by optimize and clean-templates
      audit-template.{mjs,html,css,js}
      svg-sprite.mjs               # audit: inline SVG sprite (hashed symbol ids)
      signal-matcher.mjs           # render: feature matching
      icon-composer.mjs            # render: icon layout
      osm-api.mjs                  # render: node tags from the OSM API
      box-builder.mjs              # boxes: light box drawing
      report-template.mjs          # HTML report loader (compare)
      compare-template.{html,css,js}
      font-faces.mjs               # compare: fonts embedded in the report
    font/                          # SNCF Lightbox font sources and builder (Python, see font/README.md)
    aspects/
      spec.json
      templates/{signs,boards,boxes,signals}/*.svg
    boxes/
      spec.json                    # light box geometry (boxes)
    presets/
      icons.json                   # preset icons and their layers (presets)
      overlays/*.svg               # preset-only overlays (sample lettering)
    _backup/                       # created by `optimize`, gitignored
```

All the paths above are computed from the script's own location
(`tools/lib/shared.mjs`) or from `config.json` (`tools/lib/config.mjs`), so
every command works the same regardless of the current working directory
it's run from.
