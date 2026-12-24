import * as THREE from "three";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countries110m from "world-atlas/countries-110m.json";
import {
  GLOBE_VISUAL,
  PALETTE,
  QUALITY_PRESETS,
  type QualityPreset,
} from "../config/visualConfig";
import { createSeededRng, latLngToVector3 } from "./geoMath";

interface WorldAtlasTopology extends Topology {
  objects: {
    countries: GeometryCollection;
    land: GeometryCollection;
  };
}

export interface EarthAssetBundle {
  landMaskTexture: THREE.CanvasTexture;
  landParticlesGeometry: THREE.BufferGeometry;
  coastLinesGeometry: THREE.BufferGeometry;
  borderLinesGeometry: THREE.BufferGeometry;
  shellDotsGeometry: THREE.BufferGeometry;
  orbitalNodesGeometry: THREE.BufferGeometry;
  orbitalLinesGeometry: THREE.BufferGeometry;
  starfieldGeometry: THREE.BufferGeometry;
  dispose: () => void;
}

const MASK_WIDTH = 1024;
const MASK_HEIGHT = 512;

type LonLatRing = number[][];
type MultiLineCoords = number[][][];

function drawRingToMask(
  ctx: CanvasRenderingContext2D,
  ring: LonLatRing,
  w: number,
  h: number,
): void {
  if (ring.length < 3) return;
  let prevLng = ring[0][0];
  ctx.moveTo(((ring[0][0] + 180) / 360) * w, ((90 - ring[0][1]) / 180) * h);
  for (let i = 1; i < ring.length; i++) {
    const lng = ring[i][0];
    const lat = ring[i][1];
    const x = ((lng + 180) / 360) * w;
    const y = ((90 - lat) / 180) * h;
    // Avoid horizontal wrap streaks crossing the antimeridian
    if (Math.abs(lng - prevLng) > 180) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    prevLng = lng;
  }
  ctx.closePath();
}

function buildLandMaskCanvas(topology: WorldAtlasTopology): {
  canvas: HTMLCanvasElement;
  pixels: Uint8ClampedArray;
} {
  const canvas = document.createElement("canvas");
  canvas.width = MASK_WIDTH;
  canvas.height = MASK_HEIGHT;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context for land mask.");
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, MASK_WIDTH, MASK_HEIGHT);
  ctx.fillStyle = "#ffffff";

  const countries = feature(topology, topology.objects.countries);
  const features = "features" in countries ? countries.features : [countries];

  ctx.beginPath();
  for (const feat of features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const ring of geom.coordinates) {
        drawRingToMask(ctx, ring, MASK_WIDTH, MASK_HEIGHT);
      }
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        for (const ring of poly) {
          drawRingToMask(ctx, ring, MASK_WIDTH, MASK_HEIGHT);
        }
      }
    }
  }
  ctx.fill("evenodd");

  const imgData = ctx.getImageData(0, 0, MASK_WIDTH, MASK_HEIGHT);
  return { canvas, pixels: imgData.data };
}

function isLandPixel(
  pixels: Uint8ClampedArray,
  lat: number,
  lng: number,
): boolean {
  const u = Math.max(0, Math.min(0.9999, (lng + 180) / 360));
  const v = Math.max(0, Math.min(0.9999, (90 - lat) / 180));
  const x = Math.floor(u * MASK_WIDTH);
  const y = Math.floor(v * MASK_HEIGHT);
  return pixels[(y * MASK_WIDTH + x) * 4] > 120;
}

function buildLineGeometry(
  multiLines: MultiLineCoords,
  radius: number,
): THREE.BufferGeometry {
  const verts: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const line of multiLines) {
    for (let i = 1; i < line.length; i++) {
      const [lng1, lat1] = line[i - 1];
      const [lng2, lat2] = line[i];
      // Skip antimeridian jump lines
      if (Math.abs(lng2 - lng1) > 120) continue;
      latLngToVector3(lat1, lng1, radius, a);
      latLngToVector3(lat2, lng2, radius, b);
      verts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

function buildLandParticlesGeometry(
  pixels: Uint8ClampedArray,
  coastMultiLines: MultiLineCoords,
  quality: QualityPreset,
): THREE.BufferGeometry {
  const preset = QUALITY_PRESETS[quality];
  const rng = createSeededRng(20261225);

  const deepBurgundy = new THREE.Color("#6B1228");
  const ruby = new THREE.Color(PALETTE.rubyPrimary);
  const rubyLight = new THREE.Color(PALETTE.rubyLight);
  const rose = new THREE.Color("#FF6B8A");
  const champagne = new THREE.Color(PALETTE.champagne);
  const ivory = new THREE.Color(PALETTE.warmIvory);

  const maxTotal = preset.landParticles + preset.coastParticles;
  const positions = new Float32Array(maxTotal * 3);
  const colors = new Float32Array(maxTotal * 3);
  const sizes = new Float32Array(maxTotal);
  const phases = new Float32Array(maxTotal);
  const brightness = new Float32Array(maxTotal);

  const tmpPos = new THREE.Vector3();
  const tmpCol = new THREE.Color();
  let written = 0;

  // 1. Uniform spherical area sampling (pole-corrected via asin(2*u - 1)) over land mask.
  // Land covers ~29% of Earth -> cap attempts generously so we hit budget reliably.
  const maxAttempts = preset.landParticles * 5;
  for (let i = 0; i < maxAttempts && written < preset.landParticles; i++) {
    const u = rng() * 2 - 1;
    const lat = (Math.asin(u) * 180) / Math.PI;
    // Skip deep uninhabited Antarctic interior slightly to keep focus balanced
    if (lat < -62 && rng() < 0.72) continue;
    const lng = rng() * 360 - 180;
    if (!isLandPixel(pixels, lat, lng)) continue;

    // Slight radial sparkle variation for subtle volumetric depth
    const radius = GLOBE_VISUAL.radius + 0.004 + rng() * 0.004;
    latLngToVector3(lat, lng, radius, tmpPos);

    positions[written * 3] = tmpPos.x;
    positions[written * 3 + 1] = tmpPos.y;
    positions[written * 3 + 2] = tmpPos.z;

    // Color stratification: mostly burgundy/ruby, ~18% bright rose, ~6% warm champagne sparkles
    const roll = rng();
    if (roll > 0.965) {
      tmpCol.copy(ivory).lerp(champagne, rng() * 0.55);
      sizes[written] = 0.014 + rng() * 0.013;
      brightness[written] = 0.92 + rng() * 0.08;
    } else if (roll > 0.9) {
      tmpCol.copy(champagne).lerp(rubyLight, rng() * 0.35);
      sizes[written] = 0.011 + rng() * 0.01;
      brightness[written] = 0.78 + rng() * 0.22;
    } else if (roll > 0.68) {
      tmpCol.copy(rubyLight).lerp(rose, rng() * 0.45);
      sizes[written] = 0.0085 + rng() * 0.007;
      brightness[written] = 0.58 + rng() * 0.35;
    } else if (roll > 0.28) {
      tmpCol.copy(ruby).lerp(rubyLight, rng() * 0.35);
      sizes[written] = 0.007 + rng() * 0.006;
      brightness[written] = 0.38 + rng() * 0.35;
    } else {
      tmpCol.copy(deepBurgundy).lerp(ruby, rng() * 0.45);
      sizes[written] = 0.006 + rng() * 0.0045;
      brightness[written] = 0.22 + rng() * 0.28;
    }

    colors[written * 3] = tmpCol.r;
    colors[written * 3 + 1] = tmpCol.g;
    colors[written * 3 + 2] = tmpCol.b;
    phases[written] = rng();
    written++;
  }

  // 2. Extra bright micro-lights sprinkled along Natural Earth coastlines
  // for crisp silhouette legibility (inspired by the reference recording).
  const flattenedSegs: Array<[number, number, number, number]> = [];
  for (const line of coastMultiLines) {
    for (let i = 1; i < line.length; i++) {
      const [lng1, lat1] = line[i - 1];
      const [lng2, lat2] = line[i];
      if (Math.abs(lng2 - lng1) > 120) continue;
      flattenedSegs.push([lng1, lat1, lng2, lat2]);
    }
  }
  if (flattenedSegs.length > 0) {
    for (let i = 0; i < preset.coastParticles && written < maxTotal; i++) {
      const seg = flattenedSegs[Math.floor(rng() * flattenedSegs.length)];
      const t = rng();
      const lng = seg[0] + (seg[2] - seg[0]) * t + (rng() - 0.5) * 0.25;
      const lat = seg[1] + (seg[3] - seg[1]) * t + (rng() - 0.5) * 0.25;
      const r = GLOBE_VISUAL.radius + 0.006 + rng() * 0.003;
      latLngToVector3(lat, lng, r, tmpPos);
      positions[written * 3] = tmpPos.x;
      positions[written * 3 + 1] = tmpPos.y;
      positions[written * 3 + 2] = tmpPos.z;

      const goldMix = rng();
      if (goldMix > 0.72) {
        tmpCol.copy(champagne).lerp(ivory, rng() * 0.4);
      } else {
        tmpCol.copy(rubyLight).lerp(rose, rng() * 0.5);
      }
      colors[written * 3] = tmpCol.r;
      colors[written * 3 + 1] = tmpCol.g;
      colors[written * 3 + 2] = tmpCol.b;
      sizes[written] = 0.009 + rng() * 0.008;
      phases[written] = rng();
      brightness[written] = 0.65 + rng() * 0.35;
      written++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(positions.subarray(0, written * 3), 3),
  );
  geo.setAttribute(
    "aColor",
    new THREE.BufferAttribute(colors.subarray(0, written * 3), 3),
  );
  geo.setAttribute(
    "aSize",
    new THREE.BufferAttribute(sizes.subarray(0, written), 1),
  );
  geo.setAttribute(
    "aPhase",
    new THREE.BufferAttribute(phases.subarray(0, written), 1),
  );
  geo.setAttribute(
    "aBrightness",
    new THREE.BufferAttribute(brightness.subarray(0, written), 1),
  );
  return geo;
}

/**
 * Evenly distributed Fibonacci sphere outer shell of subtle micro-dots.
 */
function buildShellDotsGeometry(
  count: number,
  radius: number,
): THREE.BufferGeometry {
  const rng = createSeededRng(7331);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    positions[i * 3] = Math.cos(theta) * r * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * r * radius;
    phases[i] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  return geo;
}

/**
 * Subtle decorative orbital constellation surrounding the Earth (never confused with real weather).
 */
function buildOrbitalConstellation(count: number): {
  nodes: THREE.BufferGeometry;
  lines: THREE.BufferGeometry;
} {
  const rng = createSeededRng(9941);
  const pts: THREE.Vector3[] = [];
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const u = rng() * 2 - 1;
    const theta = rng() * Math.PI * 2;
    const rad = GLOBE_VISUAL.radius + 0.14 + rng() * 0.22;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const v = new THREE.Vector3(
      Math.cos(theta) * s * rad,
      u * rad,
      Math.sin(theta) * s * rad,
    );
    pts.push(v);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
  }

  const lineVerts: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (pts[i].distanceTo(pts[j]) < 0.62) {
        lineVerts.push(
          pts[i].x,
          pts[i].y,
          pts[i].z,
          pts[j].x,
          pts[j].y,
          pts[j].z,
        );
      }
    }
  }

  const nodes = new THREE.BufferGeometry();
  nodes.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const lines = new THREE.BufferGeometry();
  lines.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(lineVerts, 3),
  );
  return { nodes, lines };
}

function buildStarfieldGeometry(count: number): THREE.BufferGeometry {
  const rng = createSeededRng(424242);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const white = new THREE.Color("#F1F5FF");
  const warm = new THREE.Color("#FFE4AC");
  const rose = new THREE.Color("#FFD1DC");
  const col = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = rng() * 2 - 1;
    const theta = rng() * Math.PI * 2;
    const radius = 14 + rng() * 28;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    positions[i * 3] = Math.cos(theta) * s * radius;
    positions[i * 3 + 1] = u * radius;
    positions[i * 3 + 2] = Math.sin(theta) * s * radius;

    const cRoll = rng();
    if (cRoll > 0.8) col.copy(warm);
    else if (cRoll > 0.68) col.copy(rose);
    else col.copy(white);

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    sizes[i] = 0.8 + Math.pow(rng(), 2.6) * 2.5;
    phases[i] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  return geo;
}

export function createEarthAssetBundle(
  quality: QualityPreset,
): EarthAssetBundle {
  const topology = countries110m as unknown as WorldAtlasTopology;
  const { canvas, pixels } = buildLandMaskCanvas(topology);

  const landMaskTexture = new THREE.CanvasTexture(canvas);
  landMaskTexture.wrapS = THREE.RepeatWrapping;
  landMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
  landMaskTexture.minFilter = THREE.LinearFilter;
  landMaskTexture.magFilter = THREE.LinearFilter;
  landMaskTexture.needsUpdate = true;

  // Extract exterior coastlines separately from interior country borders
  const coastMesh = mesh(
    topology,
    topology.objects.countries,
    (a, b) => a === b,
  );
  const borderMesh = mesh(
    topology,
    topology.objects.countries,
    (a, b) => a !== b,
  );

  const coastLinesGeometry = buildLineGeometry(
    coastMesh.coordinates as MultiLineCoords,
    GLOBE_VISUAL.radius + 0.0055,
  );
  const borderLinesGeometry = buildLineGeometry(
    borderMesh.coordinates as MultiLineCoords,
    GLOBE_VISUAL.radius + 0.0045,
  );
  const landParticlesGeometry = buildLandParticlesGeometry(
    pixels,
    coastMesh.coordinates as MultiLineCoords,
    quality,
  );
  const shellDotsGeometry = buildShellDotsGeometry(
    QUALITY_PRESETS[quality].shellDots,
    GLOBE_VISUAL.shellRadius,
  );
  const orbital = buildOrbitalConstellation(
    QUALITY_PRESETS[quality].orbitalNodes,
  );
  const starfieldGeometry = buildStarfieldGeometry(
    QUALITY_PRESETS[quality].stars,
  );

  return {
    landMaskTexture,
    landParticlesGeometry,
    coastLinesGeometry,
    borderLinesGeometry,
    shellDotsGeometry,
    orbitalNodesGeometry: orbital.nodes,
    orbitalLinesGeometry: orbital.lines,
    starfieldGeometry,
    dispose: () => {
      landMaskTexture.dispose();
      landParticlesGeometry.dispose();
      coastLinesGeometry.dispose();
      borderLinesGeometry.dispose();
      shellDotsGeometry.dispose();
      orbital.nodes.dispose();
      orbital.lines.dispose();
      starfieldGeometry.dispose();
    },
  };
}
