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
