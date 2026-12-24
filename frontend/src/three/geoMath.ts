import * as THREE from "three";

const DEG2RAD = Math.PI / 180;

/**
 * Canonical spherical coordinate projection for MerryMetrics.
 * Exact inverse of the Earth surface GLSL shader:
 *   lat = asin(n.y), lng = atan(-n.z, n.x)
 */
export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number,
  target: THREE.Vector3 = new THREE.Vector3(),
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lng + 180) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  target.set(
    -radius * sinPhi * Math.cos(theta),
    radius * Math.cos(phi),
    radius * sinPhi * Math.sin(theta),
  );
  return target;
}

/**
 * Convert a unit 3D direction back to (lat, lng) in degrees.
 */
export function vector3ToLatLng(vec: THREE.Vector3): {
  lat: number;
  lng: number;
} {
  const n = vec.clone().normalize();
  const lat = Math.asin(Math.max(-1, Math.min(1, n.y))) / DEG2RAD;
  const lng = Math.atan2(-n.z, n.x) / DEG2RAD;
  return { lat, lng };
}

/**
 * Deterministic fast PRNG (Mulberry32) so particle sampling is reproducible.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Compute great-circle arc points between two (lat, lng) coordinates using slerp.
 * Avoids passing through the Earth and gracefully handles the International Date Line.
 */
export function buildGreatCircleArcPoints(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
  baseRadius: number,
  segments = 64,
  altitudeBoost = 0.24,
): { positions: Float32Array; progress: Float32Array } {
  const start = latLngToVector3(latA, lngA, 1).normalize();
  const end = latLngToVector3(latB, lngB, 1).normalize();
  const dot = Math.max(-1, Math.min(1, start.dot(end)));
  const angle = Math.acos(dot);
  const peak = Math.min(altitudeBoost, Math.max(0.05, angle * 0.24));

  const positions = new Float32Array((segments + 1) * 3);
  const progress = new Float32Array(segments + 1);
  const tmp = new THREE.Vector3();

  // Handle nearly-antipodal points cleanly with an orthogonal helper axis.
  let sinAngle = Math.sin(angle);
  const useFallback = sinAngle < 1e-4;
  const ortho = new THREE.Vector3(0, 1, 0).cross(start);
  if (ortho.lengthSq() < 1e-4) ortho.set(1, 0, 0);
  ortho.normalize();
  if (useFallback) sinAngle = 1;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    progress[i] = t;
    if (angle < 1e-4) {
      tmp.copy(start);
    } else if (useFallback) {
      tmp
        .copy(start)
        .multiplyScalar(Math.cos(t * Math.PI))
        .addScaledVector(ortho, Math.sin(t * Math.PI))
        .normalize();
    } else {
      const a = Math.sin((1 - t) * angle) / sinAngle;
      const b = Math.sin(t * angle) / sinAngle;
      tmp
        .set(
          start.x * a + end.x * b,
          start.y * a + end.y * b,
          start.z * a + end.z * b,
        )
        .normalize();
    }
    const r = baseRadius + Math.sin(t * Math.PI) * peak;
    positions[i * 3] = tmp.x * r;
    positions[i * 3 + 1] = tmp.y * r;
    positions[i * 3 + 2] = tmp.z * r;
  }

  return { positions, progress };
}

/**
 * Shortest-path quaternion slerp between two camera direction vectors.
 */
export function slerpDirection(
  fromDir: THREE.Vector3,
  toDir: THREE.Vector3,
  t: number,
  out: THREE.Vector3 = new THREE.Vector3(),
): THREE.Vector3 {
  const a = fromDir.clone().normalize();
  const b = toDir.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(a, b);
  const qIdentity = new THREE.Quaternion();
  qIdentity.slerp(q, Math.max(0, Math.min(1, t)));
  return out.copy(a).applyQuaternion(qIdentity).normalize();
}

/**
 * Compute angular separation in degrees between two coordinates (used for regional density).
 */
export function angularDistanceDeg(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
): number {
  const a = latLngToVector3(latA, lngA, 1);
  const b = latLngToVector3(latB, lngB, 1);
  const dot = Math.max(-1, Math.min(1, a.dot(b)));
  return Math.acos(dot) / DEG2RAD;
}

/**
 * Shortest-arc smooth easing (cubic ease-in-out).
 */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
