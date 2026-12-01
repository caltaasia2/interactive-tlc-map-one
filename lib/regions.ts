import { regionGeometry } from "./region-geometry";

export interface RegionDensity {
  name: string;
  density: number;
}

export const regionsDensity: RegionDensity[] = [
  { name: "Акмолинская область", density: 4.5 },
  { name: "Актюбинская область", density: 2.5 },
  { name: "Алматинская область", density: 8 },
  { name: "Атырауская область", density: 4 },
  { name: "Западно-Казахстанская область", density: 3.5 },
  { name: "Жамбылская область", density: 9 },
  { name: "Карагандинская область", density: 2.5 },
  { name: "Костанайская область", density: 4 },
  { name: "Кызылординская область", density: 2.5 },
  { name: "Мангистауская область", density: 3 },
  { name: "Павлодарская область", density: 5.5 },
  { name: "Северо-Казахстанская область", density: 6.5 },
  { name: "Туркестанская область", density: 22 },
  { name: "Восточно-Казахстанская область", density: 3.5 },
  { name: "Область Жетісу", density: 5 },
  { name: "область Абай", density: 2.5 },
  { name: "область Ұлытау", density: 2 },
]

export const DENSITY_BREAKS = [
  { min: 0, max: 2, color: "#ffffcc", label: "< 2 чел/км²" },
  { min: 2, max: 4, color: "#c2e699", label: "2–4 чел/км²" },
  { min: 4, max: 7, color: "#78c679", label: "4–7 чел/км²" },
  { min: 7, max: 15, color: "#238443", label: "7–15 чел/км²" },
  { min: 15, max: Infinity, color: "#005a32", label: "> 15 чел/км²" },
];

export function getDensityColor(density: number): string {
  for (const b of DENSITY_BREAKS) {
    if (density >= b.min && density < b.max) return b.color;
  }
  return "#ffffcc";
}

export function buildGeoJsonFeatureCollection(
  regions: RegionDensity[]
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: regions.map((r) => ({
      type: "Feature",
      properties: { name: r.name, density: r.density },
      geometry: regionGeometry(r.name),
    })),
  };
}
