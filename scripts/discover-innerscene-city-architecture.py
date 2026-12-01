#!/usr/bin/env python3
"""Acquire curated, individually verified Innerscene CC0 GLB city buildings."""
import hashlib, html, importlib.util, json, pathlib, re, urllib.request
from html.parser import HTMLParser
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("uceno_acquisition",ROOT/"scripts"/"acquire-city-architecture.py")
acquisition=importlib.util.module_from_spec(spec); spec.loader.exec_module(acquisition)
OUT=pathlib.Path("artifacts/innerscene-city-architecture"); MAX_BYTES=25*1024*1024
UA="UCENO-Innerscene-CC0-Acquisition/1.0"
SOURCES=(
 {"slug":"seoul-style-mixed-use-shop-street-block-8fab92ea","city":"SolsticeBay","title":"Seoul-style mixed-use shop street block","dimensions":(60.0,28.0,17.95),"description":"Seven Korean-style mixed-use buildings with retail frontages, balconies, sidewalks and road.","page":"https://www.innerscene.com/tools/library/3d-parts/seoul-style-mixed-use-shop-street-block-8fab92ea"},
 {"slug":"detailed-facade-building-modern-glass-office-14-storeys-fe7ed50e","city":"NexusDelta","title":"Modern glass office building, 14 storeys","dimensions":(26.0,30.0,57.7),"description":"Modern glass office tower with glazed lobby and roof plant.","page":"https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-modern-glass-office-14-storeys-fe7ed50e"},
 {"slug":"detailed-facade-building-classic-brick-6-storeys-83165656","city":"NexusDelta","title":"Classic brick mixed-use building, six storeys","dimensions":(22.8,21.0,29.2),"description":"Six-storey complete brick mixed-use urban building.","page":"https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-classic-brick-6-storeys-83165656"},
)
class Links(HTMLParser):
 def __init__(self): super().__init__(); self.items=[]
 def handle_starttag(self,tag,attrs):
  href=dict(attrs).get("href","")
  if tag=="a" and "/api/library/" in href and href.rstrip("/").endswith("/download"): self.items.append(href)
def get(url,limit=None):
 req=urllib.request.Request(url,headers={"User-Agent":UA})
 with urllib.request.urlopen(req,timeout=60) as r:
  data=r.read(limit+1 if limit else -1)
  if limit and len(data)>limit: raise ValueError("response exceeds acquisition size limit")
  return data,r.geturl()
def inspect_page(src,data):
 page=html.unescape(data.decode("utf-8","replace"))
 if "Public domain (CC0)" not in page or "Original Innerscene model" not in page:
  raise ValueError("individual page does not prove original Innerscene CC0")
 m=re.search(r"File:\\s*([^<\\n]+?\\.glb)",page,re.I)
 if not m: raise ValueError("individual page does not declare a GLB filename")
 links=Links(); links.feed(page)
 if len(links.items)!=1: raise ValueError("expected exactly one model-specific GLB download endpoint")
 detail={"title":src["title"],"category":"buildings","description":src["description"],"style":"realistic","tags":[{"slug":"realistic"},{"slug":"exterior"}],"stats":{"sizeMeters":list(src["dimensions"])}}
 acquisition.validate_complete_building(detail,src["city"])
 return links.items[0],m.group(1).strip()
def main():
 OUT.mkdir(parents=True,exist_ok=True); records=[]; failures=[]
 for src in SOURCES:
  try:
   page,_=get(src["page"],3*1024*1024); endpoint,name=inspect_page(src,page)
   url=("https://www.innerscene.com"+endpoint) if endpoint.startswith("/") else endpoint
   binary,final_url=get(url,MAX_BYTES)
   digest=acquisition.verify_glb(binary); embedded=acquisition.verify_embedded_texture_evidence(binary)
   target=OUT/src["city"]/re.sub(r"[^a-zA-Z0-9._-]+","-",name); target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(binary)
   records.append({"provider":"Innerscene","source_page":src["page"],"download_url":final_url,"license":"CC0","license_evidence":"Individual page states Public domain (CC0) and Original Innerscene model","city":src["city"],"title":src["title"],"dimensions_m":list(src["dimensions"]),"filename":target.name,"bytes":len(binary),"sha256":digest,"embedded_image_count":embedded,"unity_imported":False,"visual_review":"pending"})
  except Exception as e: failures.append({"source_page":src["page"],"city":src["city"],"error":str(e)})
 manifest={"schema_version":1,"provider":"Innerscene","records":records,"failures":failures}
 (OUT/"source-manifest.json").write_text(json.dumps(manifest,indent=2)+"\\n",encoding="utf-8")
 print(json.dumps({"downloaded":len(records),"rejected_or_failed":len(failures),"manifest":str(OUT/"source-manifest.json")},indent=2))
 if failures or not records: raise SystemExit(1)
if __name__=="__main__": main()
