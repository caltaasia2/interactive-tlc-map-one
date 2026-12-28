"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Tooltip,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { createPortal } from "react-dom";
import { TlcCenter } from "@/lib/mock-data";
import {
  transportCorridors,
  borderCrossings,
  highways,
  type TransportCorridor,
} from "@/lib/corridors";

// Международные маршруты (Евразия) — отдельная группа со своими переключателями
const isEurasia = (id: string) => id.startsWith("eur-");
const kzCorridorList = transportCorridors.filter((c) => !isEurasia(c.id));
const eurCorridorList = transportCorridors.filter((c) => isEurasia(c.id));
import {
  industrialZones,
  majorCities,
  voidZones,
  duplicationZones,
} from "@/lib/demand-zones";
import StatsPanel from "@/components/stats-panel";
import { Badge } from "@/components/ui/badge";
import {
  regionsDensity,
  getDensityColor,
  DENSITY_BREAKS,
  buildGeoJsonFeatureCollection,
} from "@/lib/regions";
import {
  regionsGrp,
  getGrpColor,
  GRP_BREAKS,
  buildGrpGeoJsonFeatureCollection,
} from "@/lib/regions-grp";
import {
  regionsWarehouse,
  getWarehouseColor,
  WAREHOUSE_BREAKS,
  buildWarehouseGeoJsonFeatureCollection,
} from "@/lib/regions-warehouse";
import {
  Layers,
  Globe,
  Filter,
  Route,
  Activity,
  BarChart3,
  ChevronUp,
  ChevronDown,
  GripHorizontal,
  Warehouse,
  MapIcon,
  GitBranch,
  PieChart,
  Tag,
} from "lucide-react";

type MapMode = "overview" | "corridor" | "cartogram";

const MAP_MODES: { id: MapMode; label: string; icon: typeof MapIcon }[] = [
  { id: "overview", label: "Обзорная", icon: MapIcon },
  { id: "corridor", label: "Коридоры", icon: GitBranch },
  { id: "cartogram", label: "Картограмма", icon: PieChart },
];

const TYPE_INFO = [
  { code: "П1", label: "Пограничные хабы", color: "#ef4444" },
  { code: "П2", label: "Крупные внутренние хабы", color: "#3b82f6" },
  { code: "П3", label: "Морские порты (Каспий)", color: "#22c55e" },
  { code: "П4", label: "КДС городские терминалы", color: "#f59e0b" },
  { code: "П5", label: "Сеть КДС региональная", color: "#a855f7" },
  { code: "П6", label: "Новые объекты 2025-2026", color: "#ec4899" },
] as const;

const BASE_MAPS = [
  {
    id: "light",
    label: "Светлая CARTO",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_2s9r_1_17acf226e5947df70bbb7b72",
    attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
  },
  {
    id: "dark",
    label: "Тёмная CARTO",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_2s9r_1_17acf226e5947df70bbb7b72",
    attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
  },
  {
    id: "osm",
    label: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
] as const;

// Координаты — центры самих городов, чтобы плашка стояла ровно над городом
const AGGLOMERATIONS = [
  { name: "Астана", lat: 51.169, lng: 71.449 },
  { name: "Алматы", lat: 43.238, lng: 76.945 },
  { name: "Шымкент", lat: 42.315, lng: 69.587 },
  { name: "Актобе", lat: 50.283, lng: 57.167 },
  { name: "Караганда", lat: 49.806, lng: 73.086 },
  { name: "Павлодар", lat: 52.287, lng: 76.967 },
  { name: "Атырау", lat: 47.107, lng: 51.917 },
  { name: "Уральск", lat: 51.233, lng: 51.367 },
  { name: "Тараз", lat: 42.9, lng: 71.378 },
  { name: "Усть-Каменогорск", lat: 49.948, lng: 82.628 },
  { name: "Костанай", lat: 53.214, lng: 63.632 },
  { name: "Кызылорда", lat: 44.853, lng: 65.509 },
  { name: "Актау", lat: 43.65, lng: 51.16 },
  { name: "Семей", lat: 50.411, lng: 80.228 },
  { name: "Петропавловск", lat: 54.865, lng: 69.151 },
  { name: "Кокшетау", lat: 53.285, lng: 69.378 },
];

function createIcon(
  color: string,
  status: string,
  capacity?: number,
  small = false
) {
  const baseSize = small
    ? 10
    : capacity != null
      ? capacity >= 200000
        ? 28
        : capacity >= 100000
          ? 24
          : capacity >= 60000
            ? 20
            : capacity >= 30000
              ? 17
              : 14
      : 16;

  let borderRadius = "50%";
  let borderStyle = "solid";
  let opacity = 1;

  if (status === "Строится") {
    borderStyle = "dashed";
  } else if (status === "Проект") {
    borderRadius = "3px";
    opacity = 0.7;
  }

  return new L.DivIcon({
    className: "tlc-marker",
    html: `<div style="
      width: ${baseSize}px;
      height: ${baseSize}px;
      border-radius: ${borderRadius};
      background: ${color};
      border: 3px ${borderStyle} white;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
      opacity: ${opacity};
      transition: transform 0.2s;
    "></div>`,
    iconSize: [baseSize, baseSize],
    iconAnchor: [baseSize / 2, baseSize / 2],
    tooltipAnchor: [0, -(baseSize / 2 + 4)],
  });
}

function createCorridorNodeIcon(color: string) {
  return new L.DivIcon({
    className: "corridor-node-marker",
    html: `<div style="
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: white;
      border: 3px solid ${color};
      box-shadow: 0 0 0 2px rgba(0,0,0,0.15), 0 2px 8px rgba(0,0,0,0.25);
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    tooltipAnchor: [0, -10],
  });
}

function createBorderIcon() {
  return new L.DivIcon({
    className: "border-crossing-marker",
    html: `<div style="
      width: 22px;
      height: 22px;
      background: #fbbf24;
      border: 2.5px solid #d97706;
      box-shadow: 0 2px 8px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      font-weight: bold;
      color: #78350f;
      line-height: 1;
      transform: rotate(45deg);
    ">✦</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    tooltipAnchor: [0, -16],
  });
}

function plateIcon(
  className: string,
  name: string,
  accent: string,
  opts: {
    fontSize?: number;
    weight?: number;
    bg?: string;
    pad?: string;
    /** "above" — подпись над точкой, чтобы не закрывать маркер */
    anchor?: "center" | "above";
  } = {}
) {
  const {
    fontSize = 12,
    weight = 600,
    bg = "rgba(255,255,255,0.95)",
    pad = "4px 11px 4px 9px",
    anchor = "center",
  } = opts;
  const translate =
    anchor === "above" ? "translate(-50%, calc(-100% - 7px))" : "translate(-50%, -50%)";
  return new L.DivIcon({
    className,
    html: `<div style="
      display: inline-flex;
      align-items: center;
      gap: 6px;
      width: max-content;
      max-width: 260px;
      transform: ${translate};
      padding: ${pad};
      background: ${bg};
      color: #1e293b;
      font-size: ${fontSize}px;
      font-weight: ${weight};
      line-height: 1.2;
      border-radius: 999px;
      white-space: nowrap;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(15,23,42,0.2), 0 0 0 1.5px ${accent};
      letter-spacing: 0.01em;
    "><span style="
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: ${accent};
      flex-shrink: 0;
    "></span>${name}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createLabelIcon(name: string, color: string) {
  return plateIcon("corridor-label", name, color, { fontSize: 11, weight: 700 });
}

function createHighwayLabelIcon(name: string) {
  return plateIcon("highway-label", name, "#64748b", {
    fontSize: 10,
    weight: 600,
    pad: "2px 9px 2px 7px",
  });
}

function createAgglomerationIcon(name: string) {
  return plateIcon("agglomeration-label", name, "#6366f1", {
    fontSize: 12,
    anchor: "above",
  });
}

function getMidpoint(points: { lat: number; lng: number }[]): [number, number] {
  const mid = Math.floor(points.length / 2);
  return [points[mid].lat, points[mid].lng];
}

// ---------- Параллельные линии коридоров ----------
interface LaneLine {
  key: string;
  corridorId: string;
  points: { lat: number; lng: number }[];
}

interface BundledPath {
  /** сглаженный путь линии (с промежуточными точками) */
  path: [number, number][];
  /** индексы исходных вершин внутри path */
  vertexIdx: number[];
}

type Px = { x: number; y: number };

/** Ближайшая к точке p точка ломаной (в пикселях) и расстояние до неё */
function nearestOnPolyline(p: Px, poly: Px[]): { d: number; q: Px } {
  let best = Infinity;
  let bq: Px = poly[0];
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = a.x + t * dx;
    const qy = a.y + t * dy;
    const d = Math.hypot(p.x - qx, p.y - qy);
    if (d < best) {
      best = d;
      bq = { x: qx, y: qy };
    }
  }
  return { d: best, q: bq };
}

/**
 * Раскладывает коридоры, идущие по одному пути, «в притык» друг к другу.
 * Все расчёты — в пикселях текущего масштаба: линии ближе порога собираются
 * в пучок, ставятся на общую осевую и сдвигаются ровно на толщину линии,
 * поэтому они не перекрывают друг друга и между ними нет зазоров.
 */
function bundleLines(
  lines: LaneLine[],
  zoom: number,
  weight: number
): Map<string, BundledPath> {
  const crs = L.CRS.EPSG3857;
  const step = weight - 0.25; // небольшой нахлёст, чтобы не было просвета
  const threshold = weight * 2;
  const SPACING = 8;

  const orig = lines.map((l) =>
    l.points.map((p) => crs.latLngToPoint(L.latLng(p.lat, p.lng), zoom))
  );
  const boxes = orig.map((pts) => ({
    minX: Math.min(...pts.map((p) => p.x)) - threshold,
    maxX: Math.max(...pts.map((p) => p.x)) + threshold,
    minY: Math.min(...pts.map((p) => p.y)) - threshold,
    maxY: Math.max(...pts.map((p) => p.y)) + threshold,
  }));

  const result = new Map<string, BundledPath>();

  lines.forEach((line, li) => {
    const src = orig[li];
    // 1. уплотняем линию промежуточными точками
    const dense: Px[] = [];
    const vertexIdx: number[] = [];
    src.forEach((pt, i) => {
      dense.push({ x: pt.x, y: pt.y });
      vertexIdx.push(dense.length - 1);
      if (i < src.length - 1) {
        const nx = src[i + 1];
        const n = Math.ceil(Math.hypot(nx.x - pt.x, nx.y - pt.y) / SPACING);
        for (let k = 1; k < n; k++) {
          dense.push({
            x: pt.x + ((nx.x - pt.x) * k) / n,
            y: pt.y + ((nx.y - pt.y) * k) / n,
          });
        }
      }
    });

    // 2. для каждой точки: с кем она идёт рядом, общая осевая и номер полосы
    const dx: number[] = new Array(dense.length).fill(0);
    const dy: number[] = new Array(dense.length).fill(0);
    dense.forEach((p, j) => {
      const mates: { idx: number; q: Px }[] = [];
      for (let oi = 0; oi < lines.length; oi++) {
        if (oi === li || lines[oi].corridorId === line.corridorId) continue;
        const bx = boxes[oi];
        if (p.x < bx.minX || p.x > bx.maxX || p.y < bx.minY || p.y > bx.maxY) continue;
        const near = nearestOnPolyline(p, orig[oi]);
        if (near.d < threshold) mates.push({ idx: oi, q: near.q });
      }
      if (mates.length === 0) return;

      const group = [li, ...mates.map((m) => m.idx)].sort((a, b) => a - b);
      const lane = group.indexOf(li) - (group.length - 1) / 2;
      const cx = (p.x + mates.reduce((sum, m) => sum + m.q.x, 0)) / group.length;
      const cy = (p.y + mates.reduce((sum, m) => sum + m.q.y, 0)) / group.length;

      const a = dense[Math.max(0, j - 2)];
      const b = dense[Math.min(dense.length - 1, j + 2)];
      let tx = b.x - a.x;
      let ty = b.y - a.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      // единое направление, чтобы встречные линии не менялись местами
      if (Math.abs(tx) >= Math.abs(ty) * 0.5 ? tx < 0 : ty < 0) {
        tx = -tx;
        ty = -ty;
      }
      dx[j] = cx - p.x - ty * lane * step;
      dy[j] = cy - p.y + tx * lane * step;
    });

    // 3. сглаживаем смещения, чтобы на стыках пучков не было изломов
    for (let pass = 0; pass < 2; pass++) {
      const sx = dx.slice();
      const sy = dy.slice();
      for (let j = 0; j < dense.length; j++) {
        let ax = 0;
        let ay = 0;
        let c = 0;
        for (let k = -3; k <= 3; k++) {
          const jj = j + k;
          if (jj < 0 || jj >= dense.length) continue;
          ax += sx[jj];
          ay += sy[jj];
          c++;
        }
        dx[j] = ax / c;
        dy[j] = ay / c;
      }
    }

    const path = dense.map((p, j) => {
      const ll = crs.pointToLatLng(L.point(p.x + dx[j], p.y + dy[j]), zoom);
      return [ll.lat, ll.lng] as [number, number];
    });
    result.set(line.key, { path, vertexIdx });
  });

  return result;
}

function InfoTip({ text }: { text: string }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  const show = () => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = 240;
    const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
    setPos({ top: r.bottom + 8, left });
  };
  const hide = () => setPos(null);

  return (
    <>
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label="Описание"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          // не переключать чекбокс, если значок внутри <label>
          e.preventDefault();
          e.stopPropagation();
          if (pos) hide();
          else show();
        }}
        className="inline-flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border border-indigo-300 bg-indigo-50 text-[10px] font-bold leading-none text-indigo-500 normal-case tracking-normal cursor-help transition-colors hover:bg-indigo-500 hover:text-white"
      >
        !
      </span>
      {pos &&
        createPortal(
          <div
            role="tooltip"
            style={{ position: "fixed", top: pos.top, left: pos.left, width: 240, zIndex: 3000 }}
            className="pointer-events-none rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs font-normal normal-case tracking-normal leading-relaxed text-slate-700 shadow-xl"
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
}

function ZoomWatcher({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMap();
  useEffect(() => {
    onZoom(map.getZoom());
    const handler = () => onZoom(map.getZoom());
    map.on("zoomend", handler);
    return () => {
      map.off("zoomend", handler);
    };
  }, [map, onZoom]);
  return null;
}

/**
 * Прячет подписи, которые перекрывают друг друга. Приоритет: города → коридоры → трассы.
 * Пересчитывается при каждом изменении масштаба, сдвиге карты и переключении слоёв.
 */
function LabelDeclutter({ signature }: { signature: string }) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = () => {
      const groups = [
        ".agglomeration-label",
        ".corridor-label",
        ".highway-label",
      ].map((sel) =>
        Array.from(container.querySelectorAll<HTMLElement>(sel))
      );
      groups.flat().forEach((el) => {
        el.style.visibility = "";
      });
      const kept: DOMRect[] = [];
      for (const group of groups) {
        for (const el of group) {
          const box = el.firstElementChild?.getBoundingClientRect();
          if (!box || box.width === 0) continue;
          const clash = kept.some(
            (r) =>
              box.left < r.right + 3 &&
              box.right > r.left - 3 &&
              box.top < r.bottom + 2 &&
              box.bottom > r.top - 2
          );
          if (clash) {
            el.style.visibility = "hidden";
          } else {
            kept.push(box);
          }
        }
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 60);
    };

    schedule();
    map.on("zoomend moveend", schedule);
    return () => {
      if (timer) clearTimeout(timer);
      map.off("zoomend moveend", schedule);
    };
  }, [map, signature]);

  return null;
}

const typeColors: Record<string, string> = {
  П1: "#ef4444",
  П2: "#3b82f6",
  П3: "#22c55e",
  П4: "#f59e0b",
  П5: "#a855f7",
  П6: "#ec4899",
};

interface MapClientProps {
  centers: TlcCenter[];
}

function BaseMapLayer({ baseMap }: { baseMap: string }) {
  const map = BASE_MAPS.find((m) => m.id === baseMap) || BASE_MAPS[0];
  return (
    <TileLayer key={baseMap} url={map.url} attribution={map.attribution} />
  );
}

function DensityLayer({
  visible,
  hidden,
}: {
  visible: boolean;
  hidden: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const hiddenSet = new Set(hidden ? hidden.split("|") : []);
    const full = buildGeoJsonFeatureCollection(regionsDensity);
    const geoJson: GeoJSON.FeatureCollection = {
      ...full,
      features: full.features.filter((f: GeoJSON.Feature) => {
        const v = f.properties?.density ?? 0;
        const b = DENSITY_BREAKS.find((x) => v >= x.min && v < x.max);
        return !(b && hiddenSet.has(b.label));
      }),
    };
    const layer = L.geoJSON(geoJson, {
      style: (feature) => {
        const density = feature?.properties?.density ?? 0;
        return {
          fillColor: getDensityColor(density),
          weight: 1,
          opacity: 0.6,
          color: "#333",
          fillOpacity: 0.55,
        };
      },
      onEachFeature: (feature, layer) => {
        const name = feature.properties?.name ?? "";
        const density = feature.properties?.density ?? 0;
        layer.bindTooltip(`${name}: ${density} чел/км²`, {
          direction: "top",
          className:
            "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
        });
      },
    });

    layer.addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [map, visible, hidden]);

  return null;
}

function GdpLayer({
  visible,
  hidden,
}: {
  visible: boolean;
  hidden: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const hiddenSet = new Set(hidden ? hidden.split("|") : []);
    const full = buildGrpGeoJsonFeatureCollection(regionsGrp);
    const geoJson: GeoJSON.FeatureCollection = {
      ...full,
      features: full.features.filter((f: GeoJSON.Feature) => {
        const v = f.properties?.grp ?? 0;
        const b = GRP_BREAKS.find((x) => v >= x.min && v < x.max);
        return !(b && hiddenSet.has(b.label));
      }),
    };
    const layer = L.geoJSON(geoJson, {
      style: (feature) => {
        const grp = feature?.properties?.grp ?? 0;
        return {
          fillColor: getGrpColor(grp),
          weight: 1,
          opacity: 0.6,
          color: "#333",
          fillOpacity: 0.55,
        };
      },
      onEachFeature: (feature, layer) => {
        const name = feature.properties?.name ?? "";
        const grp = feature.properties?.grp ?? 0;
        layer.bindTooltip(`${name}: ${grp.toLocaleString("ru-RU")} млрд тг`, {
          direction: "top",
          className:
            "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
        });
      },
    });

    layer.addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [map, visible, hidden]);

  return null;
}

function WarehouseLayer({ visible }: { visible: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const geoJson = buildWarehouseGeoJsonFeatureCollection(regionsWarehouse);
    const layer = L.geoJSON(geoJson, {
      style: (feature) => {
        const share = feature?.properties?.warehouseShare ?? 0;
        return {
          fillColor: getWarehouseColor(share),
          weight: 1.5,
          opacity: 0.7,
          color: "#555",
          fillOpacity: 0.7,
        };
      },
      onEachFeature: (feature, layer) => {
        const name = feature.properties?.name ?? "";
        const share = feature.properties?.warehouseShare ?? 0;
        layer.bindTooltip(`${name}: ${share}%`, {
          direction: "top",
          className:
            "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
        });
      },
    });

    layer.addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [map, visible]);

  return null;
}

function AgglomerationLabels({ visible }: { visible: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const markers = AGGLOMERATIONS.map((city) => {
      const marker = L.marker([city.lat, city.lng], {
        icon: createAgglomerationIcon(city.name),
        interactive: false,
        // подпись города всегда выше маркеров объектов (их z-index = y-координата в пикселях)
        zIndexOffset: 100000,
      });
      marker.addTo(map);
      return marker;
    });

    return () => {
      markers.forEach((m) => map.removeLayer(m));
    };
  }, [map, visible]);

  return null;
}

function getCorridorNodes(
  centers: TlcCenter[],
  _corridors: {
    id: string;
    points: { lat: number; lng: number }[];
    branches?: { lat: number; lng: number }[][];
  }[]
): Map<string, TlcCenter[]> {
  const result = new Map<string, TlcCenter[]>();
  for (const c of _corridors) {
    result.set(c.id, []);
  }
  for (const center of centers) {
    for (const corridor of _corridors) {
      for (const point of [
        ...corridor.points,
        ...(corridor.branches?.flat() ?? []),
      ]) {
        const dist = Math.sqrt(
          (center.lat - point.lat) ** 2 + (center.lng - point.lng) ** 2
        );
        if (dist < 0.5) {
          result.get(corridor.id)?.push(center);
          break;
        }
      }
    }
  }
  return result;
}

function CorridorNodes({
  corridorNodes,
  corridorColors,
}: {
  corridorNodes: Map<string, TlcCenter[]>;
  corridorColors: Map<string, string>;
}) {
  const map = useMap();

  useEffect(() => {
    const markers: L.Marker[] = [];
    corridorNodes.forEach((centers, corridorId) => {
      const color = corridorColors.get(corridorId) ?? "#6366f1";
      for (const center of centers) {
        const marker = L.marker([center.lat, center.lng], {
          icon: createCorridorNodeIcon(color),
        });
        marker.bindTooltip(
          `<strong>${center.name}</strong><br/>${center.type} · ${center.status}`,
          {
            direction: "top",
            className:
              "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
          }
        );
        marker.addTo(map);
        markers.push(marker);
      }
    });
    return () => {
      markers.forEach((m) => map.removeLayer(m));
    };
  }, [map, corridorNodes, corridorColors]);

  return null;
}

function HighwayLayer({ visible }: { visible: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const polylines: L.Polyline[] = [];
    const labels: L.Marker[] = [];

    for (const highway of highways) {
      const positions = highway.points.map(
        (p) => [p.lat, p.lng] as [number, number]
      );
      const polyline = L.polyline(positions, {
        color: "#888",
        weight: 2.5,
        opacity: 0.7,
        dashArray: "8, 6",
      });
      polyline.addTo(map);
      polylines.push(polyline);

      const mid = Math.floor(highway.points.length / 2);
      const label = L.marker(
        [highway.points[mid].lat, highway.points[mid].lng],
        {
          icon: createHighwayLabelIcon(highway.name),
          interactive: false,
        }
      );
      label.addTo(map);
      labels.push(label);
    }

    return () => {
      polylines.forEach((p) => map.removeLayer(p));
      labels.forEach((l) => map.removeLayer(l));
    };
  }, [map, visible]);

  return null;
}

// Обрезка отрезка по выпуклому многоугольнику (алгоритм Кируса–Бека).
// Точки и результат — в формате [lat, lng].
function clipSegmentToConvex(
  p1: [number, number],
  p2: [number, number],
  poly: [number, number][]
): [number, number][] | null {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a[1] * b[0] - b[1] * a[0];
  }
  const pts = area < 0 ? [...poly].reverse() : poly;
  const dy = p2[0] - p1[0];
  const dx = p2[1] - p1[1];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ex = b[1] - a[1];
    const ey = b[0] - a[0];
    const num = ex * (p1[0] - a[0]) - ey * (p1[1] - a[1]);
    const den = ex * dy - ey * dx;
    if (den === 0) {
      if (num < 0) return null;
    } else {
      const t = -num / den;
      if (den > 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
    if (t0 > t1) return null;
  }
  return [
    [p1[0] + t0 * dy, p1[1] + t0 * dx],
    [p1[0] + t1 * dy, p1[1] + t1 * dx],
  ];
}

function CoverageAnalysisLayer({
  centers,
  visible,
  hidden,
}: {
  centers: TlcCenter[];
  visible: boolean;
  hidden: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!visible) return;

    const layers: L.Layer[] = [];
    const hide = new Set(hidden ? hidden.split("|") : []);

    const radiusMeters = 250_000;

    const circleColors: Record<string, string> = {
      П1: "#ef4444",
      П2: "#3b82f6",
      П3: "#22c55e",
      П4: "#f59e0b",
      П5: "#a855f7",
      П6: "#ec4899",
    };

    for (const center of centers) {
      if (hide.has(center.type)) continue;
      const color = circleColors[center.type] || "#6366f1";
      const circle = L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color: color,
        fillColor: color,
        fillOpacity: 0.12,
        weight: 1.5,
        opacity: 0.5,
        interactive: false,
      });
      circle.bindTooltip(`<strong>${center.name}</strong><br/>Радиус: 250 км`, {
        direction: "top",
        className:
          "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
      });
      circle.addTo(map);
      layers.push(circle);
    }

    for (const zone of industrialZones) {
      const marker = L.circleMarker([zone.lat, zone.lng], {
        radius: 8,
        color: "#f97316",
        fillColor: "#fb923c",
        fillOpacity: 0.8,
        weight: 2,
      });
      marker.bindTooltip(
        `<strong>${zone.name}</strong><br/>Промышленная зона`,
        {
          direction: "top",
          className:
            "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
        }
      );
      marker.addTo(map);
      layers.push(marker);
    }

    for (const city of majorCities) {
      const marker = L.circleMarker([city.lat, city.lng], {
        radius: 6,
        color: "#06b6d4",
        fillColor: "#22d3ee",
        fillOpacity: 0.9,
        weight: 2,
      });
      marker.bindTooltip(`<strong>${city.name}</strong><br/>Крупный город`, {
        direction: "top",
        className:
          "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
      });
      marker.addTo(map);
      layers.push(marker);
    }

    for (const vz of hide.has("voids") ? [] : voidZones) {
      const polygon = L.polygon(vz.points, {
        color: "#d97706",
        fillColor: "#f59e0b",
        fillOpacity: 0.08,
        weight: 2.5,
        dashArray: "8, 8",
        interactive: false,
      });
      polygon.bindTooltip(`<strong>${vz.name}</strong><br/>${vz.description}`, {
        direction: "top",
        className:
          "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
      });
      polygon.addTo(map);
      layers.push(polygon);

      const lats = vz.points.map((p) => p[0]);
      const lngs = vz.points.map((p) => p[1]);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);

      // Штриховка строго внутри контура зоны: диагонали обрезаются по полигону
      const step = 0.12;
      const diagLen = Math.max(maxLat - minLat, maxLng - minLng);
      const offset = -diagLen;
      const hatchA: [number, number][][] = [];
      const hatchB: [number, number][][] = [];

      for (
        let start = offset;
        start <= maxLng - minLng + diagLen;
        start += step
      ) {
        const segA = clipSegmentToConvex(
          [minLat, minLng + start],
          [maxLat, minLng + start + diagLen],
          vz.points as [number, number][]
        );
        if (segA) hatchA.push(segA);
        const segB = clipSegmentToConvex(
          [minLat, minLng + start + diagLen],
          [maxLat, minLng + start],
          vz.points as [number, number][]
        );
        if (segB) hatchB.push(segB);
      }

      const hatchLine = L.polyline(hatchA, {
        color: "#d97706",
        weight: 1,
        opacity: 0.35,
        interactive: false,
      });
      hatchLine.addTo(map);
      layers.push(hatchLine);

      const hatchCross = L.polyline(hatchB, {
        color: "#d97706",
        weight: 1,
        opacity: 0.25,
        interactive: false,
      });
      hatchCross.addTo(map);
      layers.push(hatchCross);

      const label = L.marker([(minLat + maxLat) / 2, (minLng + maxLng) / 2], {
        icon: plateIcon("void-label", vz.name, "#d97706", {
          fontSize: 10,
          weight: 700,
          bg: "rgba(255,251,235,0.96)",
          pad: "3px 10px 3px 8px",
        }),
        interactive: false,
      });
      label.addTo(map);
      layers.push(label);
    }

    for (const dz of duplicationZones) {
      const polygon = L.polygon(dz.points, {
        color: "#a855f7",
        fillColor: "#a855f7",
        fillOpacity: 0.15,
        weight: 2.5,
        interactive: false,
      });
      polygon.bindTooltip(`<strong>${dz.name}</strong><br/>${dz.description}`, {
        direction: "top",
        className:
          "rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium",
      });
      polygon.addTo(map);
      layers.push(polygon);

      const lats = dz.points.map((p) => p[0]);
      const lngs = dz.points.map((p) => p[1]);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);

      const label = L.marker([(minLat + maxLat) / 2, (minLng + maxLng) / 2], {
        icon: plateIcon("duplication-label", dz.name, "#a855f7", {
          fontSize: 10,
          weight: 700,
          bg: "rgba(250,245,255,0.96)",
          pad: "3px 10px 3px 8px",
        }),
        interactive: false,
      });
      label.addTo(map);
      layers.push(label);
    }

    return () => {
      for (const layer of layers) {
        map.removeLayer(layer);
      }
    };
  }, [map, visible, centers, hidden]);

  return null;
}

// Раздвигает точки ТЛЦ, чтобы они не закрывали друг друга и значки переходов.
// Смещение считается в пикселях и пересчитывается при каждом масштабе.
type SpreadMarker = L.Marker & { _home?: L.LatLng; _placed?: L.LatLng };

function SpreadMarkers() {
  const map = useMap();
  const run = useRef<() => void>(() => {});

  run.current = () => {
    const items: { m: SpreadMarker; p: L.Point; home: L.Point; r: number; fixed: boolean }[] = [];
    map.eachLayer((layer) => {
      if (!(layer instanceof L.Marker)) return;
      const m = layer as SpreadMarker;
      const icon = m.options.icon?.options as L.DivIconOptions | undefined;
      const fixed = icon?.className === "border-crossing-marker";
      if (!fixed && icon?.className !== "tlc-marker") return;
      // если позицию задал React, это новое исходное место
      if (!m._placed || !m.getLatLng().equals(m._placed)) m._home = m.getLatLng();
      const home = map.project(m._home!, map.getZoom());
      const size = L.point((icon?.iconSize as L.PointTuple) ?? [16, 16]).x;
      // ромб повёрнут на 45°, поэтому он шире своего квадрата
      items.push({ m, home, p: home.clone(), r: fixed ? size * 0.7 : size / 2, fixed });
    });

    for (let step = 0; step < 200; step++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          if (a.fixed && b.fixed) continue;
          let d = b.p.subtract(a.p);
          let len = Math.hypot(d.x, d.y);
          const gap = a.r + b.r + 2 - len;
          if (gap <= 0.1) continue;
          if (len < 0.01) {
            const angle = (i * 7 + j) * 2.4;
            d = L.point(Math.cos(angle), Math.sin(angle));
            len = 1;
          }
          const push = d.multiplyBy(gap / len);
          if (a.fixed) b.p = b.p.add(push);
          else if (b.fixed) a.p = a.p.subtract(push);
          else {
            a.p = a.p.subtract(push.divideBy(2));
            b.p = b.p.add(push.divideBy(2));
          }
          moved = true;
        }
      }
      if (!moved) break;
    }

    for (const it of items) {
      if (it.fixed) continue;
      const target = it.p.equals(it.home) ? it.m._home! : map.unproject(it.p, map.getZoom());
      it.m.setLatLng(target);
      it.m._placed = it.m.getLatLng();
    }
  };

  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => run.current());
    };
    map.on("zoomend layeradd", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      map.off("zoomend layeradd", schedule);
    };
  }, [map]);

  // после каждого рендера React возвращает точки на исходные места
  useEffect(() => {
    run.current();
  });

  return null;
}

export default function MapClient({ centers }: MapClientProps) {
  const [mapMode, setMapMode] = useState<MapMode>("overview");
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>(
    new Set(TYPE_INFO.map((t) => t.code))
  );
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(
    new Set(["Действующий", "Строится", "Проект"])
  );
  const [showCorridors, setShowCorridors] = useState(true);
  const [showEurasia, setShowEurasia] = useState(true);
  const [showHighways, setShowHighways] = useState(true);
  const [showCityLabels, setShowCityLabels] = useState(true);
  const [hiddenDensity, setHiddenDensity] = useState<Set<string>>(new Set());
  const [hiddenGdp, setHiddenGdp] = useState<Set<string>>(new Set());
  const [hiddenCoverage, setHiddenCoverage] = useState<Set<string>>(new Set());
  const [mapZoom, setMapZoom] = useState(5);
  const [hiddenCorridors, setHiddenCorridors] = useState<Set<string>>(
    new Set()
  );
  const [showBorderPoints, setShowBorderPoints] = useState(true);
  const [baseMap, setBaseMap] = useState("light");
  const [showDensity, setShowDensity] = useState(false);
  const [showGdp, setShowGdp] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [layersCollapsed, setLayersCollapsed] = useState(false);
  const [panelPos, setPanelPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({
    startMouseX: 0,
    startMouseY: 0,
    startPanelX: 0,
    startPanelY: 0,
    dragThresholdMet: false,
  });
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)
      ._getIconUrl;
  }, []);

  const showTLCsInOverview = mapMode === "overview" || mapMode === "corridor";
  const showTLCsInCartogram = mapMode === "cartogram";
  const showCorridorsEffective =
    (mapMode === "overview" || mapMode === "corridor") && showCorridors;
  const showEurasiaEffective =
    (mapMode === "overview" || mapMode === "corridor") && showEurasia;
  const showHighwaysEffective = mapMode === "overview" && showHighways;
  const showAgglomerations = mapMode === "overview" && showCityLabels;
  const showBorderCrossings = showCorridorsEffective;
  const showWarehouseChoropleth = mapMode === "cartogram";
  const showDensityEffective = mapMode === "overview" && showDensity;
  const showGdpEffective = mapMode === "overview" && showGdp;

  const visibleCenters = centers.filter(
    (c) => selectedTypes.has(c.type) && selectedStatuses.has(c.status)
  );

  const toggleType = (code: string) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const toggleInSet = (
    setter: (fn: (prev: Set<string>) => Set<string>) => void,
    id: string
  ) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderSubToggle = (
    key: string,
    on: boolean,
    onClick: () => void,
    swatch: ReactNode,
    label: string
  ) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="flex items-center gap-2 w-full text-left text-xs rounded-md px-1 py-0.5 hover:bg-indigo-50/60 transition-colors"
    >
      <span
        className="w-3.5 h-3.5 rounded border-2 flex-shrink-0 transition-all"
        style={{
          backgroundColor: on ? "#6366f1" : "transparent",
          borderColor: on ? "#6366f1" : "rgba(100,116,139,0.35)",
        }}
      />
      <span className="flex-shrink-0 flex items-center" style={{ opacity: on ? 1 : 0.35 }}>
        {swatch}
      </span>
      <span className={on ? "text-foreground/80" : "text-muted-foreground/60"}>
        {label}
      </span>
    </button>
  );

  const toggleCorridor = (id: string) => {
    setHiddenCorridors((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isGroupOn = (id: string) =>
    isEurasia(id) ? showEurasiaEffective : showCorridorsEffective;

  const visibleCorridors = transportCorridors.filter(
    (c) => !hiddenCorridors.has(c.id) && isGroupOn(c.id)
  );

  const renderCorridorGroup = (
    title: string,
    checked: boolean,
    onChange: (v: boolean) => void,
    tip: string,
    list: TransportCorridor[],
    borderRow: boolean
  ) => (
    <>
      <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-indigo-50/50 transition-colors">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only"
        />
        <span
          className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
            checked ? "border-transparent scale-110" : "border-muted-foreground/30"
          }`}
          style={{
            backgroundColor: checked ? "#6366f1" : "transparent",
            boxShadow: checked ? "0 0 8px rgba(99,102,241,0.4)" : "none",
          }}
        />
        <Route className="h-3.5 w-3.5 text-indigo-500" />
        <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
          {title}
        </span>
        <InfoTip text={tip} />
      </label>
      {checked && (
        <div className="space-y-0.5 pl-5 mb-2">
          {renderCorridorToggles(borderRow, list)}
        </div>
      )}
    </>
  );

  const KZ_TIP =
    "Коридоры внутри Казахстана (ТМТМ, Север-Юг, Западный и др.) и пограничные переходы. Каждый коридор можно включать отдельно в списке ниже.";
  const EUR_TIP =
    "Международные маршруты из схемы «Интеграция Казахстана в международные транспортные коридоры». Показан только участок по территории Казахстана — от границы до границы. Каждый маршрут можно включать отдельно.";

  const renderCorridorToggles = (
    showBorderRow: boolean,
    list: TransportCorridor[] = transportCorridors
  ) => (
    <>
      {list.map((c) => {
        const on = !hiddenCorridors.has(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => toggleCorridor(c.id)}
            className="flex items-center gap-2 w-full text-left text-xs rounded-md px-1 py-0.5 hover:bg-indigo-50/60 transition-colors"
          >
            <span
              className="w-3.5 h-3.5 rounded border-2 flex-shrink-0 transition-all"
              style={{
                backgroundColor: on ? c.color : "transparent",
                borderColor: on ? c.color : "rgba(100,116,139,0.35)",
              }}
            />
            <span
              className="w-4 h-0.5 rounded flex-shrink-0"
              style={{ backgroundColor: c.color, opacity: on ? 1 : 0.35 }}
            />
            <span
              className={on ? "text-foreground/80" : "text-muted-foreground/60"}
            >
              {c.name}
            </span>
          </button>
        );
      })}
      {showBorderRow && (
        <button
          type="button"
          aria-pressed={showBorderPoints}
          onClick={() => setShowBorderPoints((v) => !v)}
          className="flex items-center gap-2 w-full text-left text-xs rounded-md px-1 py-0.5 hover:bg-indigo-50/60 transition-colors"
        >
          <span
            className="w-3.5 h-3.5 rounded border-2 flex-shrink-0 transition-all"
            style={{
              backgroundColor: showBorderPoints ? "#fbbf24" : "transparent",
              borderColor: showBorderPoints
                ? "#d97706"
                : "rgba(100,116,139,0.35)",
            }}
          />
          <span
            className="w-4 h-4 flex-shrink-0 flex items-center justify-center text-[10px] font-bold rounded-sm"
            style={{
              backgroundColor: "#fbbf24",
              color: "#78350f",
              border: "1.5px solid #d97706",
              opacity: showBorderPoints ? 1 : 0.35,
            }}
          >
            ✦
          </span>
          <span
            className={
              showBorderPoints
                ? "text-foreground/80"
                : "text-muted-foreground/60"
            }
          >
            Пограничные переходы
          </span>
        </button>
      )}
    </>
  );

  const toggleStatus = (status: string) => {
    setSelectedStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!panelRef.current) return;

      const rect = panelRef.current.getBoundingClientRect();
      const currentX = panelPos?.x ?? rect.left;
      const currentY = panelPos?.y ?? rect.top;

      dragRef.current = {
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        startPanelX: currentX,
        startPanelY: currentY,
        dragThresholdMet: false,
      };

      if (!panelPos) {
        setPanelPos({ x: currentX, y: currentY });
      }

      setIsDragging(true);
    },
    [panelPos]
  );

  useEffect(() => {
    if (!isDragging) return;

    const onMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragRef.current.startMouseX;
      const dy = e.clientY - dragRef.current.startMouseY;

      if (!dragRef.current.dragThresholdMet) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 5) return;
        dragRef.current.dragThresholdMet = true;
      }

      let newX = dragRef.current.startPanelX + dx;
      let newY = dragRef.current.startPanelY + dy;

      const panelEl = panelRef.current;
      if (panelEl) {
        newX = Math.max(
          0,
          Math.min(newX, window.innerWidth - panelEl.offsetWidth)
        );
        newY = Math.max(
          0,
          Math.min(newY, window.innerHeight - panelEl.offsetHeight)
        );
      }

      setPanelPos({ x: newX, y: newY });
    };

    const onMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [isDragging]);

  const corridorNodes = useMemo(
    () => getCorridorNodes(visibleCenters, transportCorridors),
    [visibleCenters]
  );

  const visibleCorridorNodes = useMemo(
    () =>
      new Map(
        Array.from(corridorNodes).filter(
          ([id]) =>
            !hiddenCorridors.has(id) && isGroupOn(id) && !isEurasia(id)
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [corridorNodes, hiddenCorridors, showCorridorsEffective, showEurasiaEffective]
  );

  const corridorLines = useMemo(() => {
    const lines: LaneLine[] = [];
    for (const c of transportCorridors) {
      if (hiddenCorridors.has(c.id) || !isGroupOn(c.id)) continue;
      lines.push({ key: c.id, corridorId: c.id, points: c.points });
      (c.branches ?? []).forEach((b, bi) =>
        lines.push({ key: `${c.id}-b${bi}`, corridorId: c.id, points: b })
      );
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenCorridors, showCorridorsEffective, showEurasiaEffective]);

  // пути линий «в притык» (с промежуточными точками) для текущего масштаба
  const corridorPaths = useMemo(
    () => bundleLines(corridorLines, mapZoom, mapMode === "corridor" ? 5 : 3.5),
    [corridorLines, mapZoom, mapMode]
  );
  // положения исходных вершин (для подписей и именованных точек)
  const corridorPositions = useMemo(() => {
    const out = new Map<string, [number, number][]>();
    corridorPaths.forEach((bp, key) =>
      out.set(
        key,
        bp.vertexIdx.map((i) => bp.path[i])
      )
    );
    return out;
  }, [corridorPaths]);
  const corridorColorMap = useMemo(
    () => new Map(transportCorridors.map((c) => [c.id, c.color])),
    []
  );

  return (
    <div className="absolute inset-0">
      <MapContainer
        center={[48.0, 68.0]}
        zoom={5}
        minZoom={4}
        maxZoom={10}
        className="h-full w-full"
        scrollWheelZoom={true}
        zoomControl={true}
        attributionControl={false}
        style={{ background: "#f0f4f8" }}
      >
        <BaseMapLayer baseMap={baseMap} />
        <DensityLayer
          visible={showDensityEffective}
          hidden={Array.from(hiddenDensity).sort().join("|")}
        />
        <GdpLayer
          visible={showGdpEffective}
          hidden={Array.from(hiddenGdp).sort().join("|")}
        />
        <WarehouseLayer visible={showWarehouseChoropleth} />
        <ZoomWatcher onZoom={setMapZoom} />
        <LabelDeclutter
          signature={[
            mapMode,
            showCorridorsEffective,
            showEurasiaEffective,
            showHighwaysEffective,
            showAgglomerations,
            Array.from(hiddenCorridors).sort().join("|"),
          ].join(":")}
        />
        
        <AgglomerationLabels visible={showAgglomerations} />
        <HighwayLayer visible={showHighwaysEffective} />
        {showTLCsInCartogram &&
          centers.map((center) => (
            <Marker
              key={center.id}
              position={[center.lat, center.lng]}
              icon={createIcon("#6b7280", center.status, undefined, true)}
            >
              <Tooltip
                direction="top"
                offset={[0, -4]}
                className="rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium"
                permanent={false}
              >
                {center.name}
              </Tooltip>
              <Popup className="tlc-popup" maxWidth={320} minWidth={280}>
                <div className="space-y-2">
                  <h3 className="font-bold text-base leading-tight">
                    {center.name}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      className="text-[11px] px-2 py-0.5"
                      style={{
                        backgroundColor: typeColors[center.type] || "#3b82f6",
                      }}
                    >
                      {center.type}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[11px] px-2 py-0.5"
                    >
                      {center.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>
                      <span className="font-medium text-foreground/70">
                        Регион:
                      </span>{" "}
                      {center.region}
                    </p>
                    {center.capacity != null && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Мощность:
                        </span>{" "}
                        {center.capacity.toLocaleString("ru-RU")} TEU/год
                      </p>
                    )}
                    {center.warehouseArea != null && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Складской фонд:
                        </span>{" "}
                        {center.warehouseArea.toLocaleString("ru-RU")} м²
                      </p>
                    )}
                    {center.address && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Адрес:
                        </span>{" "}
                        {center.address}
                      </p>
                    )}
                    {([
                      ["Оператор", center.operator],
                      ["Категория", center.category],
                      ["Ж/д примыкание", center.rail],
                      ["Субиндекс", center.subindex],
                    ] as const).map(([label, value]) =>
                      value ? (
                        <p key={label}>
                          <span className="font-medium text-foreground/70">{label}:</span>{" "}
                          {value}
                        </p>
                      ) : null
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        {showTLCsInOverview &&
          visibleCenters.map((center) => (
            <Marker
              key={center.id}
              position={[center.lat, center.lng]}
              icon={createIcon(
                typeColors[center.type] || "#3b82f6",
                center.status,
                center.capacity
              )}
            >
              <Tooltip
                direction="top"
                offset={[0, -4]}
                className="rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium"
                permanent={false}
              >
                {center.name}
              </Tooltip>
              <Popup className="tlc-popup" maxWidth={320} minWidth={280}>
                <div className="space-y-2">
                  <h3 className="font-bold text-base leading-tight">
                    {center.name}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      className="text-[11px] px-2 py-0.5"
                      style={{
                        backgroundColor: typeColors[center.type] || "#3b82f6",
                      }}
                    >
                      {center.type}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[11px] px-2 py-0.5"
                    >
                      {center.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>
                      <span className="font-medium text-foreground/70">
                        Регион:
                      </span>{" "}
                      {center.region}
                    </p>
                    {center.capacity != null && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Мощность:
                        </span>{" "}
                        {center.capacity.toLocaleString("ru-RU")} TEU/год
                      </p>
                    )}
                    {center.warehouseArea != null && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Складской фонд:
                        </span>{" "}
                        {center.warehouseArea.toLocaleString("ru-RU")} м²
                      </p>
                    )}
                    {center.address && (
                      <p>
                        <span className="font-medium text-foreground/70">
                          Адрес:
                        </span>{" "}
                        {center.address}
                      </p>
                    )}
                    {([
                      ["Оператор", center.operator],
                      ["Категория", center.category],
                      ["Ж/д примыкание", center.rail],
                      ["Субиндекс", center.subindex],
                    ] as const).map(([label, value]) =>
                      value ? (
                        <p key={label}>
                          <span className="font-medium text-foreground/70">{label}:</span>{" "}
                          {value}
                        </p>
                      ) : null
                    )}
                    {center.services && center.services.length > 0 && (
                      <div>
                        <span className="font-medium text-foreground/70">
                          Услуги:
                        </span>{" "}
                        <span>{center.services.join(", ")}</span>
                      </div>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        {(showCorridorsEffective || showEurasiaEffective) && (
          <>
            {visibleCorridors.map((corridor) => (
              <Fragment key={corridor.id}>
                <Polyline
                  positions={
                    corridorPaths.get(corridor.id)?.path ??
                    corridor.points.map((p) => [p.lat, p.lng] as [number, number])
                  }
                  pathOptions={{
                    color: corridor.color,
                    weight: mapMode === "corridor" ? 5 : 3.5,
                    opacity: mapMode === "corridor" ? 0.95 : 0.85,
                  }}
                >
                  <Tooltip
                    direction="top"
                    className="rounded-lg border shadow-lg px-3 py-1.5 text-sm font-semibold"
                    permanent={false}
                  >
                    {corridor.duration ? `${corridor.name} — ${corridor.duration}` : corridor.name}
                  </Tooltip>
                </Polyline>
                {corridor.branches?.map((branch, bi) => (
                  <Polyline
                    key={`${corridor.id}-branch-${bi}`}
                    positions={
                      corridorPaths.get(`${corridor.id}-b${bi}`)?.path ??
                      branch.map((p) => [p.lat, p.lng] as [number, number])
                    }
                    pathOptions={{
                      color: corridor.color,
                      weight: mapMode === "corridor" ? 5 : 3.5,
                      opacity: mapMode === "corridor" ? 0.95 : 0.85,
                    }}
                  >
                    <Tooltip
                      direction="top"
                      className="rounded-lg border shadow-lg px-3 py-1.5 text-sm font-semibold"
                      permanent={false}
                    >
                      {corridor.name}
                    </Tooltip>
                  </Polyline>
                ))}
                {(() => {
                  const seen = new Set<string>();
                  return [corridor.points, ...(corridor.branches ?? [])].flatMap(
                    (pts, li) => {
                      const pos = corridorPositions.get(
                        li === 0 ? corridor.id : `${corridor.id}-b${li - 1}`
                      );
                      return pts.map((point, pi) => {
                        if (!point.name || isEurasia(corridor.id)) return null;
                        const k = `${point.name}|${point.lat.toFixed(2)}|${point.lng.toFixed(2)}`;
                        if (seen.has(k)) return null;
                        seen.add(k);
                        return (
                          <Marker
                            key={`${corridor.id}-named-${li}-${pi}`}
                            position={pos?.[pi] ?? [point.lat, point.lng]}
                            icon={createCorridorNodeIcon(corridor.color)}
                          >
                            <Tooltip direction="top" offset={[0, -5]}>
                              {point.name}
                            </Tooltip>
                          </Marker>
                        );
                      });
                    }
                  );
                })()}
                <Marker
                  position={
                    corridor.labelPoint
                      ? [corridor.labelPoint.lat, corridor.labelPoint.lng]
                      : getMidpoint(corridor.points)
                  }
                  icon={createLabelIcon(corridor.name, corridor.color)}
                  interactive={false}
                />
              </Fragment>
            ))}
            {showBorderCrossings &&
              showBorderPoints &&
              borderCrossings.map((bc) => (
                <Marker
                  key={bc.id}
                  position={[bc.lat, bc.lng]}
                  icon={createBorderIcon()}
                >
                  <Tooltip
                    direction="top"
                    offset={[0, -4]}
                    className="rounded-lg border shadow-lg px-3 py-1.5 text-sm font-medium"
                    permanent={false}
                  >
                    {bc.name} → {bc.direction}
                  </Tooltip>
                </Marker>
              ))}
          </>
        )}
        {mapMode === "corridor" && (
          <CorridorNodes
            corridorNodes={visibleCorridorNodes}
            corridorColors={corridorColorMap}
          />
        )}
        <CoverageAnalysisLayer
          centers={visibleCenters}
          visible={showCoverage && mapMode === "overview"}
          hidden={Array.from(hiddenCoverage).sort().join("|")}
        />
        <SpreadMarkers />
      </MapContainer>

      <div
        ref={panelRef}
        className={`gradient-panel rounded-2xl panel-shadow border border-indigo-100/50 w-72 z-[1000] ${
          panelPos ? "fixed" : "absolute top-4 right-4"
        } ${isDragging ? "select-none" : ""}`}
        style={panelPos ? { left: panelPos.x, top: panelPos.y } : undefined}
      >
        <div className="gradient-panel-header w-full px-5 py-3 rounded-t-2xl flex items-center justify-between">
          <span className="font-bold text-sm text-white drop-shadow-sm flex items-center gap-2">
            <Layers className="h-4 w-4" />
            {!layersCollapsed && "Панель слоёв"}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={handleMouseDown}
              className="text-white/80 hover:text-white transition-colors cursor-grab active:cursor-grabbing"
            >
              <GripHorizontal className="size-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setLayersCollapsed((v) => !v)}
              className="text-white/80 hover:text-white transition-colors"
            >
              {layersCollapsed ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronUp className="size-3.5" />
              )}
            </button>
          </div>
        </div>

        <div
          className={`relative transition-all duration-300 ease-in-out ${
            layersCollapsed
              ? "max-h-0 overflow-hidden"
              : "max-h-[calc(100dvh-12rem)] overflow-y-auto overscroll-contain"
          }`}
        >
          <div className="p-5">
            <h3 className="font-semibold text-xs mb-3 text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
              <MapIcon className="h-3.5 w-3.5" />
              Режим карты
              <InfoTip text="Переключает вид карты: «Обзорная» — объекты и слои, «Коридоры» — транспортные маршруты и ТЛЦ рядом с ними, «Картограмма» — данные по областям." />
            </h3>
            <div className="flex gap-1.5 mb-4">
              {MAP_MODES.map((mode) => {
                const Icon = mode.icon;
                const isActive = mapMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setMapMode(mode.id)}
                    className={`flex-1 flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-[10px] font-semibold transition-all duration-200 ${
                      isActive
                        ? "bg-indigo-100 text-indigo-700 shadow-sm ring-1 ring-indigo-300"
                        : "text-muted-foreground hover:bg-indigo-50/50"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {mode.label}
                  </button>
                );
              })}
            </div>

            <hr className="my-4 border-t border-indigo-100/30" />

            <h3 className="font-semibold text-xs mb-3 text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" />
              Базовые карты
              <InfoTip text="Выбор подложки карты: светлая или тёмная карта CARTO либо OpenStreetMap." />
            </h3>
            <div className="space-y-1.5 mb-3">
              {BASE_MAPS.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-2.5 cursor-pointer select-none group"
                >
                  <input
                    type="radio"
                    name="baseMap"
                    checked={baseMap === m.id}
                    onChange={() => setBaseMap(m.id)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${
                      baseMap === m.id
                        ? "border-sky-500"
                        : "border-muted-foreground/30"
                    }`}
                  >
                    {baseMap === m.id && (
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                    )}
                  </span>
                  <span className="text-xs font-medium text-foreground/80 group-hover:text-foreground transition-colors">
                    {m.label}
                  </span>
                </label>
              ))}
            </div>

            {(mapMode === "overview" || mapMode === "corridor") && (
              <>
                <hr className="my-4 border-t border-indigo-100/30" />

                <h3 className="font-semibold text-xs mb-3 text-rose-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5" />
                  Типы объектов
                  <InfoTip text="Фильтр ТЛЦ по типу (П1–П6). Снимите галочку, чтобы скрыть выбранный тип с карты." />
                </h3>
                <div className="space-y-2">
                  {TYPE_INFO.map((type) => {
                    const isActive = selectedTypes.has(type.code);
                    return (
                      <label
                        key={type.code}
                        className="flex items-center gap-2.5 cursor-pointer select-none group"
                      >
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={() => toggleType(type.code)}
                          className="accent-current sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-colors ${
                            isActive
                              ? "border-transparent"
                              : "border-muted-foreground/30"
                          }`}
                          style={{
                            backgroundColor: isActive
                              ? type.color
                              : "transparent",
                          }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: type.color }}
                        />
                        <span className="text-xs font-medium text-foreground/80 group-hover:text-foreground transition-colors">
                          {type.code} — {type.label}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <hr className="my-4 border-t border-indigo-100/30" />

                <h3 className="font-semibold text-xs mb-3 text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" />
                  Статус
                  <InfoTip text="Фильтр по стадии готовности: действующие, строящиеся и проектируемые объекты." />
                </h3>
                <div className="space-y-2 mb-3">
                  {["Действующий", "Строится", "Проект"].map((status) => {
                    const isActive = selectedStatuses.has(status);
                    const statusColor =
                      status === "Действующий"
                        ? "#22c55e"
                        : status === "Строится"
                          ? "#f59e0b"
                          : "#94a3b8";
                    return (
                      <label
                        key={status}
                        className="flex items-center gap-2.5 cursor-pointer select-none group"
                      >
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={() => toggleStatus(status)}
                          className="sr-only"
                        />
                        <span
                          className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-colors ${
                            isActive
                              ? "border-transparent"
                              : "border-muted-foreground/30"
                          }`}
                          style={{
                            backgroundColor: isActive
                              ? statusColor
                              : "transparent",
                          }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: statusColor }}
                        />
                        <span className="text-xs font-medium text-foreground/80 group-hover:text-foreground transition-colors">
                          {status}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </>
            )}

            {mapMode === "overview" && (
              <>
                <hr className="my-4 border-t border-indigo-100/30" />

                {renderCorridorGroup(
                  "Транспортные коридоры Казахстан",
                  showCorridors,
                  setShowCorridors,
                  KZ_TIP,
                  kzCorridorList,
                  true
                )}
                {renderCorridorGroup(
                  "Транспортные коридоры Евразия",
                  showEurasia,
                  setShowEurasia,
                  EUR_TIP,
                  eurCorridorList,
                  false
                )}

                <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-indigo-50/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={showHighways}
                    onChange={(e) => setShowHighways(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
                      showHighways
                        ? "border-transparent scale-110"
                        : "border-muted-foreground/30"
                    }`}
                    style={{
                      backgroundColor: showHighways ? "#6b7280" : "transparent",
                      boxShadow: showHighways
                        ? "0 0 8px rgba(107,114,128,0.4)"
                        : "none",
                    }}
                  />
                  <Route className="h-3.5 w-3.5 text-gray-500" />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    Автомагистрали
                  </span>
                  <InfoTip text="Основные автодороги между крупными городами Казахстана." />
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-indigo-50/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={showCityLabels}
                    onChange={(e) => setShowCityLabels(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
                      showCityLabels
                        ? "border-transparent scale-110"
                        : "border-muted-foreground/30"
                    }`}
                    style={{
                      backgroundColor: showCityLabels ? "#6366f1" : "transparent",
                      boxShadow: showCityLabels
                        ? "0 0 8px rgba(99,102,241,0.4)"
                        : "none",
                    }}
                  />
                  <Tag className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    Названия городов
                  </span>
                  <InfoTip text="Подписи крупных городов на карте. Выключите, если они мешают." />
                </label>

                <hr className="my-4 border-t border-indigo-100/30" />

                <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-emerald-50/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={showDensity}
                    onChange={(e) => setShowDensity(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
                      showDensity
                        ? "border-transparent scale-110"
                        : "border-muted-foreground/30"
                    }`}
                    style={{
                      backgroundColor: showDensity ? "#15803d" : "transparent",
                      boxShadow: showDensity
                        ? "0 0 8px rgba(22,128,61,0.4)"
                        : "none",
                    }}
                  />
                  <Activity className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    Плотность населения
                  </span>
                  <InfoTip text="Раскраска областей по числу жителей на квадратный километр." />
                </label>

                {showDensity && (
                  <div className="space-y-0.5 pl-5 mb-2">
                    {DENSITY_BREAKS.filter((b) =>
                      regionsDensity.some(
                        (r) => r.density >= b.min && r.density < b.max
                      )
                    ).map((b) =>
                      renderSubToggle(
                        b.label,
                        !hiddenDensity.has(b.label),
                        () => toggleInSet(setHiddenDensity, b.label),
                        <span className="w-5 h-3 rounded border border-gray-400/30" style={{ backgroundColor: b.color }} />,
                        b.label
                      )
                    )}
                  </div>
                )}

                <hr className="my-4 border-t border-indigo-100/30" />

                <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-blue-50/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={showGdp}
                    onChange={(e) => setShowGdp(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
                      showGdp
                        ? "border-transparent scale-110"
                        : "border-muted-foreground/30"
                    }`}
                    style={{
                      backgroundColor: showGdp ? "#08519c" : "transparent",
                      boxShadow: showGdp
                        ? "0 0 8px rgba(8,81,156,0.4)"
                        : "none",
                    }}
                  />
                  <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    ВРП (региональный продукт)
                  </span>
                  <InfoTip text="Раскраска областей по валовому региональному продукту: чем темнее цвет, тем выше показатель." />
                </label>

                {showGdp && (
                  <div className="space-y-0.5 pl-5 mb-2">
                    {GRP_BREAKS.map((b) =>
                      renderSubToggle(
                        b.label,
                        !hiddenGdp.has(b.label),
                        () => toggleInSet(setHiddenGdp, b.label),
                        <span className="w-5 h-3 rounded border border-gray-400/30" style={{ backgroundColor: b.color }} />,
                        b.label
                      )
                    )}
                  </div>
                )}

                <hr className="my-4 border-t border-indigo-100/30" />

                <label className="flex items-center gap-2.5 cursor-pointer select-none group mb-1 px-1 py-1 rounded-lg hover:bg-amber-50/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={showCoverage}
                    onChange={(e) => setShowCoverage(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded border-2 flex-shrink-0 transition-all duration-200 ${
                      showCoverage
                        ? "border-transparent scale-110"
                        : "border-muted-foreground/30"
                    }`}
                    style={{
                      backgroundColor: showCoverage ? "#d97706" : "transparent",
                      boxShadow: showCoverage
                        ? "0 0 8px rgba(217,119,6,0.4)"
                        : "none",
                    }}
                  />
                  <MapIcon className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-xs font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                    Зоны спроса
                  </span>
                  <InfoTip text="Анализ покрытия: круги доступности 250 км вокруг ТЛЦ, промышленные зоны, непокрытые зоны и зоны дублирования." />
                </label>

                {showCoverage && (
                  <div className="space-y-0.5 pl-5 mb-2">
                    {renderSubToggle(
                      "П1",
                      !hiddenCoverage.has("П1"),
                      () => toggleInSet(setHiddenCoverage, "П1"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#ef444433",
                          borderColor: "#ef4444",
                        }}
                      />,
                      "П1 — Пограничные хабы"
                    )}
                    {renderSubToggle(
                      "П2",
                      !hiddenCoverage.has("П2"),
                      () => toggleInSet(setHiddenCoverage, "П2"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#3b82f633",
                          borderColor: "#3b82f6",
                        }}
                      />,
                      "П2 — Крупные внутренние хабы"
                    )}
                    {renderSubToggle(
                      "П3",
                      !hiddenCoverage.has("П3"),
                      () => toggleInSet(setHiddenCoverage, "П3"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#22c55e33",
                          borderColor: "#22c55e",
                        }}
                      />,
                      "П3 — Морские порты (Каспий)"
                    )}
                    {renderSubToggle(
                      "П4",
                      !hiddenCoverage.has("П4"),
                      () => toggleInSet(setHiddenCoverage, "П4"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#f59e0b33",
                          borderColor: "#f59e0b",
                        }}
                      />,
                      "П4 — КДС городские терминалы"
                    )}
                    {renderSubToggle(
                      "П5",
                      !hiddenCoverage.has("П5"),
                      () => toggleInSet(setHiddenCoverage, "П5"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#a855f733",
                          borderColor: "#a855f7",
                        }}
                      />,
                      "П5 — Сеть КДС региональная"
                    )}
                    {renderSubToggle(
                      "П6",
                      !hiddenCoverage.has("П6"),
                      () => toggleInSet(setHiddenCoverage, "П6"),
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          backgroundColor: "#ec489933",
                          borderColor: "#ec4899",
                        }}
                      />,
                      "П6 — Новые объекты 2025-2026"
                    )}
                    <div className="flex items-center gap-2 pl-[26px] py-0.5 text-xs text-muted-foreground">
                      <span className="w-3 h-3 rounded-full flex-shrink-0 bg-orange-400 border border-orange-600" />
                      <span>Промышленные зоны</span>
                    </div>
                    <div className="flex items-center gap-2 pl-[26px] py-0.5 text-xs text-muted-foreground">
                      <span className="w-3 h-3 rounded-full flex-shrink-0 bg-cyan-400 border border-cyan-600" />
                      <span>Крупные города</span>
                    </div>
                    {renderSubToggle(
                      "voids",
                      !hiddenCoverage.has("voids"),
                      () => toggleInSet(setHiddenCoverage, "voids"),
                      <span className="w-5 h-3 rounded border" style={{ backgroundColor: "rgba(245,158,11,0.1)", borderColor: "#d97706", borderStyle: "dashed" }} />,
                      "«Пустоты» — штриховка"
                    )}
                    <div className="flex items-center gap-2 pl-[26px] py-0.5 text-xs text-muted-foreground">
                      <span className="w-5 h-3 rounded flex-shrink-0 border" style={{ backgroundColor: "rgba(168,85,247,0.2)", borderColor: "#a855f7" }} />
                      <span>«Дублирование» — цвет</span>
                    </div>
                  </div>
                )}
              </>
            )}

            {mapMode === "corridor" && (
              <>
                <hr className="my-4 border-t border-indigo-100/30" />
                {renderCorridorGroup(
                  "Транспортные коридоры Казахстан",
                  showCorridors,
                  setShowCorridors,
                  KZ_TIP,
                  kzCorridorList,
                  true
                )}
                {renderCorridorGroup(
                  "Транспортные коридоры Евразия",
                  showEurasia,
                  setShowEurasia,
                  EUR_TIP,
                  eurCorridorList,
                  false
                )}
              </>
            )}

            {mapMode === "cartogram" && (
              <>
                <hr className="my-4 border-t border-indigo-100/30" />
                <h3 className="font-semibold text-xs mb-3 text-orange-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Warehouse className="h-3.5 w-3.5" />
                  Доля складских площадей
                  <InfoTip text="Раскраска областей по доле в общем складском фонде страны. Чем темнее цвет, тем больше доля региона." />
                </h3>
                <div className="space-y-1 pl-1 mb-2">
                  {WAREHOUSE_BREAKS.map((b) => (
                    <div
                      key={b.label}
                      className="flex items-center gap-2 text-xs text-muted-foreground"
                    >
                      <span
                        className="w-5 h-3 rounded flex-shrink-0 border border-gray-400/30"
                        style={{ backgroundColor: b.color }}
                      />
                      <span>{b.label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[11px] text-muted-foreground/70 pl-1 leading-relaxed">
                  <p className="font-medium text-foreground/80 mb-1">
                    Ключевые регионы:
                  </p>
                  <p>• Алматы + Алм. обл. — 63%</p>
                  <p>• Астана + Акм. обл. — 18%</p>
                  <p>• Актобе + Акт. обл. — 7%</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <StatsPanel centers={mapMode === "cartogram" ? [] : visibleCenters} />
    </div>
  );
}
