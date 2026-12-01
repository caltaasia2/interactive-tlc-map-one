import { regionGeometry } from "./region-geometry";

export interface RegionWarehouse {
  name: string;
  warehouseShare: number;
}

export const regionsWarehouse: RegionWarehouse[] = [
  { name: "Акмолинская область", warehouseShare: 18 },
  { name: "Актюбинская область", warehouseShare: 7 },
  { name: "Алматинская область", warehouseShare: 63 },
  { name: "Атырауская область", warehouseShare: 2.5 },
  { name: "Западно-Казахстанская область", warehouseShare: 1.5 },
  { name: "Жамбылская область", warehouseShare: 1.5 },
  { name: "Карагандинская область", warehouseShare: 1.5 },
  { name: "Костанайская область", warehouseShare: 1 },
  { name: "Кызылординская область", warehouseShare: 0.5 },
  { name: "Мангистауская область", warehouseShare: 0.8 },
  { name: "Павлодарская область", warehouseShare: 1 },
  { name: "Северо-Казахстанская область", warehouseShare: 0.5 },
  { name: "Туркестанская область", warehouseShare: 0.7 },
  { name: "Восточно-Казахстанская область", warehouseShare: 0.5 },
  { name: "Область Жетісу", warehouseShare: 2 },
  { name: "область Абай", warehouseShare: 0.5 },
  { name: "область Ұлытау", warehouseShare: 0.3 },
]

export const WAREHOUSE_BREAKS = [
  { min: 0, max: 0.5, color: "#fef0d9", label: "< 0.5%" },
  { min: 0.5, max: 1.5, color: "#fdd49e", label: "0.5–1.5%" },
  { min: 1.5, max: 3, color: "#fdbb84", label: "1.5–3%" },
  { min: 3, max: 10, color: "#fc8d59", label: "3–10%" },
  { min: 10, max: 25, color: "#e34a33", label: "10–25%" },
  { min: 25, max: Infinity, color: "#b30000", label: "> 25%" },
];

export function getWarehouseColor(share: number): string {
  for (const b of WAREHOUSE_BREAKS) {
    if (share >= b.min && share < b.max) return b.color;
  }
  return "#fef0d9";
}

export function buildWarehouseGeoJsonFeatureCollection(
  regions: RegionWarehouse[]
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: regions.map((r) => ({
      type: "Feature",
      properties: { name: r.name, warehouseShare: r.warehouseShare },
      geometry: regionGeometry(r.name),
    })),
  };
}
