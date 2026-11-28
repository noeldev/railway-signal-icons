# SNCF Lightbox font

Font of the characters lit on the SNCF light boxes (TI66): digits 0-9 and
the letters B, D, G and Y. The box templates of `generate-aspects.mjs` use
it as text (TIV-R digits...), converted to paths by `optimize` at
publication time.

| File | Role |
|---|---|
| `SNCF-Lightbox.svg` | Inkscape drawing of the glyphs, one path per glyph, side by side: digits, then letters in alphabetical order |
| `font.json` | Font metadata (names, version, copyright), drawing units and the glyph list, in the same order |
| `build_font.py` | Builds the OTF from the drawing and `font.json` |
| `build_font.ps1` | Windows launcher: installs the Python packages and runs the builder |

## Building

On Windows, right-click `build_font.ps1` > Run with PowerShell. It needs
Python 3.9 or later on the PATH and installs `fonttools`, `svgelements` and
`numpy` itself. The font is written to `tools/aspects/fonts/`.

```
python tools/font/build_font.py [--input SNCF-Lightbox.svg] [--config font.json] [--output <otf>]
```

Install the new font on the machine that converts the icon text to paths
(Inkscape), replacing the previous version.

## Adding or changing a glyph

- Draw the glyph in `SNCF-Lightbox.svg` as a single path (union of its
  parts), cap top at y=0 and baseline at y=1127 (`drawing` in
  `font.json`), at its place in the order: digits, then letters in
  alphabetical order. The builder takes the paths from left to right and
  adds the side bearings itself, so only the order matters.
- List it in `font.json` (`glyphs`) at the same place, with its glyph name
  and character. A glyph that looks too far from its neighbours (open
  shapes such as the Y) can set its own side bearings, `"bearings": [left,
  right]` in drawing units (default 60).
- Bump `version` in `font.json`, then rebuild.

The stroke is about 105 drawing units wide (65 in font units), with 30-unit
corner fillets; the vertical bar of the B and D stands apart from the rest
of the letter.
