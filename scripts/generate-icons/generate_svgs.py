# Generates the Univia icon SVG masters. Geometry on a 64-unit grid.
# Usage: python3 scripts/generate-icons/generate_svgs.py <out-dir>
# See README.md in this folder for the PNG/ICO export steps.
import os, sys
OUT = sys.argv[1] if len(sys.argv) > 1 else "icon-src"
os.makedirs(OUT, exist_ok=True)
R = 11  # concave corner bite radius (mirrors the logo's notched plate)
U = "M25 14V39A7 7 0 0 0 39 39V14"  # condensed U, stroke 8, butt caps

def plate(x, y, s, r=R):
    k = s / 64; r *= k
    return (f"M{x+r:.3f} {y:.3f}H{x+s-r:.3f}A{r:.3f} {r:.3f} 0 0 0 {x+s:.3f} {y+r:.3f}"
            f"V{y+s-r:.3f}A{r:.3f} {r:.3f} 0 0 0 {x+s-r:.3f} {y+s:.3f}"
            f"H{x+r:.3f}A{r:.3f} {r:.3f} 0 0 0 {x:.3f} {y+s-r:.3f}"
            f"V{y+r:.3f}A{r:.3f} {r:.3f} 0 0 0 {x+r:.3f} {y:.3f}Z")

def rivets(x, y, s):
    k = s / 64; d = 4.6 * k; r = 2.6 * k
    pts = [(x+d, y+d), (x+s-d, y+d), (x+d, y+s-d), (x+s-d, y+s-d)]
    return "".join(f'<circle cx="{a:.3f}" cy="{b:.3f}" r="{r:.3f}"/>' for a, b in pts)

def mark(x, y, s, with_rivets):
    """Plate with the U knocked out (transparent), optional rivets. Uses currentColor."""
    k = s / 64
    u = f'<path d="{U}" transform="translate({x:.3f} {y:.3f}) scale({k:.4f})" fill="none" stroke="#000" stroke-width="8"/>'
    m = (f'<mask id="u" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">'
         f'<rect width="100%" height="100%" fill="#fff"/>{u}</mask>')
    body = f'<path d="{plate(x, y, s)}" mask="url(#u)"/>'
    return m, body + (rivets(x, y, s) if with_rivets else "")

def favicon():
    m, b = mark(0, 0, 64, False)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<style>g{{fill:#252525}}@media (prefers-color-scheme:dark){{g{{fill:#FCFCFC}}}}</style>
<defs>{m}</defs><g>{b}</g></svg>
'''

def tile(size_units, plate_units, bg, fg, rivet_fg, with_rivets=True, solid_u=None):
    o = (size_units - plate_units) / 2
    m, b = mark(o, o, plate_units, False)
    if solid_u:  # paint the U instead of knocking it out: legible on any backdrop
        k = plate_units / 64
        m = ""
        b = (f'<path d="{plate(o, o, plate_units)}"/>'
             f'<path d="{U}" transform="translate({o:.3f} {o:.3f}) scale({k:.4f})" fill="none" stroke="{solid_u}" stroke-width="8"/>')
    rv = f'<g fill="{rivet_fg}">{rivets(o, o, plate_units)}</g>' if with_rivets else ""
    bgr = f'<rect width="{size_units}" height="{size_units}" fill="{bg}"/>' if bg else ""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size_units} {size_units}">
<defs>{m}</defs>{bgr}<g fill="{fg}">{b}</g>{rv}</svg>
'''

open(f"{OUT}/favicon.svg", "w").write(favicon())
# purpose "any": transparent, plate nearly full-bleed, rivets on
open(f"{OUT}/icon-any.svg", "w").write(tile(64, 64, None, "#252525", "#252525", solid_u="#FCFCFC"))
# apple-touch: iOS fills transparency black and rounds corners itself -> solid light bg
open(f"{OUT}/apple-touch.svg", "w").write(tile(100, 70, "#FCFCFC", "#252525", "#252525"))
# maskable: whole mark (incl. rivets) inside the 80% safe circle
open(f"{OUT}/maskable.svg", "w").write(tile(100, 60, "#FCFCFC", "#252525", "#252525"))
# small ico frames: no rivets, they turn to noise below 48px
open(f"{OUT}/ico.svg", "w").write(tile(64, 64, None, "#252525", "#252525", with_rivets=False, solid_u="#FCFCFC"))
