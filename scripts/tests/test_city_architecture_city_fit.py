import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "uceno_city_architecture_acquisition",
    ROOT / "scripts" / "acquire-city-architecture.py",
)
acquisition = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(acquisition)


def candidate(title, tags):
    return {
        "title": title,
        "summary": "Complete realistic exterior building",
        "category": "buildings",
        "style": "realistic",
        "tags": tags,
        "stats": {"sizeMeters": [20, 12, 18]},
    }


class CityArchitectureCityFitTests(unittest.TestCase):
    def test_greek_island_building_is_not_misassigned_to_monsoon_harbour(self):
        model = candidate(
            "Greek Island Village and Harbour Office Building",
            ["realistic", "exterior", "harbour", "island"],
        )
        with self.assertRaisesRegex(ValueError, "target-city exclusions: greek"):
            acquisition.validate_complete_building(model, "MonsoonHarbour")

    def test_tropical_port_building_remains_eligible_for_monsoon_harbour(self):
        model = candidate(
            "Tropical Port Office Building",
            ["realistic", "exterior", "tropical", "port"],
        )
        self.assertEqual(
            acquisition.validate_complete_building(model, "MonsoonHarbour"),
            (20.0, 12.0, 18.0),
        )


if __name__ == "__main__":
    unittest.main()
