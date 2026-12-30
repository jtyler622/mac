/** The strain in a product name: "Blue Dream | 3.5g Flower (Sativa)" -> "Blue Dream". At most 60 characters, like any strain name. */
export function cleanStrainName(product: string): string {
  const name = product
    .replace(/\b(\d+(\.\d+)?\s*(g|mg|oz)|flower|pre-?rolls?|vape|cart(ridge)?|whole|ground|smalls|eighth|half|ounce|indica|sativa|hybrid)\b/gi, " ")
    .replace(/[|()[\]-]+/g, " ").replace(/\s+/g, " ").trim();
  return name.length > 60 ? name.slice(0, 61).replace(/\s\S*$/, "").slice(0, 60).trim() : name;
}

/** "2026-11-03" -> " Lab tested 11/03/26."; nothing without a date. */
export const testedText = (day: string | null) => (day ? ` Lab tested ${day.slice(5, 7)}/${day.slice(8, 10)}/${day.slice(2, 4)}.` : "");
