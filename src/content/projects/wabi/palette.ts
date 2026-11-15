/**
 * Wabi palette, copied from palette/palette.json in paugarcia32/wabi (v0.1.0).
 * Grouped for the ColorPalette component.
 */

const dark = {
  bg_dim: "#141413",
  bg0: "#1b1a18",
  bg1: "#23221f",
  bg2: "#2e2c28",
  bg3: "#3b3934",
  bg4: "#4d4a44",
  fg0: "#faf9f5",
  fg: "#e8e6dc",
  fg1: "#c8c5b9",
  fg2: "#a19e94",
  comment: "#8a877d",
  orange: "#d97757",
  red: "#d16a6f",
  yellow: "#d5a65e",
  green: "#99a874",
  aqua: "#82aa9c",
  blue: "#7fa3cc",
  purple: "#ae92b8",
  bright_orange: "#e58d6f",
  bright_red: "#e0858a",
  bright_yellow: "#e3ba79",
  bright_green: "#adbb8a",
  bright_aqua: "#9abfb1",
  bright_blue: "#98b7d9",
  bright_purple: "#c2a8cb",
};

const light: typeof dark = {
  bg_dim: "#efede4",
  bg0: "#faf9f5",
  bg1: "#f2f0e8",
  bg2: "#e8e6dc",
  bg3: "#dcd9cd",
  bg4: "#c9c5b8",
  fg0: "#141413",
  fg: "#2b2a27",
  fg1: "#45433e",
  fg2: "#5f5c55",
  comment: "#6d6a63",
  orange: "#ab5134",
  red: "#b0464f",
  yellow: "#8f661c",
  green: "#5c703e",
  aqua: "#3d7566",
  blue: "#3e6b99",
  purple: "#7c5c8c",
  bright_orange: "#9a4529",
  bright_red: "#963740",
  bright_yellow: "#785412",
  bright_green: "#4b5d30",
  bright_aqua: "#2f6155",
  bright_blue: "#305982",
  bright_purple: "#684b77",
};

type Key = keyof typeof dark;

const groups: { label: string; keys: Key[] }[] = [
  { label: "Backgrounds", keys: ["bg_dim", "bg0", "bg1", "bg2", "bg3", "bg4"] },
  { label: "Text", keys: ["fg0", "fg", "fg1", "fg2", "comment"] },
  {
    label: "Accents",
    keys: ["orange", "red", "yellow", "green", "aqua", "blue", "purple"],
  },
  {
    label: "Bright accents",
    keys: [
      "bright_orange",
      "bright_red",
      "bright_yellow",
      "bright_green",
      "bright_aqua",
      "bright_blue",
      "bright_purple",
    ],
  },
];

function toVariant(id: string, label: string, colors: typeof dark) {
  return {
    id,
    label,
    background: colors.bg0,
    foreground: colors.fg,
    muted: colors.comment,
    border: id === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
    groups: groups.map((group) => ({
      label: group.label,
      colors: group.keys.map((key) => ({
        name: key.replace("bright_", "bright "),
        hex: colors[key],
      })),
    })),
  };
}

export const wabiPalette = [
  toVariant("dark", "Wabi Dark", dark),
  toVariant("light", "Wabi Light", light),
];
