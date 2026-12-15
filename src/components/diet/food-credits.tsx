export function FoodCredits() {
  return (
    <details className="text-xs leading-5 text-white/70 [&_a]:underline">
      <summary>Nutrition sources and licences</summary>
      <p>
        Zenith estimates, product labels,{" "}
        <a href="https://fdc.nal.usda.gov/">USDA FoodData Central</a> and{" "}
        <a href="https://github.com/prabhubng/indian-nutrition-data">
          Indian Nutrition Data (CC0)
        </a>
        .
      </p>
      <p>
        Data: Katori Indian food nutrition dataset,{" "}
        <a href="https://getkatori.com/data">getkatori.com/data</a> (
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
        Serving sizes converted and preparation labels standardized.
      </p>
      <p>
        Dal Tadka (light tempering) adapted from{" "}
        <a href="https://github.com/akashthawaitcc/sangat-food-db/blob/main/data/north/dal-tadka.json">
          Sangat
        </a>
        . Renamed and translated, available under{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/">
          CC BY-SA 4.0
        </a>
        .
      </p>
    </details>
  );
}
