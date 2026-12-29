export type Item = { quantity: string; food: string };
const counts: Record<string, string> = {
  एक: "1",
  दोन: "2",
  तीन: "3",
  चार: "4",
  पाच: "5",
  सहा: "6",
  सात: "7",
  आठ: "8",
  नऊ: "9",
  दहा: "10",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
};
const foods: Record<string, string> = {
  चपाती: "chapati",
  चपात्या: "chapati",
  पोळी: "chapati",
  आमटी: "amti",
  भात: "rice",
  केळी: "banana",
  केळे: "banana",
  अंडी: "egg",
  अंडे: "egg",
  chapati: "chapati",
  rice: "rice",
  eggs: "egg",
  banana: "banana",
  bananas: "banana",
  amti: "amti",
};
const units: Record<string, string> = {
  वाटी: "vati",
  वाट्या: "vati",
  बाउल: "bowl",
  बाऊल: "bowl",
  बोल: "bowl",
  bowl: "bowl",
  vati: "vati",
};
export function spokenItems(text: string): Item[] | null {
  const words = text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
    .replace(/[।,!?]/g, " ")
    .replace(/\.$/, "")
    .trim()
    .split(/\s+/)
    .filter(
      (x) =>
        ![
          "आज",
          "दुपारच्या",
          "जेवणात",
          "मी",
          "आणि",
          "खाल्ली",
          "खाल्ले",
          "खाल्ल्या",
          "and",
          "i",
          "ate",
        ].includes(x),
    );
  const result: Item[] = [];
  while (words.length) {
    const word = words.shift()!;
    const count = Object.hasOwn(counts, word) ? counts[word] : word;
    if (!/^[1-9]\d?$/.test(count)) return null;
    const unit = Object.hasOwn(units, words[0])
      ? " " + units[words.shift()!]
      : "";
    const food = words.shift();
    if (!food || !Object.hasOwn(foods, food)) return null;
    result.push({ quantity: count + unit, food: foods[food] });
  }
  return result.length && result.length <= 20 ? result : null;
}
