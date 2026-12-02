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
  assert.ok(R.areaRatio(0.4, 0.4, t, r.radius - 1e-7) < 0.66);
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
