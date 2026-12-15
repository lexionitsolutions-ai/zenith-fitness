"""Rebuild with python scripts/build-pt-foods.py path/to/FoodData_Central_sr_legacy_food_csv_2018-04.zip
USDA FoodData Central SR Legacy CC0 https://fdc.nal.usda.gov/download-datasets/
"""
import csv, io, json, re, sys, zipfile
from pathlib import Path

archive = zipfile.ZipFile(sys.argv[1])
def rows(table):
    name = next(n for n in archive.namelist() if n.endswith('/'+table+'.csv'))
    return csv.DictReader(io.TextIOWrapper(archive.open(name), encoding="utf-8-sig"))

energy = {r['fdc_id']:float(r['amount']) for r in rows('food_nutrient') if r['nutrient_id']=='1008'}
cups = {}
for r in rows('food_portion'):
    if r['modifier'].strip()=='cup' and float(r['amount'])==1:
        cups[r['fdc_id']] = float(r['gram_weight'])

foods = {}
for r in rows('food'):
    key = r['fdc_id']
    if not 0 < energy.get(key,0) <= 1000 or r['food_category_id']=='3':
        continue
    name = re.sub(r'[\s,;+]+',' ',r['description']).strip()
    if len(name)>95 or not re.match(r'^[a-zA-Z]',name) or re.search(r'\s\d',name):
        continue
    foods.setdefault(name.lower(),[name,energy[key],int(key),cups.get(key,0)])
out = Path(__file__).resolve().parents[1]/'src/services/pt-usda.json'
out.write_text('[\n'+',\n'.join(json.dumps(foods[k],ensure_ascii=False) for k in sorted(foods))+'\n]\n',encoding='utf-8')
print(len(foods),out.stat().st_size)
