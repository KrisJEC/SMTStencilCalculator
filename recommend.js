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
  // ASSUMPTION (to be confirmed by Journey): below this smallest dimension the
  // design is treated as outside verified paste supplier guidance.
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
  function recommend(l, w, t) {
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
      out.status = "ok"; out.radius = r; out.reason = "start"; return finish(out, l, w, t);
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
    return finish(out, l, w, t);
  }
  function finish(o, l, w, t) {
    o.area = area(l, w, o.radius);
    o.areaRatio = areaRatio(l, w, t, o.radius);
    o.removedPct = K * o.radius * o.radius / (l * w) * 100;
    return o;
  }
  var api = { recommend: recommend, pasteCoating: pasteCoating, peakRadius: peakRadius,
              areaRatio: areaRatio, TOL: TOL, K: K };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Recommend = api;
})(typeof self !== "undefined" ? self : this);
