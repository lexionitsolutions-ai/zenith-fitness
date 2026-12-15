"""Generate input rows for the unified PT catalog. See docs/food-sources.md."""
import csv
import hashlib
import io
import json
import re
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

def source(url, checksum):
    with urlopen(url, timeout=30) as resp:
        data = resp.read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError("Review upstream changes before importing " + url)
    return data.decode("utf-8-sig")

ingredients = json.loads(source(
    "https://raw.githubusercontent.com/prabhubng/indian-nutrition-data/main/foods-simple.json",
    "21b6dfb3adecef0022fbef715a33dc0d0bdb995b0394ca05bebefa466599c26c"))
dishes = csv.DictReader(io.StringIO(source(
    "https://getkatori.com/katori-indian-food-dataset.csv",
    "b5644e658d8c48ea8ccc5e20de5083218dfb65568081f91e62a8c1295c658d78")))
dal = json.loads(source(
    "https://raw.githubusercontent.com/akashthawaitcc/sangat-food-db/main/data/north/dal-tadka.json",
    "9eefe08c7f5e05896e3caa97c915c9e72b0c93cb83048a200323272ddff35e7a"))
rows = []
for r in dishes:
    liquid = bool(r["serving_ml"])
    qty = float(r["serving_ml"] or r["serving_g"])
    dish = r["dish"].title()
    style = r["preparation"]
    title = dish if style == "home" else dish + " (" + style + ")"
    aliases = [style+" "+dish, dish+" "+style]
    if style == "home":
        aliases += {"Pani Puri":["golgappa","puchka"],"Ladoo":["laddu"],
                    "Poppadom":["papad"],"Sambar":["sambhar"],"Pakora":["pakoda"],
                    "Dal Makhani":["daal makhani"],"Chole Bhature":["chhole bhature"],
                    "Chana Masala":["chana masala curry"]}.get(dish,[])
    count = 2 if dish == "Idli" else 6 if dish=="Pani Puri" else 1
    measures = {}
    for unit in ["plate","glass","cup","katori","bowl"]:
        if r["serving"].startswith("1 "+unit):
            measures[unit]=qty
    if "6 pieces" in r["serving"]:
        measures["piece"]=qty/6
    rows.append(dict(name=title, aliases=aliases, serving=qty/count,
                     source="Katori · "+style, liquid=liquid, measures=measures,
                     kcal=round(float(r["kcal"])*100/qty,5)))
# Keep the share-alike recipe separately identified from the other sources.
rows.append(dict(name=dal["name_en"]+" (light tempering)",aliases=[dal["name_hi"]+" हल्का"],
                 kcal=dal["macros_per_100g"]["kcal"],serving=dal["serving_grams_default"],
                 liquid=False,source="Sangat · CC BY-SA 4.0"))
def clean(name):
    return re.sub(r"[\s,;+]+"," ",name).strip()
def labels(row):
    return [clean(x) for x in row["hindi"].split(",") if len(clean(x))>=2 and "." not in x]
freq = Counter(clean(r["name"]).casefold() for r in ingredients)
aliases = Counter(a.casefold() for r in ingredients for a in labels(r))
for pos,r in enumerate(ingredients):
    name=clean(r["name"])
    # Ambiguous duplicates, anonymous cultivar codes and non-specific meals.
    if freq[name.casefold()]!=1 or re.search(r"-\d+$",name) or name in ("BEEF meal","COCONUT meal"):
        continue
    synonyms=[a for a in labels(r) if aliases[a.casefold()]==1 and a.casefold()!=name.casefold()]
    if pos < 46 and name not in ("Maize tender local","Maize tender sweet") and "raw" not in name:
        synonyms += [name]
        name += " (dry)"
    if name=="Rice flakes (dry)":
        synonyms+=["dry poha","uncooked poha"]
    rows.append(dict(name=name, aliases=synonyms,kcal=r["cal"],serving=100,
                     liquid=False, source="Indian Nutrition Data"))
out = Path(__file__).resolve().parents[1]/"src/services/pt-india.json"
out.write_text("[\n"+",\n".join(json.dumps(r,ensure_ascii=False) for r in rows)+"\n]\n",encoding="utf-8")
print(len(rows))
