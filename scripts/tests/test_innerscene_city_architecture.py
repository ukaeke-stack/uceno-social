import importlib.util
import json
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "innerscene_adapter",
    ROOT / "scripts" / "discover-innerscene-city-architecture.py",
)
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)


class InnersceneTests(unittest.TestCase):
    def source(self):
        return adapter.SOURCES[1]

    def page(self, license_text="Public domain (CC0)", origin="Original Innerscene model"):
        slug = self.source()["page"].rsplit("/", 1)[-1]
        return (
            f"<p>{license_text}</p><p>{origin}</p>"
            f"<p><strong>File:</strong><span>office-tower.glb</span></p>"
            f'<a href="/api/library/{slug}/download">Download GLB</a>'
        ).encode()

    def test_cc0_page_and_single_model_download_are_required(self):
        endpoint, filename = adapter.inspect_page(self.source(), self.page())
        self.assertIn(self.source()["page"].rsplit("/", 1)[-1], endpoint)
        self.assertEqual(filename, "office-tower.glb")

    def test_non_cc0_and_external_origin_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "does not prove"):
            adapter.inspect_page(self.source(), self.page("Attribution required"))
        with self.assertRaisesRegex(ValueError, "does not prove"):
            adapter.inspect_page(self.source(), self.page(origin="External contributor"))

    def test_ambiguous_download_links_are_rejected(self):
        page = self.page().replace(
            b"</a>",
            b"</a><a href='/api/library/other/download'>other</a>",
        )
        with self.assertRaisesRegex(ValueError, "exactly one"):
            adapter.inspect_page(self.source(), page)

    def test_city_theme_mismatch_is_rejected(self):
        wrong_city = dict(self.source(), city="AuroraHeights")
        with self.assertRaisesRegex(ValueError, "not relevant to the target city"):
            adapter.inspect_page(wrong_city, self.page())

    def test_manifest_is_valid_json_with_a_real_trailing_newline(self):
        manifest = {"schema_version": 1, "records": [], "failures": []}
        with tempfile.TemporaryDirectory() as directory:
            path = adapter.write_manifest(manifest, directory)
            raw = path.read_bytes()
            self.assertTrue(raw.endswith(b"\n"))
            self.assertEqual(json.loads(raw), manifest)


if __name__ == "__main__":
    unittest.main()
