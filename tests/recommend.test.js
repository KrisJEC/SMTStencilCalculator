const test = require("node:test");
const assert = require("node:assert");
const R = require("../recommend.js");

test("cutoffs: exactly 0.250 uses T4 with nano; exactly 0.300 no nano", () => {
  let p = R.pasteCoating(0.25);
  assert.deepEqual([p.paste, p.nanoRequired, p.specialOrder], ["T4", true, false]);
  p = R.pasteCoating(0.3);
  assert.deepEqual([p.paste, p.nanoRequired, p.specialOrder], ["T4", false, false]);
  p = R.pasteCoating(0.2499999);
  assert.deepEqual([p.paste, p.nanoRequired, p.specialOrder], ["T5", true, true]);
  p = R.pasteCoating(0.2999999);
  assert.deepEqual([p.paste, p.nanoRequired], ["T4", true]);
});
test("starting radius passes: T4 0.076, T5 0.050", () => {
  let r = R.recommend(0.5, 0.3, 0.125);
  assert.equal(r.status, "ok"); assert.ok(Math.abs(r.radius - 0.076) < 1e-12);
  r = R.recommend(0.4, 0.2, 0.1);
  assert.equal(r.policy.paste, "T5"); assert.ok(Math.abs(r.radius - 0.05) < 1e-12);
});
test("0.30 x 0.30 in 0.125 foil needs review", () => {
  const r = R.recommend(0.3, 0.3, 0.125);
  assert.equal(r.status, "review"); assert.equal(r.reason, "area");
  assert.ok(r.peakAreaRatio < 0.66);
});
test("raised radius is smallest passing and applied radius keeps passing", () => {
  // sharp 0.4x0.4, T=0.1: AR=1.0 passes. Pick case where start radius lowers AR below 0.66.
  const l = 0.4, w = 0.4, t = 0.155; // sharp AR = 0.645? compute below
  const r = R.recommend(l, w, t);
  const sharp = R.areaRatio(l, w, t, 0);
  if (r.status === "ok" && r.reason === "raised") {
    assert.ok(R.areaRatio(l, w, t, r.radius) >= 0.66);
    assert.ok(R.areaRatio(l, w, t, r.radius - 1e-6) < 0.66);
    assert.ok(r.radius > r.startRadius);
  }
  assert.ok(sharp > 0);
});
test("raised radius exercise", () => {
  // search for a case that actually requires raising
  let found = null;
  for (let t = 0.05; t < 0.2 && !found; t += 0.0005) {
    const r = R.recommend(0.4, 0.4, t);
    if (r.status === "ok" && r.reason === "raised") found = [t, r];
  }
  assert.ok(found, "expected a raised case");
  const [t, r] = found;
  assert.ok(R.areaRatio(0.4, 0.4, t, r.radius) >= 0.66);
  assert.ok(R.areaRatio(0.4, 0.4, t, r.exactRadius - 1e-7) < 0.66);
});
test("aspect ratio failure and no-fit", () => {
  assert.equal(R.recommend(0.5, 0.3, 0.25).reason, "aspect");
  const r = R.recommend(0.1, 0.1, 0.05); // r0=0.05 == rmax: fits exactly
  assert.ok(["ok", "review"].includes(r.status));
  assert.equal(R.recommend(0.08, 0.08, 0.04).reason, "nofit");
});
test("removed percentage and area", () => {
  const r = R.recommend(0.5, 0.3, 0.125);
  assert.ok(Math.abs(r.removedPct - (4 - Math.PI) * 0.076 ** 2 / 0.15 * 100) < 1e-9);
});

test("copied recommendation passes when re-entered, mm and mil", () => {
  const MIL = 0.0254;
  for (const fac of [1, MIL]) {
    const r = R.recommend(0.35, 0.22, 0.1076, fac);
    assert.equal(r.status, "ok");
    const typedMm = Number(String(r.display)) * fac; // what a user gets by typing the shown value
    assert.ok(R.areaRatio(0.35, 0.22, 0.1076, typedMm) >= 0.66 - R.TOL, "fac " + fac);
    assert.ok(typedMm <= 0.22 / 2 * (1 + R.TOL));
    assert.ok(Math.abs(typedMm - r.radius) < 1e-12);
  }
  const m = R.recommend(0.35, 0.22, 0.1076, 1);
  assert.ok(m.display >= 0.0502283 && m.display < 0.0510);
});
test("representable radius passes across many sizes and units", () => {
  for (const fac of [1, 0.0254]) for (let t = 0.07; t < 0.2; t += 0.0137)
    for (const [l, w] of [[0.35, 0.22], [0.4, 0.4], [0.5, 0.3], [0.45, 0.25]]) {
      const r = R.recommend(l, w, t, fac);
      if (r.status !== "ok") continue;
      const m = r.display * fac;
      assert.ok(R.areaRatio(l, w, t, m) >= 0.66 - R.TOL && m <= Math.min(l, w) / 2 * (1 + R.TOL));
    }
});
test("policy digits keep decision-relevant precision", () => {
  assert.equal(R.fmtMm(0.24999), "0.24999");
  assert.equal(R.fmtMm(0.25), "0.25");
  assert.equal(R.pasteCoating(0.24999).paste, "T5");
});
test("ratio display never reads like the cutoff while failing", () => {
  const D = 0.32999995, ar = D / (4 * 0.125);
  assert.ok(ar < 0.66 - R.TOL);
  const s = R.nearDisplay(ar, 0.66);
  assert.ok(Number(s) < 0.66, s);
  assert.equal(R.nearDisplay(0.66, 0.66), "0.6600");
  assert.equal(R.nearDisplay(0.66 - 1e-12, 0.66), "0.6600"); // within tolerance: passes
  assert.ok(Number(R.nearDisplay(1.5 - 1e-6, 1.5)) < 1.5);
  assert.equal(R.nearDisplay(1.5, 1.5), "1.5000");
  assert.ok(Number(R.nearDisplay(0.65996, 0.66)) < 0.66);
  assert.equal(R.nearDisplay(0.7, 0.66), "0.70");
});

test("process-review state: radius still recommended but flagged with copy", () => {
  const r = R.recommend(0.5, 0.19, 0.07, 1);
  assert.equal(r.status, "ok");
  assert.ok(Math.abs(r.display - 0.05) < 1e-9);
  assert.equal(r.policy.processReview, true);
  assert.equal(r.policy.paste, "T5");
  assert.match(R.PROCESS_REVIEW_COPY, /Confirm the paste process before fabrication/);
  // existing cutoffs unchanged
  assert.equal(R.pasteCoating(0.25).paste, "T4");
  assert.equal(R.pasteCoating(0.3).nanoRequired, false);
  assert.equal(R.pasteCoating(0.2).processReview, false);
});
