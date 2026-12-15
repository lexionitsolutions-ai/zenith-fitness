# Zenith PT food catalog

The PostgreSQL PtFood table stores one row per canonical food. Search uses the matching bundled snapshot plus admin changes. A null catalog field denotes an admin-managed entry. Restoring a built-in entry restores the original serving sizes and aliases. Historical meal logs store their own breakdown.

## Rebuilding

1. Run python scripts/build-indian-foods.py to regenerate src/services/pt-india.json. SHA-256 checks stop an unreviewed upstream change.
2. Run the PT catalog tests. Check any changed portions and aliases before deploying.
3. Apply the Prisma migrations and run npx tsx scripts/sync-pt-foods.ts against the same database as the app. The import runs in a transaction, preserves admin edits, and stops on conflicting lookup terms or stale records.

## Sources

- [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/), CC0. See scripts/build-pt-foods.py.
- [Indian Nutrition Data](https://github.com/prabhubng/indian-nutrition-data), published under CC0. Values per 100 g. Non-specific cultivar numbers, contradictory duplicate names and ambiguous aliases are omitted.
- Data: Katori Indian food nutrition dataset, [getkatori.com/data](https://getkatori.com/data) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Converted serving values to per 100 g or ml and standardized preparation names. For overlapping dishes the original Zenith default remains active.
- [Sangat Dal Tadka](https://github.com/akashthawaitcc/sangat-food-db/blob/main/data/north/dal-tadka.json), adapted as Dal Tadka (light tempering) with a translated alias. This adapted entry is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Zenith regional recipes are estimates. The Coca-Cola India Original entry uses the Indian label. No INDB or FatSecret data is bundled.
