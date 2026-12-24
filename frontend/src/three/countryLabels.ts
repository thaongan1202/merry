import * as THREE from "three";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countries110m from "world-atlas/countries-110m.json";
import { latLngToVector3 } from "./geoMath";

interface CountryTopology extends Topology {
  objects: {
    countries: GeometryCollection<{ name?: string }>;
  };
}

export interface CountryLabelPoint {
  name: string;
  lat: number;
  lng: number;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  area: number;
  minZoomNorm: number; // 0.0 = visible from full globe, higher = reveals as camera zooms in
}

const NAME_SHORTEN: Record<string, string> = {
  "United States of America": "United States",
  "Dem. Rep. Congo": "DR Congo",
  "Dominican Rep.": "Dominican Rep.",
  "Central African Rep.": "Central African Rep.",
  "Bosnia and Herz.": "Bosnia & Herz.",
  "Eq. Guinea": "Eq. Guinea",
  "S. Sudan": "South Sudan",
  "W. Sahara": "W. Sahara",
  "Solomon Is.": "Solomon Is.",
  "Falkland Is.": "Falkland Is.",
  "United Kingdom": "United Kingdom",
  "United Arab Emirates": "UAE",
  Czechia: "Czechia",
  Macedonia: "N. Macedonia",
  "North Macedonia": "N. Macedonia",
};

function ringSignedArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

function ringCentroid(ring: number[][]): { lng: number; lat: number } {
  let cx = 0;
  let cy = 0;
  let n = 0;
  // Unwrap around first vertex so antimeridian polygons stay coherent
  const refLng = ring[0]?.[0] ?? 0;
  for (let i = 0; i < ring.length - 1; i++) {
    let lng = ring[i][0];
    if (lng - refLng > 180) lng -= 360;
    if (lng - refLng < -180) lng += 360;
    cx += lng;
    cy += ring[i][1];
    n++;
  }
  if (n === 0) return { lng: 0, lat: 0 };
  let avgLng = cx / n;
  if (avgLng > 180) avgLng -= 360;
  if (avgLng < -180) avgLng += 360;
  return { lng: avgLng, lat: cy / n };
}

/**
 * Extract label anchor points for all Natural Earth countries (countries-110m.json).
 * Uses each country's largest polygon centroid so overseas islands never skew labels.
 */
export function buildCountryLabels(radius: number): CountryLabelPoint[] {
  const topology = countries110m as unknown as CountryTopology;
  const fc = feature(topology, topology.objects.countries);
  const features = "features" in fc ? fc.features : [fc];

  const items: Array<{ name: string; lat: number; lng: number; area: number }> =
    [];

  for (const feat of features) {
    const rawName = feat.properties?.name;
    if (!rawName || rawName === "Antarctica") continue;
    const geom = feat.geometry;
    if (!geom) continue;

    let bestRing: number[][] | null = null;
    let bestArea = 0;

    if (geom.type === "Polygon" && geom.coordinates[0]) {
      bestRing = geom.coordinates[0];
      bestArea = ringSignedArea(bestRing);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        const ring = poly[0];
        if (!ring) continue;
        const a = ringSignedArea(ring);
        if (a > bestArea) {
          bestArea = a;
          bestRing = ring;
        }
      }
    }

    if (!bestRing || bestArea <= 0) continue;
    const { lat, lng } = ringCentroid(bestRing);
    // Manual optical center tweak for Russia/Vietnam/Norway/Chile elegance
    let adjLat = lat;
    let adjLng = lng;
    if (rawName === "Russia") {
      adjLat = 61.5;
      adjLng = 94.0;
    } else if (rawName === "United States of America") {
      adjLat = 39.5;
      adjLng = -98.5;
    } else if (rawName === "Canada") {
      adjLat = 58.0;
      adjLng = -104.0;
    } else if (rawName === "France") {
      adjLat = 46.6;
      adjLng = 2.4;
    } else if (rawName === "Vietnam") {
      adjLat = 16.4;
      adjLng = 107.4;
    }

    items.push({
      name: NAME_SHORTEN[rawName] ?? rawName,
      lat: adjLat,
      lng: adjLng,
      area: bestArea,
    });
  }

  // Sort largest -> smallest so collision culling prioritizes major countries globally
  items.sort((a, b) => b.area - a.area);

  return items.map((it, idx) => {
    const position = latLngToVector3(it.lat, it.lng, radius);
    const normal = position.clone().normalize();
    // Large countries visible from full globe; smaller countries emerge smoothly on zoom
    const minZoomNorm =
      idx < 35 ? 0.0 : idx < 75 ? 0.16 : idx < 120 ? 0.32 : 0.48;
    return {
      ...it,
      position,
      normal,
      minZoomNorm,
    };
  });
}
