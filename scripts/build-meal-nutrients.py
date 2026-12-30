"""Build grams of protein, carbohydrate and fat per 100 g/ml. Sources in docs/food-sources.md."""
import csv, io, json, sys, zipfile, re
from pathlib import Path
from urllib.request import urlopen
base=Path("src/services")
z=zipfile.ZipFile(sys.argv[1])
nutrients={}
ids=["1003","1005","1004","1079"]
with z.open(next(n for n in z.namelist() if n.endswith("/food_nutrient.csv"))) as f:
    for row in csv.DictReader(io.TextIOWrapper(f,encoding="utf-8-sig")):
        if row["nutrient_id"] in ids:
            nutrients.setdefault(int(row["fdc_id"]),{})[row["nutrient_id"]]=float(row["amount"])
data={}
for name,_,key,*rest in json.loads((base/"pt-usda.json").read_text(encoding="utf8")):
    if all(i in nutrients.get(key,{}) for i in ids[:3]):
        data[name.lower()]=[nutrients[key][i] for i in ids if i in nutrients[key]]
indian={r["name"].lower():r for r in json.loads((base/"pt-india.json").read_text(encoding="utf8"))}
for row in json.load(urlopen("https://raw.githubusercontent.com/prabhubng/indian-nutrition-data/main/foods-simple.json")):
    name=re.sub(r"[\s,;+]+"," ",row["name"]).strip().lower()
    for label in [name,name+" (dry)"]:
        if label in indian and indian[label]["kcal"]==row["cal"]:
            data[label]=[row[x] for x in ("pro","carb","fat")]
for row in csv.DictReader(io.TextIOWrapper(urlopen("https://getkatori.com/katori-indian-food-dataset.csv"),encoding="utf-8-sig")):
    style=row["preparation"]
    name=(row["dish"]+("" if style=="home" else " ("+style+")")).lower()
    if name in indian and abs(indian[name]["kcal"]-float(row["kcal_per_100g"]))<1:
        data[name]=[float(row[x+"_g_per_100g"]) for x in ("protein","carbs","fat")]
assert all(all(isinstance(x,(float,int)) and 0<=x<=101 for x in a) for a in data.values())
print(len(data))
(base/"meal-nutrients.json").write_text(json.dumps(data,sort_keys=True,separators=(",",":")),encoding="utf8")
