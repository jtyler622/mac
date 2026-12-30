// Brand names people may type in front of a strain ("Jungle Boys Wedding Cake").
// The strain picker moves them into the Brand box so the strain name stays clean.
export const BRANDS = [
  "Jungle Boys", "Cookies", "Curaleaf", "Cannabist", "Verilife", "Sunnyside", "Fluent",
  "Vireo", "Stiiizy", "Raw Garden", "Connected", "Alien Labs", "Packwoods", "Doja", "Dogwalkers",
  "Florist Farms", "Fernway", "MFNY", "Silly Nice", "Kiva", "Camino", "Wyld", "Jeeter", "Lobo", "Grassroots",
  "Cresco", "Rythm", "Verano", "Ayrloom", "Hudson Cannabis", "Ethos Genetics", "Cross Genetics",
  "Purple City Genetics", "Sea of Seeds", "Female Seeds", "Tyson 2.0", "Good Green", "Old Pal",
  "Backpack Boyz", "Seed Junky", "Lemonnade", "Dinafem", "Dutch Passion", "Barney's Farm", "CBD Crew",
  "Exotic Genetix", "KC Brains", "Spliff Seeds",
];

/** "jungle boys wedding cake" -> { brand: "Jungle Boys", rest: "wedding cake" }; null if no brand in front. */
export function splitBrand(text: string): { brand: string; rest: string } | null {
  const t = text.trim();
  const lower = t.toLowerCase();
  const hit = [...BRANDS]
    .sort((a, b) => b.length - a.length)
    .find((b) => lower.startsWith(b.toLowerCase() + " ") && t.length > b.length + 2);
  // "Cookies and Cream" is a strain, not a brand with a strain after it.
  if (hit && /^(and|n|&|'?n'?)\s/i.test(t.slice(hit.length).trim())) return null;
  return hit ? { brand: hit, rest: t.slice(hit.length).trim() } : null;
}
