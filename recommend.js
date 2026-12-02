/* Stencil corner-radius recommendation and paste/coating policy.
   All inputs and outputs are canonical mm. Full precision is used throughout;
   rounded display values must never drive classification. Mirrors stencil_calc.py. */
(function (root) {
  "use strict";
  var K = 4 - Math.PI;
  var TOL = 1e-9;
  var AR_TARGET = 0.66, ASPECT_TARGET = 1.5;
  var T4_CUTOFF_MM = 0.300, NANO_CUTOFF_MM = 0.250;
  var GRAIN_MM = { T4: 0.038, T5: 0.025 };
  // PROVISIONAL, pending Journey's confirmation: not an established supplier cutoff.
  // Below this smallest dimension the design is flagged for process review.
  var PROCESS_REVIEW_BELOW_MM = 0.200;

  function pasteCoating(minMm) {
    var t5 = minMm < NANO_CUTOFF_MM - TOL;
    var nano = minMm < T4_CUTOFF_MM - TOL;
    return {
      paste: t5 ? "T5" : "T4",
      specialOrder: t5,
      nanoRequired: nano,
      processReview: minMm < PROCESS_REVIEW_BELOW_MM - TOL
    };
  }
  function area(l, w, r) { return l * w - K * r * r; }
  function perim(l, w, r) { return 2 * (l + w) - 2 * K * r; }
  function areaRatio(l, w, t, r) { return area(l, w, r) / (perim(l, w, r) * t); }
  function peakRadius(l, w) {
    var s = l + w;
    return (l * w) / (s + Math.sqrt(Math.max(0, s * s - K * l * w)));
  }

  // Returns the recommendation for a rectangle/square opening (mm).
  function recommend(l, w, t, fac) {
    var m = Math.min(l, w), rmax = m / 2;
    var pc = pasteCoating(m);
    var grain = GRAIN_MM[pc.paste], r0 = 2 * grain;
    var out = { policy: pc, minDim: m, maxRadius: rmax, startRadius: r0,
                status: "review", radius: null, reason: "" };
    var aspect = m / t;
    if (!(aspect >= ASPECT_TARGET - TOL)) { out.reason = "aspect"; return out; }
    if (r0 > rmax * (1 + TOL)) { out.reason = "nofit"; return out; }
    var r = Math.min(r0, rmax);
    if (areaRatio(l, w, t, r) >= AR_TARGET - TOL) {
      out.status = "ok"; out.radius = r; out.reason = "start"; return finish(out, l, w, t, fac);
    }
    var hi = Math.min(Math.max(peakRadius(l, w), r), rmax), lo = r;
    if (peakRadius(l, w) < r || !(areaRatio(l, w, t, hi) >= AR_TARGET)) {
      out.reason = "area"; out.peakAreaRatio = areaRatio(l, w, t, hi); return out;
    }
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (areaRatio(l, w, t, mid) >= AR_TARGET) hi = mid; else lo = mid;
    }
    out.status = "ok"; out.radius = hi; out.reason = "raised";
    return finish(out, l, w, t, fac);
  }
  // Smallest typed value (in the display unit, factor fac mm per unit) that is >= r and,
  // when re-entered, still passes the area ratio inside the legal radius range.
  function representable(r, fac, l, w, t, rmax) {
    var x = r / fac;
    for (var d = 3; d <= 14; d++) {
      var sc = Math.pow(10, d - 1 - Math.floor(Math.log10(x)));
      var c = Math.ceil(x * sc - 1e-9);
      if (c / sc * fac < r * (1 - 1e-12)) c++;
      var typed = Number((c / sc).toPrecision(14)), m = typed * fac;
      if (m <= rmax * (1 + TOL) && m <= rmax + 1e-12 && areaRatio(l, w, t, m) >= AR_TARGET - TOL
          && (m >= r || m >= r * (1 - 1e-12))) return { typed: typed, mm: m };
    }
    return { typed: Number((x).toPrecision(14)), mm: r };
  }
  // Ratio text that never reads equal to the cutoff when the value is below it.
  function nearDisplay(v, cut) {
    if (Math.abs(v - cut) >= 0.01) return v.toFixed(2);
    if (v < cut - TOL) {
      for (var p = 4; p <= 12; p++) { var s = v.toFixed(p); if (Number(s) < cut) return s; }
      return v.toPrecision(12);
    }
    return v.toFixed(4);
  }
  function fmtMm(v) { return String(Number(v.toPrecision(12))); }
  function finish(o, l, w, t, fac) {
    var rep = representable(o.radius, fac || 1, l, w, t, o.maxRadius);
    o.exactRadius = o.radius; o.radius = rep.mm; o.display = rep.typed;
    o.area = area(l, w, o.radius);
    o.areaRatio = areaRatio(l, w, t, o.radius);
    o.removedPct = K * o.radius * o.radius / (l * w) * 100;
    return o;
  }
  var PROCESS_REVIEW_COPY = "This radius passes the geometry checks. Confirm the paste process before fabrication.";
  var api = { PROCESS_REVIEW_COPY: PROCESS_REVIEW_COPY, recommend: recommend, nearDisplay: nearDisplay, fmtMm: fmtMm, representable: representable, pasteCoating: pasteCoating, peakRadius: peakRadius,
              areaRatio: areaRatio, TOL: TOL, K: K };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Recommend = api;
})(typeof self !== "undefined" ? self : this);
