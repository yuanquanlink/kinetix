import unittest

from app.domain import angle_degrees, avatar_parameters, classify_body_type, severity
from app.schemas import RatioMetric


def metric(key: str, value: float) -> RatioMetric:
    return RatioMetric(key=key, label=key, value=value, display=str(value), reference="", formula="", status="estimate", confidence=80)


class DomainTests(unittest.TestCase):
    def test_severity_boundaries(self) -> None:
        self.assertEqual(severity(2.9, 3, 6, 10), "normal")
        self.assertEqual(severity(4, 3, 6, 10), "mild")
        self.assertEqual(severity(7, 3, 6, 10), "moderate")
        self.assertEqual(severity(12, 3, 6, 10), "severe")

    def test_pear_classification_and_avatar(self) -> None:
        ratios = [metric("shoulder_waist", 1.02), metric("waist_hip", .78), metric("leg_index", .51)]
        label, code = classify_body_type(ratios)
        self.assertEqual((label, code), ("梨型", "pear"))
        avatar = avatar_parameters(code, ratios)
        self.assertGreater(avatar.hip_scale, avatar.shoulder_scale)

    def test_shoulder_angle_is_mirror_safe(self) -> None:
        self.assertAlmostEqual(angle_degrees((.7, .3, 1), (.3, .3, 1)), 0)
        self.assertLess(angle_degrees((.7, .30, 1), (.3, .33, 1)), 5)


if __name__ == "__main__":
    unittest.main()
