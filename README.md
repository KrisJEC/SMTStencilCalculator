<p align="center"><a href="https://www.JourneyElectronics.com"><img src="logo.png" alt="Journey Electronics Corp." width="300"></a></p>

<h1 align="center"><font color="#0000FF">SMT Stencil Calculator</font></h1>

**Easiest: open the [web calculator](https://krisjec.github.io/SMTStencilCalculator/)** - no install, just type your numbers. (The link is case-sensitive.)

The web page can also read a solder paste Gerber file (step 3, runs in your browser, nothing is uploaded) and tell you the stencil powder type and whether nanocoating is needed.

Small, dependency-free Python script (3.8+) that calculates stencil aperture
**area ratio**, **aspect ratio**, **circularity factor** and **rounded (corner-radius) apertures**.

```
git clone https://github.com/krisjec/smtstencilcalculator
cd smtstencilcalculator
python3 stencil_calc.py --shape rect -t 0.12 -l 0.5 -w 0.3 -r 0.05
```

Units are your choice (mm, mil...) but must be the same for every value.

## Usage

| Option | Meaning |
|---|---|
| `--shape rect\|circle` | aperture shape |
| `-t, --thickness` | stencil foil thickness |
| `-l, --length` / `-w, --width` | rectangular opening size |
| `-d, --diameter` | circular opening diameter |
| `-r, --radius` | corner radius for rectangles (default 0) |
| `--json` | machine-readable output |

Examples:

```
$ python3 stencil_calc.py --shape rect -t 0.125 -l 0.5 -w 0.5
Area ratio 1.000 (OK), Aspect ratio 4.000, Circularity 0.7854

$ python3 stencil_calc.py --shape circle -t 0.125 -d 0.5 --json
```

## Formulas

- **Area ratio** (IPC-7525) = opening area / aperture wall area = `(L*W) / (2*(L+W)*T)`
  for a rectangle; `D / (4T)` for a circle. General form: `area / (perimeter * T)`. Guideline: ≥ 0.66.
- **Aspect ratio** (IPC-7525) = smallest opening dimension / thickness. Guideline: ≥ 1.5.
- **Circularity factor** = `4π * area / perimeter²`. 1.0 is a perfect circle, a square is π/4 ≈ 0.785.
- **Rounded aperture**: corner radius `r` on a rectangle gives
  area = `L*W - (4-π)r²`, perimeter = `2(L+W) - (8-2π)r`. Area ratio and circularity are
  then computed from these. `r` must be ≤ min(L, W)/2 (at the limit a square becomes a circle).

## Assumptions

- "Rounded aperture" is interpreted as **corner radius on a rectangular aperture**.
  If you meant something else (e.g. a rounded-corner reduction rule), say so and it can be changed.
- "Circularity factor" is the isoperimetric definition above, since IPC-7525 does not define one.
- Pass/fail flags use the IPC-7525 guidelines (0.66 area ratio, 1.5 aspect ratio).

## Tests

```
python3 -m unittest discover -s tests
```
These also run automatically on GitHub Actions.

---
Provided by [Journey Electronics Corp.](https://www.JourneyElectronics.com)

_Styling follows the JEC logo palette (blue `#0000FF`, yellow, magenta, black). Terminal output uses blue/yellow when run in a colour terminal (set `NO_COLOR=1` to disable)._

## Corner-radius recommendation

For rectangles/squares the web page recommends a stencil corner radius (paste-layer guidance only; copper land patterns follow the component maker's drawing) and has an **Apply recommended radius** button. The CLI has `--recommend` (values in mm). Rules: min(L,W) or D >= 0.300 mm standard T4, no nano required by this rule; 0.250 to <0.300 mm T4 with nanocoating; <0.250 mm special-order T5 with nanocoating. Start radius = 2x max grain (T4 0.076 mm, T5 0.050 mm), raised only if area ratio (0.66) needs it; aspect ratio target 1.5. Process review flag is below 0.200 mm (provisional, pending Journey confirmation).
