"""
Build the SNCF Lightbox font from its Inkscape drawing (SNCF-Lightbox.svg)
and its description (font.json: metadata, drawing units and the glyphs, in
the left-to-right order of their paths in the drawing).

Pipeline:
- svgelements resolves all transforms and expands elliptical-arc corner
  fillets into cubic beziers.
- Each subpath is converted into an explicit edge list (line/cubic) in
  font-space coordinates (baseline at y=0, y growing upward).
- Contour-direction (winding) check: CFF/OpenType outlines are always
  filled with the nonzero winding rule, so an inner counter (a hole,
  e.g. the loop of a "D") MUST wind in the opposite direction from its
  outer contour, or the rasterizer will fill the hole in solid instead
  of leaving it open. This is computed per glyph (signed polygon area
  via the shoelace formula, nesting via a point-in-polygon test against
  the largest contour) and fixed automatically by reversing the point
  order of any hole that shares its outer contour's winding direction.
  This is exactly what FontForge's Validation > Find Problems > Fix does
  under the hood for "wrong direction" contours.
"""

import argparse
import json
import os
import numpy as np
from svgelements import SVG, Path, Move, Line, CubicBezier, Close, Arc
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen

UPM = 1000
HERE = os.path.dirname(os.path.abspath(__file__))


def expand_arcs(segments):
    out = []
    for seg in segments:
        if isinstance(seg, Arc):
            out.extend(seg.as_cubic_curves())
        else:
            out.append(seg)
    return out


def get_subpaths(path):
    """Split a path's segments into a list of subpaths (each a list of
    Line/CubicBezier segments, Move/Close stripped)."""
    segs = expand_arcs(path.segments(transformed=True))
    subpaths = []
    current = []
    for s in segs:
        if isinstance(s, Move):
            if current:
                subpaths.append(current)
            current = []
        elif isinstance(s, Close):
            if current:
                subpaths.append(current)
            current = []
        else:
            current.append(s)
    if current:
        subpaths.append(current)
    return subpaths


def to_edges(subpath, tf):
    """Convert a subpath's segments into ('L', p0, p1) / ('C', p0, c1, c2, p1)
    edges, with all points passed through tf()."""
    edges = []
    for seg in subpath:
        if isinstance(seg, Line):
            edges.append(("L", tf(seg.start), tf(seg.end)))
        elif isinstance(seg, CubicBezier):
            edges.append(("C", tf(seg.start), tf(seg.control1),
                          tf(seg.control2), tf(seg.end)))
    return edges


def reverse_edges(edges):
    rev = []
    for e in reversed(edges):
        if e[0] == "L":
            _, s, en = e
            rev.append(("L", en, s))
        else:
            _, s, c1, c2, en = e
            rev.append(("C", en, c2, c1, s))
    return rev


def sample_edges(edges, n=8):
    pts = []
    for e in edges:
        if e[0] == "L":
            p0, p1 = np.array(e[1]), np.array(e[2])
            for t in np.linspace(0, 1, n, endpoint=False):
                pts.append(p0 * (1 - t) + p1 * t)
        else:
            p0, p1, p2, p3 = (np.array(e[1]), np.array(e[2]),
                               np.array(e[3]), np.array(e[4]))
            for t in np.linspace(0, 1, n, endpoint=False):
                mt = 1 - t
                pts.append(mt**3 * p0 + 3 * mt**2 * t * p1
                           + 3 * mt * t**2 * p2 + t**3 * p3)
    return np.array(pts)


def polygon_area(pts):
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def point_in_polygon(pt, poly):
    x, y = pt
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y):
            x_int = (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi
            if x < x_int:
                inside = not inside
        j = i
    return inside


def fix_contour_directions(subpath_edges_list):
    """Ensure every hole winds opposite to the outer contour it sits in
    (nonzero-fill requirement). Returns a new list of edge lists."""
    if len(subpath_edges_list) <= 1:
        return subpath_edges_list

    samples = [sample_edges(e) for e in subpath_edges_list]
    areas = [polygon_area(s) for s in samples]
    outer_idx = int(np.argmax([abs(a) for a in areas]))
    outer_sign = np.sign(areas[outer_idx])
    outer_poly = samples[outer_idx]

    fixed = list(subpath_edges_list)
    for i, edges in enumerate(subpath_edges_list):
        if i == outer_idx:
            continue
        if point_in_polygon(samples[i][0], outer_poly):
            if np.sign(areas[i]) == outer_sign:
                fixed[i] = reverse_edges(edges)
    return fixed


def build_glyph(path, xmin, drawing, bearings):
    scale = drawing["capHeight"] / drawing["baseline"]
    left, right = bearings

    def tf(pt):
        x_local = (pt[0] - xmin) + left
        fx = x_local * scale
        fy = (drawing["baseline"] - pt[1]) * scale
        return (fx, fy)

    subpaths = get_subpaths(path)
    edge_lists = [to_edges(sp, tf) for sp in subpaths]
    edge_lists = fix_contour_directions(edge_lists)

    xmax = path.bbox()[2]
    advance = ((xmax - xmin) + left + right) * scale

    pen = T2CharStringPen(advance, None)
    for edges in edge_lists:
        if not edges:
            continue
        pen.moveTo(edges[0][1])
        for e in edges:
            if e[0] == "L":
                pen.lineTo(e[2])
            else:
                pen.curveTo(e[2], e[3], e[4])
        pen.closePath()

    return pen.getCharString(), advance


def parse_args():
    p = argparse.ArgumentParser(description="Build the SNCF Lightbox OTF from its SVG drawing")
    p.add_argument("--input", default=os.path.join(HERE, "SNCF-Lightbox.svg"), help="path to the source SVG")
    p.add_argument("--config", default=os.path.join(HERE, "font.json"), help="path to the font description")
    p.add_argument("--output", default=os.path.join(HERE, "..", "aspects", "fonts", "SNCF-Lightbox-Regular.otf"),
                   help="path to the OTF to write (default: the font used by generate-aspects)")
    return p.parse_args()


def main():
    args = parse_args()
    with open(args.config, encoding="utf-8") as f:
        config = json.load(f)
    drawing = config["drawing"]
    scale = drawing["capHeight"] / drawing["baseline"]
    cap_height = drawing["capHeight"]
    glyph_names = [g["name"] for g in config["glyphs"]]

    svg = SVG.parse(args.input)
    paths = [(e.bbox()[0], e) for e in svg.elements() if isinstance(e, Path)]
    paths.sort(key=lambda t: t[0])

    if len(paths) != len(glyph_names):
        raise SystemExit(f"{args.input}: {len(paths)} glyph paths, {len(glyph_names)} glyphs in {args.config}")

    glyph_order = [".notdef"] + glyph_names
    cmap = {ord(g["char"]): g["name"] for g in config["glyphs"]}

    char_strings = {}
    h_metrics = {}

    notdef_pen = T2CharStringPen(cap_height + 100, None)
    m = 40
    notdef_pen.moveTo((m, 0))
    notdef_pen.lineTo((cap_height + 100 - m, 0))
    notdef_pen.lineTo((cap_height + 100 - m, cap_height))
    notdef_pen.lineTo((m, cap_height))
    notdef_pen.closePath()
    char_strings[".notdef"] = notdef_pen.getCharString()
    h_metrics[".notdef"] = (cap_height + 100, m)

    for glyph, (xmin, path) in zip(config["glyphs"], paths):
        # side bearings: the drawing default, or the glyph's own [left, right]
        # (e.g. a smaller left one for the Y, whose arms leave room at its foot)
        bearings = glyph.get("bearings", [drawing["bearing"], drawing["bearing"]])
        cs, advance = build_glyph(path, xmin, drawing, bearings)
        char_strings[glyph["name"]] = cs
        lsb = int(round(bearings[0] * scale))
        h_metrics[glyph["name"]] = (int(round(advance)), lsb)

    space_width = int(round(drawing["space"] * scale))
    space_pen = T2CharStringPen(space_width, None)
    char_strings["space"] = space_pen.getCharString()
    h_metrics["space"] = (space_width, 0)
    glyph_order.append("space")
    cmap[0x20] = "space"

    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)

    family_name = config["familyName"]
    style_name = config["styleName"]
    full_name = f"{family_name} {style_name}"
    ps_name = f"{family_name.replace(' ', '-')}-{style_name}"
    version = config["version"]
    vendor = config["vendorId"]

    fb.setupCFF(
        ps_name,
        {"FullName": full_name, "Weight": style_name},
        char_strings,
        {},
    )
    fb.setupHorizontalMetrics(h_metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({
        "copyright": config["copyright"],
        "familyName": family_name,
        "styleName": style_name,
        "uniqueFontIdentifier": f"{version};{vendor};{ps_name}",
        "fullName": full_name,
        "version": f"Version {version}",
        "psName": ps_name,
        "manufacturer": config["manufacturer"],
        "description": config["description"],
    })
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, sTypoLineGap=200,
                usWinAscent=800, usWinDescent=200,
                achVendID=vendor,
                fsSelection=0x40,       # bit 6 = REGULAR (required: Word/DirectWrite
                                        # use this, together with fsSelection bit 0
                                        # ITALIC and bit 5 BOLD, to resolve which face
                                        # of a family to actually apply; left at 0 by
                                        # fontTools' default, a font can look selectable
                                        # in the font list yet silently fail to apply)
                ulCodePageRange1=1)     # bit 0 = Latin 1 / 1252, expected by Windows
                                        # for a font carrying Latin digits/letters
    fb.setupPost()
    fb.font["head"].fontRevision = float(version)

    fb.save(args.output)
    print("saved", args.output)


if __name__ == "__main__":
    main()
