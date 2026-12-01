import { regionGeometry } from "./region-geometry";

export interface RegionGrp {
  name: string;
  grp: number;
}

export const regionsGrp: RegionGrp[] = [
  { name: "Акмолинская область", grp: 2000 },
  { name: "Актюбинская область", grp: 3500 },
  { name: "Алматинская область", grp: 14000 },
  { name: "Атырауская область", grp: 12000 },
  { name: "Западно-Казахстанская область", grp: 3000 },
  { name: "Жамбылская область", grp: 1500 },
  { name: "Карагандинская область", grp: 4500 },
  { name: "Костанайская область", grp: 2200 },
  { name: "Кызылординская область", grp: 1800 },
  { name: "Мангистауская область", grp: 4000 },
  { name: "Павлодарская область", grp: 3200 },
  { name: "Северо-Казахстанская область", grp: 1200 },
  { name: "Туркестанская область", grp: 1800 },
  { name: "Восточно-Казахстанская область", grp: 2000 },
  { name: "Область Жетісу", grp: 1200 },
  { name: "область Абай", grp: 1000 },
  { name: "область Ұлытау", grp: 700 },
]

export const GRP_BREAKS = [
  { min: 0, max: 1500, color: "#deebf7", label: "< 1 500 млрд тг" },
  { min: 1500, max: 2500, color: "#9ecae1", label: "1 500–2 500 млрд тг" },
  { min: 2500, max: 4000, color: "#6baed6", label: "2 500–4 000 млрд тг" },
  { min: 4000, max: 6000, color: "#3182bd", label: "4 000–6 000 млрд тг" },
  { min: 6000, max: Infinity, color: "#08519c", label: "> 6 000 млрд тг" },
];

export function getGrpColor(grp: number): string {
  for (const b of GRP_BREAKS) {
    if (grp >= b.min && grp < b.max) return b.color;
  }
  return "#deebf7";
}

export function buildGrpGeoJsonFeatureCollection(
  regions: RegionGrp[]
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: regions.map((r) => ({
      type: "Feature",
      properties: { name: r.name, grp: r.grp },
      geometry: regionGeometry(r.name),
    })),
  };
}
