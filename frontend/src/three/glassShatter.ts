import * as THREE from "three";

/**
 * Playful crystalline glass crack overlay + exploding triangular shard system
 * for the Snow Globe shake-too-hard Easter egg. Zero extra geometries allocated
 * during animation frames; everything disposes cleanly on unmount.
 */
export interface GlassEffectsBundle {
  group: THREE.Group;
  setCrackLevel: (level: 0 | 1 | 2) => void;
  triggerShatter: () => void;
  reset: () => void;
  update: (dt: number) => void;
  isShattering: () => boolean;
  dispose: () => void;
}

interface ShardData {
  origin: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
}

function buildCrackLines(
  radius: number,
  seedOffset: number,
  branchCount: number,
): THREE.BufferGeometry {
  const verts: number[] = [];

  const pushArcPoint = (
    theta: number,
    phi: number,
    r: number,
    out: THREE.Vector3,
  ) => {
    out.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
  };

  // Start crack right near front-upper glass so the visitor spots it instantly
  const startTheta = Math.PI * 0.5 + (seedOffset - 0.5) * 0.45;
  const startPhi = 1.15 + (seedOffset % 2) * 0.22;

  for (let b = 0; b < branchCount; b++) {
    const angle =
      (b / branchCount) * Math.PI * 2 + seedOffset * 0.9 + (b % 2) * 0.2;
    let theta = startTheta;
    let phi = startPhi;
    const prev = new THREE.Vector3();
    const next = new THREE.Vector3();
    pushArcPoint(theta, phi, radius, prev);

    const segs = 4 + (b % 3);
    for (let s = 0; s < segs; s++) {
      const jitter = Math.sin((b * 13 + s * 7 + seedOffset) * 1.9) * 0.08;
      const stepLen = 0.095 + (s % 2) * 0.04;
      theta += Math.cos(angle + jitter) * stepLen;
      phi += Math.sin(angle + jitter) * stepLen * 0.85;
      phi = Math.max(0.28, Math.min(2.35, phi));
      pushArcPoint(theta, phi, radius, next);
      verts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
      // Slight parallel crystal glint offset so fracture lines stay unmistakable over starlight
      verts.push(
        prev.x + 0.005,
        prev.y + 0.003,
        prev.z + 0.004,
        next.x + 0.005,
        next.y + 0.003,
        next.z + 0.004,
      );

      // Fork a crisp tiny side splinter halfway out
      if (s === 2 && b % 2 === 0) {
        const fork = new THREE.Vector3();
        pushArcPoint(
          theta + Math.cos(angle + 0.65) * 0.11,
          Math.max(0.28, Math.min(2.35, phi + Math.sin(angle + 0.65) * 0.09)),
          radius,
          fork,
        );
        verts.push(next.x, next.y, next.z, fork.x, fork.y, fork.z);
      }

      prev.copy(next);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

export function createGlassEffects(glassRadius: number): GlassEffectsBundle {
  const group = new THREE.Group();

  // Level 1 delicate ice fracture lines
  const crack1Geo = buildCrackLines(glassRadius + 0.008, 0.2, 5);
  const crack1Mat = new THREE.LineBasicMaterial({
    color: new THREE.Color("#F4F8FF"),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const crack1 = new THREE.LineSegments(crack1Geo, crack1Mat);
  crack1.visible = false;
  group.add(crack1);

  // Level 2 wider spiderweb fracture lines
  const crack2Geo = buildCrackLines(glassRadius + 0.01, 1.4, 9);
  const crack2Mat = new THREE.LineBasicMaterial({
    color: new THREE.Color("#FFFFFF"),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const crack2 = new THREE.LineSegments(crack2Geo, crack2Mat);
  crack2.visible = false;
  group.add(crack2);

  // Crystal triangular shatter shards (reused InstancedMesh!)
  const shardCount = 46;
  const shardShape = new THREE.BufferGeometry();
  const tri = new Float32Array([
    0.0, 0.085, 0.0, -0.068, -0.055, 0.0, 0.072, -0.042, 0.0,
  ]);
  shardShape.setAttribute("position", new THREE.BufferAttribute(tri, 3));
  shardShape.computeVertexNormals();

  const shardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#E2EEFF"),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shardMesh = new THREE.InstancedMesh(shardShape, shardMat, shardCount);
  shardMesh.visible = false;
  shardMesh.frustumCulled = false;
  group.add(shardMesh);

  const shards: ShardData[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < shardCount; i++) {
    const u = (i + 0.5) / shardCount;
    const theta = i * 2.39996; // Golden angle distribution over sphere
    const phi = Math.acos(1 - 2 * u * 0.82); // Cover upper dome mostly
    const origin = new THREE.Vector3(
      glassRadius * Math.sin(phi) * Math.cos(theta),
      glassRadius * Math.cos(phi),
      glassRadius * Math.sin(phi) * Math.sin(theta),
    );
    shards.push({
      origin,
      pos: origin.clone(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      scale: 0.8 + Math.random() * 1.15,
    });
  }

  let shattering = false;
  let shatterElapsed = 0;
  const shatterDuration = 1.45;

  const setCrackLevel = (level: 0 | 1 | 2): void => {
    crack1.visible = level >= 1 && !shattering;
    crack2.visible = level >= 2 && !shattering;
  };

  const triggerShatter = (): void => {
    shattering = true;
    shatterElapsed = 0;
    crack1.visible = false;
    crack2.visible = false;
    shardMesh.visible = true;
    shardMat.opacity = 0.88;

    for (const s of shards) {
      s.pos.copy(s.origin);
      const radial = s.origin.clone().normalize();
      const speed = 1.5 + Math.random() * 2.2;
      s.vel.copy(radial).multiplyScalar(speed);
      s.vel.y += 0.65 + Math.random() * 0.7;
      s.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      s.rotVel.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
      );
    }
  };

  const reset = (): void => {
    shattering = false;
    shatterElapsed = 0;
    crack1.visible = false;
    crack2.visible = false;
    shardMesh.visible = false;
  };

  const update = (dt: number): void => {
    if (!shattering) return;
    shatterElapsed += dt;
    const t = Math.min(1, shatterElapsed / shatterDuration);

    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      s.vel.y -= 3.6 * dt; // Gentle playful gravity
      s.pos.addScaledVector(s.vel, dt);
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;

      dummy.position.copy(s.pos);
      dummy.rotation.copy(s.rot);
      dummy.scale.setScalar(s.scale * (1 - t * 0.55));
      dummy.updateMatrix();
      shardMesh.setMatrixAt(i, dummy.matrix);
    }
    shardMesh.instanceMatrix.needsUpdate = true;
    shardMat.opacity = (1 - t) * (1 - t) * 0.88;

    if (t >= 1) {
      shattering = false;
      shardMesh.visible = false;
    }
  };

  const dispose = (): void => {
    crack1Geo.dispose();
    crack1Mat.dispose();
    crack2Geo.dispose();
    crack2Mat.dispose();
    shardShape.dispose();
    shardMat.dispose();
  };

  return {
    group,
    setCrackLevel,
    triggerShatter,
    reset,
    update,
    isShattering: () => shattering,
    dispose,
  };
}
