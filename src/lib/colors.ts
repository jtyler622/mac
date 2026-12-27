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
  "lavender": "#b4a7e0",
  "pink": "#f2a7c3",
  "orange": "#f08a3c",
  "blue": "#4f7fd1",
  "olive green": "#8c9440",
  "dark blue": "#1f3a8a",
  "fuchsia": "#d6249f",
  "bright red": "#f2635c", // softened (JT, 2026-12-27): black text reads at 6.7:1
};

// Beta-Pinene is the only terpene JT's color list leaves out; olive green is a stand-in
// (the herbal twin of Alpha-Pinene's dark green) that also covers rows saved without a color.
const NO_COLOR = COLORS["olive green"];

export const terpeneColor = (name: string | null) => (name && COLORS[name]) || NO_COLOR;

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * A terpene's color as CSS variables: the color, text that reads on it (WCAG AA) and
 * a pale fill, which is plain white for pairs like "black and white" and "white and gold".
 */
export function terpeneTheme(name: string | null): Record<"--terp" | "--terp-ink" | "--terp-card", string> {
  const color = terpeneColor(name);
  const withWhite = name?.split(" and ").includes("white") ?? false;
  return {
    "--terp": color,
    "--terp-ink": 1.05 / (luminance(color) + 0.05) >= 4.5 ? "#ffffff" : "#000000",
    "--terp-card": withWhite ? "#ffffff" : `color-mix(in srgb, ${color} 20%, white)`,
  };
}
