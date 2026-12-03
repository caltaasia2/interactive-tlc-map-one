import { KZ_BORDER } from "@/lib/kz-border";

export interface GeoPoint {
  lat: number;
  lng: number;
  name?: string;
}

/** Точка, отстоящая от границы не дальше этого значения (в градусах, ≈ 3 км), считается внутри страны. */
const BORDER_TOLERANCE_DEG = 0.03;

/** Разрывы линии короче этого значения (в градусах, ≈ 50 км) считаются касанием границы и склеиваются. */
const BRIDGE_GAP_DEG = 0.5;

const RING = KZ_BORDER;
const EDGE_COUNT = RING.length - 1;

function insideRing(lat: number, lng: number): boolean {
  let inside = false;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) {
    const [yi, xi] = RING[i];
    const [yj, xj] = RING[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToRing(lat: number, lng: number): number {
  let best = Infinity;
  for (let i = 0; i < EDGE_COUNT; i++) {
    const [ay, ax] = RING[i];
    const [by, bx] = RING[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((lng - ax) * dx + (lat - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d = Math.hypot(lng - px, lat - py);
    if (d < best) best = d;
  }
  return best;
}

export function isInsideKazakhstan(lat: number, lng: number): boolean {
  return insideRing(lat, lng) || distanceToRing(lat, lng) < BORDER_TOLERANCE_DEG;
}

/** Параметры t (0..1), в которых отрезок A→B пересекает границу страны. */
function crossings(a: GeoPoint, b: GeoPoint): number[] {
  const rx = b.lng - a.lng;
  const ry = b.lat - a.lat;
  const ts: number[] = [];
  for (let i = 0; i < EDGE_COUNT; i++) {
    const [cy, cx] = RING[i];
    const [dy, dx] = RING[i + 1];
    const sx = dx - cx;
    const sy = dy - cy;
    const denom = rx * sy - ry * sx;
    if (denom === 0) continue;
    const t = ((cx - a.lng) * sy - (cy - a.lat) * sx) / denom;
    const u = ((cx - a.lng) * ry - (cy - a.lat) * rx) / denom;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  return ts.sort((p, q) => p - q);
}

/**
 * Обрезает ломаную по границе Казахстана и возвращает участки внутри страны.
 * Точки пересечения с границей добавляются автоматически.
 */
export function clipPolylineToKazakhstan<T extends GeoPoint>(
  points: T[],
  bridgeDeg = BRIDGE_GAP_DEG
): T[][] {
  const pieces: T[][] = [];
  if (points.length === 0) return pieces;
  let current: T[] = [];
  let state = isInsideKazakhstan(points[0].lat, points[0].lng);
  if (state) current.push(points[0]);

  const close = () => {
    if (current.length >= 2) pieces.push(current);
    current = [];
  };

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    for (const t of crossings(a, b)) {
      const cut = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t } as T;
      if (state) {
        current.push(cut);
        close();
        state = false;
      } else {
        current = [cut];
        state = true;
      }
    }
    const bInside = isInsideKazakhstan(b.lat, b.lng);
    if (bInside) {
      if (!state) {
        current = [];
        state = true;
      }
      current.push(b);
    } else if (state) {
      close();
      state = false;
    }
  }
  if (state) close();
  return bridgePieces(pieces, bridgeDeg);
}

/** Расстояние между точками в «градусах» с поправкой долготы на широту. */
function gapDeg(a: GeoPoint, b: GeoPoint): number {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * k);
}

/**
 * Линия, идущая вдоль границы, «рвётся» на мелкие куски. Склеиваем участки,
 * если разрыв короче порога (≈ 50 км). Длинные заходы на чужую территорию остаются разрывом.
 */
function bridgePieces<T extends GeoPoint>(pieces: T[][], maxGap: number): T[][] {
  const merged: T[][] = [];
  for (const piece of pieces) {
    const prev = merged[merged.length - 1];
    if (prev && gapDeg(prev[prev.length - 1], piece[0]) < maxGap) {
      prev.push(...piece);
    } else {
      merged.push([...piece]);
    }
  }
  return merged;
}

/** Делит набор ломаных на «основную» (самую длинную) и остальные участки. */
export function clipLinesToKazakhstan<T extends GeoPoint>(lines: T[][]): {
  main: T[];
  rest: T[][];
} {
  const pieces = lines.flatMap((l) => clipPolylineToKazakhstan(l));
  if (pieces.length === 0) return { main: [], rest: [] };
  let mainIdx = 0;
  pieces.forEach((p, i) => {
    if (p.length > pieces[mainIdx].length) mainIdx = i;
  });
  return { main: pieces[mainIdx], rest: pieces.filter((_, i) => i !== mainIdx) };
}
