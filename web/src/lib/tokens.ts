// Colours the 3D map needs as plain hex. Keep in step with src/app/globals.css.
export const mapColors = {
  light: {
    surface: "#ffffff", floor: "#eef1f0", wall: "#d9dfdc", decor: "#dfe5e2", seat: "#aab4b0", label: "#16211f",
    free: "#c5ccc9", reserved: "#1f9d55", pending: "#d98e04", live: "#2f6feb", selected: "#0f5c55",
  },
  dark: {
    surface: "#18201f", floor: "#1a2221", wall: "#2a3533", decor: "#26302e", seat: "#55615e", label: "#e9efed",
    free: "#45514e", reserved: "#3ccb7f", pending: "#f2b33d", live: "#6b9bff", selected: "#5cc4b8",
  },
} as const;
export type MapPalette = { [K in keyof (typeof mapColors)["light"]]: string };
