import unittest

from scripts.discover_polyhaven_city_assets_v2 import (
    CITY_THEMES, ROLE_TERMS, building_screen, classify_city_themes,
    classify_roles, hits, searchable_text, summarize_city_coverage,
)


class CityAssetDiscoveryTests(unittest.TestCase):
    def test_all_nine_cities_are_covered(self):
        self.assertEqual(len(CITY_THEMES), 9)
        self.assertEqual(set(CITY_THEMES), {
            "SolsticeBay", "VerdantReach", "NexusDelta", "AuroraHeights",
            "SaffronDunes", "MonsoonHarbour", "EclipseCentral",
            "OriginPlains", "AtlasFrontier",
        })

    def test_all_ten_functional_roles_are_present(self):
        self.assertEqual(len(ROLE_TERMS), 10)
        for role in (
            "residential", "commercial", "civic_cultural",
            "transport_industrial", "landmark", "street_furniture",
            "vegetation", "terrain", "recreation", "interior",
        ):
            self.assertIn(role, ROLE_TERMS)

    def test_term_matching_uses_word_boundaries(self):
        self.assertEqual(hits("a tower in a city", ("tower", "tow")), ["tower"])
        self.assertEqual(hits("street light and lamp post", ("lamp post",)), ["lamp post"])

    def test_searchable_text_normalizes_separators_and_tags(self):
        text = searchable_text({
            "name": "Modern_Apartment",
            "description": None,
            "category": "Urban-Building",
            "tags": ["high-rise", "residential"],
        })
        self.assertIn("modern apartment", text)
        self.assertIn("urban building", text)
        self.assertIn("high rise", text)
        self.assertIn("residential", text)

    def test_malformed_tags_do_not_break_discovery(self):
        text = searchable_text({"name": "Oak Tree", "tags": "not-a-list"})
        self.assertEqual(hits(text, ROLE_TERMS["vegetation"]), ["tree"])

    def test_description_only_keywords_do_not_create_role_or_city_matches(self):
        asset = {
            "name": "Plain Storage Crate",
            "category": "Containers & Storage/Boxes & Crates",
            "description": "A coastal office building beside a harbour and forest",
            "tags": [],
        }
        self.assertEqual(classify_roles(asset), {})
        self.assertEqual(classify_city_themes(asset), {})

    def test_bench_vice_is_not_classified_as_street_furniture(self):
        asset = {
            "name": "Bench Vice 01",
            "category": "Tools & Equipment/Workshop Equipment/Vices & Clamps",
            "tags": [],
        }
        self.assertNotIn("street_furniture", classify_roles(asset))

    def test_catalogue_tags_do_not_promote_school_desk_to_civic_building(self):
        asset = {
            "name": "School Desk 01",
            "category": "Furniture/Tables/Desks",
            "tags": ["school", "classroom"],
        }
        self.assertNotIn("civic_cultural", classify_roles(asset))

    def test_picnic_table_is_not_street_furniture_or_recreation_site(self):
        asset = {
            "name": "Wooden Picnic Table",
            "category": "Furniture/Tables/Outdoor Tables",
            "tags": ["bench", "park"],
        }
        roles = classify_roles(asset)
        self.assertNotIn("street_furniture", roles)
        self.assertNotIn("recreation", roles)

    def test_modular_facade_is_not_a_residential_building(self):
        asset = {
            "name": "Modular Urban Apartments Facade",
            "category": "Architecture/Facades & Modules/Building Facades",
            "tags": ["house", "residential"],
        }
        self.assertNotIn("residential", classify_roles(asset))

    def test_office_furniture_is_not_classified_as_commercial_building(self):
        asset = {
            "name": "Metal Office Desk",
            "category": "Furniture/Tables/Desks",
            "tags": ["office"],
        }
        self.assertNotIn("commercial", classify_roles(asset))
        self.assertIn("interior", classify_roles(asset))

    def test_building_category_and_title_are_required_for_commercial_role(self):
        asset = {
            "name": "Modern Office Building",
            "category": "Architecture/Buildings",
            "tags": [],
        }
        self.assertIn("commercial", classify_roles(asset))

    def test_city_theme_matches_do_not_come_from_generic_category_or_description(self):
        asset = {
            "name": "Industrial Storage Cabinet",
            "category": "Furniture/Storage Furniture",
            "description": "A modern harbour office in a tropical forest",
            "tags": [],
        }
        self.assertEqual(classify_city_themes(asset), {})

    def test_modular_facade_is_rejected_as_a_building_candidate(self):
        asset = {
            "name": "Modular Urban Apartments Facade",
            "category": "Architecture/Facades & Modules/Building Facades",
            "categories": ["buildings"],
        }
        self.assertEqual(building_screen(asset), "reject-component-or-modular-title")

    def test_whole_building_title_still_requires_review_and_import(self):
        asset = {
            "name": "Modern Residential Tower",
            "category": "Architecture/Buildings",
            "categories": ["buildings"],
        }
        self.assertEqual(
            building_screen(asset),
            "candidate-needs-dimensions-visual-and-unity-import-review",
        )

    def test_non_architecture_prop_is_not_a_building_candidate(self):
        asset = {
            "name": "City Bench",
            "category": "Furniture/Seating/Benches",
        }
        self.assertEqual(building_screen(asset), "not-building-category")

    def test_zero_candidate_city_remains_an_explicit_coverage_gap(self):
        coverage = summarize_city_coverage([])
        cities_without_candidates = sorted(
            city for city, data in coverage.items() if data["candidate_count"] == 0
        )
        cities_without_buildings = sorted(
            city for city, data in coverage.items()
            if data["unverified_whole_building_screen_candidates"] == 0
        )
        self.assertEqual(cities_without_candidates, sorted(CITY_THEMES))
        self.assertEqual(cities_without_buildings, sorted(CITY_THEMES))

    def test_nonbuilding_candidates_do_not_satisfy_whole_building_city_coverage(self):
        coverage = summarize_city_coverage([{
            "possible_city_theme_matches": {"EclipseCentral": ["downtown"]},
            "roles": {"vegetation": ["tree"]},
            "building_screen": "not-building-category",
        }])
        self.assertEqual(coverage["EclipseCentral"]["candidate_count"], 1)
        self.assertEqual(
            coverage["EclipseCentral"]["unverified_whole_building_screen_candidates"], 0
        )

    def test_city_coverage_keeps_all_nine_cities_and_separates_possible_matches(self):
        coverage = summarize_city_coverage([{
            "possible_city_theme_matches": {"SolsticeBay": ["coastal"]},
            "roles": {"vegetation": ["tree"]},
            "building_screen": "not-whole-building-title",
        }])
        self.assertEqual(set(coverage), set(CITY_THEMES))
        self.assertEqual(coverage["SolsticeBay"]["candidate_count"], 1)
        self.assertEqual(coverage["SolsticeBay"]["roles"]["vegetation"], 1)
        self.assertEqual(coverage["VerdantReach"]["candidate_count"], 0)
        self.assertEqual(
            coverage["SolsticeBay"]["unverified_whole_building_screen_candidates"], 0
        )


if __name__ == "__main__":
    unittest.main()
