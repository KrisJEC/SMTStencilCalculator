import math
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from stencil_calc import calculate, main  # noqa: E402


class T(unittest.TestCase):
    def test_square_area_ratio(self):
        # 0.5x0.5 aperture, 0.125 foil: 0.25/(4*0.5*0.125)=1.0
        r = calculate("rect", 0.125, length=0.5, width=0.5)
        self.assertAlmostEqual(r["area_ratio"], 1.0)
        self.assertAlmostEqual(r["aspect_ratio"], 4.0)

    def test_circle(self):
        r = calculate("circle", 0.125, diameter=0.5)
        self.assertAlmostEqual(r["area_ratio"], 0.5 / (4 * 0.125))
        self.assertAlmostEqual(r["circularity_factor"], 1.0)

    def test_square_circularity(self):
        r = calculate("rect", 0.1, length=1, width=1)
        self.assertAlmostEqual(r["circularity_factor"], math.pi / 4)

    def test_full_radius_is_circle(self):
        r = calculate("rect", 0.1, length=1, width=1, radius=0.5)
        self.assertAlmostEqual(r["circularity_factor"], 1.0)
        self.assertAlmostEqual(r["area_ratio"], 1 / (4 * 0.1))

    def test_rounded_area(self):
        r = calculate("rect", 0.1, length=2, width=1, radius=0.2)
        self.assertAlmostEqual(r["aperture_area"], 2 - (4 - math.pi) * 0.04)

    def test_bad_radius(self):
        with self.assertRaises(ValueError):
            calculate("rect", 0.1, length=1, width=1, radius=0.6)

    def test_threshold_tolerance(self):
        # T=0.094: D=0.24816 -> area ratio 0.66 exactly; D=0.141 -> aspect ratio 1.5 exactly
        self.assertTrue(calculate("circle", 0.094, diameter=0.24816)["area_ratio_ok"])
        self.assertTrue(calculate("circle", 0.094, diameter=0.141)["aspect_ratio_ok"])
        self.assertFalse(calculate("circle", 0.094, diameter=0.2481)["area_ratio_ok"])

    def test_non_finite(self):
        with self.assertRaises(ValueError):
            calculate("rect", 1e-200, length=1e200, width=1e200)

    def test_cli(self):
        self.assertEqual(main(["--shape", "rect", "-t", "0.12", "-l", "0.5", "-w", "0.3", "-r", "0.05"]), 0)
        self.assertEqual(main(["--shape", "rect", "-t", "-1", "-l", "1", "-w", "1"]), 2)


if __name__ == "__main__":
    unittest.main()


class Recommend(unittest.TestCase):
    def test_policy_cutoffs(self):
        from stencil_calc import paste_coating
        p = paste_coating(0.25)
        self.assertEqual((p["paste"], p["nano_required"], p["special_order"]), ("T4", True, False))
        p = paste_coating(0.3)
        self.assertEqual((p["paste"], p["nano_required"]), ("T4", False))
        p = paste_coating(0.2499999)
        self.assertEqual((p["paste"], p["nano_required"], p["special_order"]), ("T5", True, True))

    def test_start_radius_and_review(self):
        from stencil_calc import recommend_radius
        r = recommend_radius(0.5, 0.3, 0.125)
        self.assertEqual(r["status"], "ok")
        self.assertAlmostEqual(r["radius"], 0.076)
        r = recommend_radius(0.3, 0.3, 0.125)
        self.assertEqual((r["status"], r["reason"]), ("review", "area"))
        self.assertEqual(recommend_radius(0.5, 0.3, 0.25)["reason"], "aspect")
        r = recommend_radius(0.4, 0.2, 0.1)
        self.assertEqual(r["policy"]["paste"], "T5")
        self.assertAlmostEqual(r["radius"], 0.05)

    def test_recommended_radius_passes_when_retyped(self):
        from stencil_calc import recommend_radius, calculate
        r = recommend_radius(0.35, 0.22, 0.1076)
        self.assertEqual(r["status"], "ok")
        typed = float(f"{r['radius']:.10g}")
        self.assertTrue(calculate("rect", 0.1076, length=0.35, width=0.22, radius=typed)["area_ratio_ok"])
        self.assertGreaterEqual(r["radius"], 0.0502283)

    def test_process_review_state_still_recommends(self):
        from stencil_calc import recommend_radius
        r = recommend_radius(0.5, 0.19, 0.07)
        self.assertEqual(r["status"], "ok")
        self.assertTrue(r["policy"]["process_review"])
        self.assertEqual(r["policy"]["paste"], "T5")
