import importlib.util, pathlib, unittest
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("innerscene_adapter",ROOT/"scripts"/"discover-innerscene-city-architecture.py")
adapter=importlib.util.module_from_spec(spec); spec.loader.exec_module(adapter)
class InnersceneTests(unittest.TestCase):
 def source(self): return adapter.SOURCES[1]
 def page(self,lic="Public domain (CC0)",origin="Original Innerscene model"):
  return (f'<p>{lic}</p><p>{origin}</p><p>File: office-tower.glb</p><a href="/api/library/{self.source()["slug"]}/download">Download GLB</a>').encode()
 def test_cc0_page_and_single_model_download_are_required(self):
  endpoint,name=adapter.inspect_page(self.source(),self.page())
  self.assertIn(self.source()["slug"],endpoint); self.assertEqual(name,"office-tower.glb")
 def test_non_cc0_and_external_origin_are_rejected(self):
  with self.assertRaisesRegex(ValueError,"does not prove"): adapter.inspect_page(self.source(),self.page("Attribution required"))
  with self.assertRaisesRegex(ValueError,"does not prove"): adapter.inspect_page(self.source(),self.page(origin="External contributor"))
 def test_ambiguous_download_links_are_rejected(self):
  page=self.page().replace(b"</a>",b"</a><a href='/api/library/other/download'>other</a>")
  with self.assertRaisesRegex(ValueError,"exactly one"): adapter.inspect_page(self.source(),page)
 def test_city_theme_mismatch_is_rejected(self):
  wrong=dict(self.source(),city="AuroraHeights")
  with self.assertRaisesRegex(ValueError,"theme anchor"): adapter.inspect_page(wrong,self.page())
if __name__=="__main__": unittest.main()
