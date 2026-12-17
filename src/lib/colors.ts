// Hex values for the terpene color names in the spec. Milestone 7 tunes these for the sunset look.
const COLORS: Record<string, string> = {
  "brown": "#8b5e3c",
  "white and gold": "#e9c46a",
  "violet": "#8e6bbf",
  "dark green": "#3f6b3a",
  "light blue": "#8ec3e0",
  "light brown": "#b88b5e",
  "light green": "#9cc58a",
  "teal": "#3e9e94",
  "light red": "#e58a7f",
  "grey": "#9a9a92",
  "green": "#5e9a4f",
  "white and grey": "#c9c6bd",
  "light grey": "#c4c2ba",
  "rose": "#d9798b",
  "yellow": "#f0cf4f",
  "red and white": "#d9534f",
  "mint green": "#8fd3b4",
  "rust red": "#b5583a",
  "lilac purple": "#b79bd6",
  "black and white": "#3b3b3b",
  "ocean green": "#48a389",
  "nut brown": "#8b5a2b",
  "purple": "#7b4fa0",
};

export const terpeneColor = (name: string | null) => (name && COLORS[name]) || "#c8b99a";
