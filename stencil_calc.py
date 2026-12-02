#!/usr/bin/env python3
"""SMT stencil aperture calculator.

Calculates aperture area ratio, aspect ratio, circularity factor and
corner-rounded rectangular apertures. Units are arbitrary but must be
consistent (all mm, or all mils, ...).
"""
import argparse
import json
import math
import os
import sys


def _pos(name, v):
    if v is None or not math.isfinite(v) or v <= 0:
        raise ValueError(f"{name} must be a positive number")
    return float(v)


def shape_metrics(shape, length=None, width=None, diameter=None, radius=0.0):
    """Return (area, perimeter) of the aperture opening."""
    if shape == "circle":
        d = _pos("diameter", diameter)
        return math.pi * d * d / 4, math.pi * d
    l, w = _pos("length", length), _pos("width", width)
    r = float(radius or 0.0)
    if r < 0 or r > min(l, w) / 2 + 1e-12:
        raise ValueError("corner radius must be between 0 and min(length, width)/2")
    area = l * w - (4 - math.pi) * r * r
    perim = 2 * (l + w) - (8 - 2 * math.pi) * r
    return area, perim


def _calculate(shape, thickness, length=None, width=None, diameter=None, radius=0.0):
    t = _pos("thickness", thickness)
    area, perim = shape_metrics(shape, length, width, diameter, radius)
    wall_area = perim * t
    res = {
        "shape": shape,
        "thickness": t,
        "aperture_area": area,
        "aperture_perimeter": perim,
        "area_ratio": area / wall_area,  # IPC-7525: opening area / wall area
        "circularity_factor": 4 * math.pi * area / perim ** 2,  # 1.0 = circle
    }
    if shape == "circle":
        res["aspect_ratio"] = diameter / t
    else:
        res["aspect_ratio"] = min(length, width) / t  # IPC-7525: smallest opening / thickness
        res["corner_radius"] = float(radius or 0.0)
        res["rounded_area_loss"] = (4 - math.pi) * res["corner_radius"] ** 2
    for k in ("aperture_area", "aperture_perimeter", "area_ratio", "circularity_factor", "aspect_ratio"):
        if not math.isfinite(res[k]):
            raise ValueError("values too large or too small to calculate")
    tol = 1e-9  # avoid false failures from floating-point error at the cutoffs
    res["area_ratio_ok"] = res["area_ratio"] >= 0.66 - tol  # IPC-7525 guideline
    res["aspect_ratio_ok"] = res["aspect_ratio"] >= 1.5 - tol
    return res


K = 4 - math.pi
GRAIN_MM = {"T4": 0.038, "T5": 0.025}
PROCESS_REVIEW_BELOW_MM = 0.200  # PROVISIONAL: pending Journey's confirmation, not an established supplier cutoff


def paste_coating(min_dim_mm):
    """Journey paste/coating policy from min(L, W) or D, in mm."""
    tol = 1e-9
    t5 = min_dim_mm < 0.250 - tol
    return {
        "paste": "T5" if t5 else "T4",
        "special_order": t5,
        "nano_required": min_dim_mm < 0.300 - tol,
        "process_review": min_dim_mm < PROCESS_REVIEW_BELOW_MM - tol,
    }


def _ar(l, w, t, r):
    return (l * w - K * r * r) / ((2 * (l + w) - 2 * K * r) * t)


def peak_radius(l, w):
    s = l + w
    return l * w / (s + math.sqrt(max(0.0, s * s - K * l * w)))


def _representable(r, l, w, t, rmax):
    """Smallest typed mm value >= r that still passes the area ratio when re-entered."""
    for d in range(3, 15):
        sc = 10 ** (d - 1 - math.floor(math.log10(r)))
        c = math.ceil(r * sc - 1e-9)
        if c / sc < r * (1 - 1e-12):
            c += 1
        m = float(f"{c / sc:.14g}")
        if m <= rmax * (1 + 1e-9) and _ar(l, w, t, m) >= 0.66 - 1e-9:
            return m
    return r


def recommend_radius(length, width, thickness):
    """Recommend a corner radius (canonical mm) for a rectangular opening.

    Starts at 2x the paste's max grain diameter; if only area ratio fails, finds the
    smallest larger radius that passes on the increasing branch of the area ratio.
    Returns a dict with status "ok" or "review".
    """
    l, w, t = _pos("length", length), _pos("width", width), _pos("thickness", thickness)
    tol = 1e-9
    m = min(l, w)
    rmax = m / 2
    pc = paste_coating(m)
    r0 = 2 * GRAIN_MM[pc["paste"]]
    out = {"policy": pc, "status": "review", "radius": None, "reason": "",
           "start_radius": r0, "max_radius": rmax}
    if not (m / t >= 1.5 - tol):
        out["reason"] = "aspect"
        return out
    if r0 > rmax * (1 + tol):
        out["reason"] = "nofit"
        return out
    r = min(r0, rmax)
    if _ar(l, w, t, r) >= 0.66 - tol:
        out["reason"] = "start"
    else:
        pk = peak_radius(l, w)
        hi = min(max(pk, r), rmax)
        lo = r
        if pk < r or not _ar(l, w, t, hi) >= 0.66:
            out["reason"] = "area"
            out["peak_area_ratio"] = _ar(l, w, t, hi)
            return out
        for _ in range(200):
            mid = (lo + hi) / 2
            if _ar(l, w, t, mid) >= 0.66:
                hi = mid
            else:
                lo = mid
        r = hi
        out["reason"] = "raised"
    out["exact_radius"] = r
    r = _representable(r, l, w, t, rmax)
    out.update(status="ok", radius=r, area=l * w - K * r * r,
               area_ratio=_ar(l, w, t, r), removed_pct=K * r * r / (l * w) * 100)
    return out


def main(argv=None):
    p = argparse.ArgumentParser(description="SMT stencil aperture calculator")
    p.add_argument("--shape", choices=["rect", "circle"], required=True)
    p.add_argument("--thickness", "-t", type=float, required=True, help="stencil foil thickness")
    p.add_argument("--length", "-l", type=float)
    p.add_argument("--width", "-w", type=float)
    p.add_argument("--diameter", "-d", type=float)
    p.add_argument("--radius", "-r", type=float, default=0.0, help="corner radius (rect only)")
    p.add_argument("--recommend", action="store_true", help="recommend a corner radius (rect only; values must be in mm)")
    p.add_argument("--json", action="store_true", help="output JSON")
    a = p.parse_args(argv)
    try:
        if a.shape == "rect" and (a.length is None or a.width is None):
            p.error("--shape rect needs --length and --width")
        if a.shape == "circle" and a.diameter is None:
            p.error("--shape circle needs --diameter")
        res = calculate(a.shape, a.thickness, a.length, a.width, a.diameter, a.radius)
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    rec = None
    if a.recommend and a.shape == "rect":
        try:
            rec = recommend_radius(a.length, a.width, a.thickness)
        except ValueError as e:
            print(f"error: {e}", file=sys.stderr)
            return 2
        res["recommendation"] = rec
    if a.json:
        print(json.dumps(res, indent=2))
    else:
        c = sys.stdout.isatty() and "NO_COLOR" not in os.environ
        blue, yel, rst = ("\033[1;34m", "\033[1;33m", "\033[0m") if c else ("", "", "")
        print(f"{blue}JEC - Journey Electronics Corp. | Stencil Aperture Calculator{rst}")
        print(f"{yel}{'-' * 58}{rst}")
        print(f"Aperture area       : {res['aperture_area']:.5f}")
        print(f"Aperture perimeter  : {res['aperture_perimeter']:.5f}")
        print(f"Area ratio          : {res['area_ratio']:.4f}  ({'OK' if res['area_ratio_ok'] else 'BELOW 0.66'})")
        print(f"Aspect ratio        : {res['aspect_ratio']:.3f}  ({'OK' if res['aspect_ratio_ok'] else 'BELOW 1.5'})")
        print(f"Circularity factor  : {res['circularity_factor']:.4f}")
        if a.shape == "rect":
            print(f"Corner radius       : {res['corner_radius']}  (area removed {res['rounded_area_loss']:.5f})")
        if rec:
            pc = rec["policy"]
            print(f"Paste               : {pc['paste']}{' (special order)' if pc['special_order'] else ''}"
                  f"{', nanocoating required' if pc['nano_required'] else ''}")
            if rec["status"] == "ok":
                print(f"Recommended radius  : {rec['radius']:.5f}  (area removed {rec['removed_pct']:.2f}%)")
            else:
                print("Recommended radius  : none - review stencil thickness or aperture size")
    return 0


def calculate(*args, **kwargs):
    try:
        return _calculate(*args, **kwargs)
    except (OverflowError, ZeroDivisionError):
        raise ValueError("values too large or too small to calculate")


if __name__ == "__main__":
    sys.exit(main())
