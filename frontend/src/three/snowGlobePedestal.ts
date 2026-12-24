import * as THREE from "three";

/**
 * Handcrafted 3D Snow Globe pedestal & swirling inner snow motes.
 * Displayed during the opening Snow Globe Hero state; gracefully lowers
 * and fades out as the visitor clicks to zoom inside and explore the Earth.
 */
export interface SnowGlobePedestalBundle {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  innerSnow: THREE.Points;
  plaqueGroup: THREE.Group;
  setOpacity: (opacity: number) => void;
  update: (elapsed: number, dt: number, camDir: THREE.Vector3) => void;
  dispose: () => void;
}

function createCandyStripeTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Rich cozy cranberry base
    ctx.fillStyle = "#B83553";
    ctx.fillRect(0, 0, w, h);

    // Warm diagonal ivory candy stripes with delicate champagne edges
    const stripeCount = 16;
    const stripeW = w / stripeCount;
    ctx.save();
    for (let i = -stripeCount; i < stripeCount * 2; i++) {
      const x = i * stripeW;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW * 0.44, 0);
      ctx.lineTo(x + stripeW * 0.44 - h * 0.52, h);
      ctx.lineTo(x - h * 0.52, h);
      ctx.closePath();
      ctx.fillStyle = "#FFF1DA";
      ctx.fill();

      // Subtle warm gold pinstripe along stripe border
      ctx.strokeStyle = "rgba(246, 213, 142, 0.75)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();

    // Soft top & bottom curvature vignette so stripes look rounded and lacquered
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "rgba(22, 12, 26, 0.42)");
    grad.addColorStop(0.22, "rgba(255, 240, 220, 0.08)");
    grad.addColorStop(0.5, "rgba(255, 248, 232, 0.0)");
    grad.addColorStop(0.82, "rgba(28, 12, 28, 0.18)");
    grad.addColorStop(1.0, "rgba(18, 8, 24, 0.52)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createPlaqueTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Translucent brushed brass plaque with rounded border
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#7C3246");
    bg.addColorStop(1, "#4E1D2D");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 32);
    ctx.fill();

    ctx.strokeStyle = "#F6D58E";
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 246, 229, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(22, 22, w - 44, h - 44, 22);
    ctx.stroke();

    ctx.fillStyle = "#FFE8B8";
    ctx.font = "600 54px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MerryMetrics", w / 2, h / 2 - 14);

    ctx.fillStyle = "rgba(255, 246, 229, 0.85)";
    ctx.font = "500 22px system-ui, sans-serif";
    ctx.fillText("DEC 25 · WORLD GLOBE", w / 2, h / 2 + 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      10,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0.0, "rgba(246, 213, 142, 0.28)");
    grad.addColorStop(0.45, "rgba(22, 12, 34, 0.55)");
    grad.addColorStop(1.0, "rgba(22, 12, 34, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      1,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0.0, "rgba(255, 250, 240, 1.0)");
    grad.addColorStop(0.4, "rgba(244, 248, 255, 0.7)");
    grad.addColorStop(1.0, "rgba(244, 248, 255, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createSnowGlobePedestal(
  glassRadius: number,
): SnowGlobePedestalBundle {
  const group = new THREE.Group();
  const hitMeshes: THREE.Object3D[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];

  // Subtle lights strictly to give the lacquered base & gold rings cozy depth
  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x3b2444, 1.15);
  const key = new THREE.DirectionalLight(0xffe6bd, 1.55);
  key.position.set(-2.5, 2.2, 3.4);
  const rim = new THREE.DirectionalLight(0xd9b8e8, 0.65);
  rim.position.set(2.8, -0.6, -2.2);
  group.add(hemi, key, rim);

  // 1. Curved wooden candy-striped base (LatheGeometry)
  const stripeTex = createCandyStripeTexture();
  textures.push(stripeTex);
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.36),
    new THREE.Vector2(0.98, -1.36),
    new THREE.Vector2(1.01, -1.33),
    new THREE.Vector2(0.96, -1.24),
    new THREE.Vector2(0.84, -1.03),
    new THREE.Vector2(0.76, -0.89),
    new THREE.Vector2(0.74, -0.82),
    new THREE.Vector2(0.0, -0.82),
  ];
  const baseGeo = new THREE.LatheGeometry(profile, 64);
  const baseMat = new THREE.MeshStandardMaterial({
    map: stripeTex,
    roughness: 0.34,
    metalness: 0.08,
    transparent: true,
    opacity: 1,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.userData.isSnowGlobeHero = true;
  group.add(baseMesh);
  hitMeshes.push(baseMesh);
  geometries.push(baseGeo);
  materials.push(baseMat);

  // 2. Champagne-gold collar rings (top & bottom molding)
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F6D58E"),
    emissive: new THREE.Color("#5A3B12"),
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.72,
    transparent: true,
    opacity: 1,
  });
  materials.push(goldMat);

  const topCollarGeo = new THREE.TorusGeometry(0.755, 0.032, 20, 64);
  const topCollar = new THREE.Mesh(topCollarGeo, goldMat);
  topCollar.rotation.x = Math.PI / 2;
  topCollar.position.y = -0.84;
  group.add(topCollar);
  geometries.push(topCollarGeo);

  const bottomTrimGeo = new THREE.TorusGeometry(0.985, 0.03, 18, 64);
  const bottomTrim = new THREE.Mesh(bottomTrimGeo, goldMat);
  bottomTrim.rotation.x = Math.PI / 2;
  bottomTrim.position.y = -1.345;
  group.add(bottomTrim);
  geometries.push(bottomTrimGeo);

  // 3. Soft frosted snow cushion rim cradling the glass dome
  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F2F6FF"),
    emissive: new THREE.Color("#494A6E"),
    emissiveIntensity: 0.22,
    roughness: 0.85,
    metalness: 0.0,
    transparent: true,
    opacity: 0.96,
  });
  const snowRingGeo = new THREE.TorusGeometry(0.72, 0.048, 16, 64);
  const snowRing = new THREE.Mesh(snowRingGeo, snowMat);
  snowRing.rotation.x = Math.PI / 2;
  snowRing.position.y = -0.79;
  group.add(snowRing);
  geometries.push(snowRingGeo);
  materials.push(snowMat);

  // 4. Front nameplate plaque oriented gently toward camera horizontally
  const plaqueGroup = new THREE.Group();
  const plaqueTex = createPlaqueTexture();
  textures.push(plaqueTex);
  const plaqueGeo = new THREE.PlaneGeometry(0.66, 0.206);
  const plaqueMat = new THREE.MeshBasicMaterial({
    map: plaqueTex,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  });
  const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaqueMesh.position.set(0, -1.11, 0.905);
  plaqueMesh.rotation.x = -0.44; // Matches pedestal slope angle
  plaqueMesh.userData.isSnowGlobeHero = true;
  plaqueGroup.add(plaqueMesh);
  group.add(plaqueGroup);
  hitMeshes.push(plaqueMesh);
  geometries.push(plaqueGeo);
  materials.push(plaqueMat);

  // 5. Subtle floating twilight shadow / warm reflection disc underneath
  const shadowTex = createShadowDiscTexture();
  textures.push(shadowTex);
  const shadowGeo = new THREE.PlaneGeometry(2.6, 2.6);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = -1.44;
  group.add(shadowDisc);
  geometries.push(shadowGeo);
  materials.push(shadowMat);

  // 6. Invisible click sphere covering the entire snow globe glass during hero state
  const hitSphereGeo = new THREE.SphereGeometry(glassRadius + 0.04, 24, 16);
  const hitSphereMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitSphere = new THREE.Mesh(hitSphereGeo, hitSphereMat);
  hitSphere.userData.isSnowGlobeHero = true;
  group.add(hitSphere);
  hitMeshes.push(hitSphere);
  geometries.push(hitSphereGeo);
  materials.push(hitSphereMat);

  // 7. Swirling fairy-dust & snow flakes floating inside the glass dome
  const flakeCount = 280;
  const positions = new Float32Array(flakeCount * 3);
  const velocities = new Float32Array(flakeCount * 2); // speed, phase
  for (let i = 0; i < flakeCount; i++) {
    // Distribute inside hollow shell between planet surface (1.03) and glass inner wall (1.10)
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 1.01 + Math.random() * (glassRadius - 1.02);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    velocities[i * 2] = 0.04 + Math.random() * 0.08;
    velocities[i * 2 + 1] = Math.random() * Math.PI * 2;
  }
  const snowDotTex = createSnowDotTexture();
  textures.push(snowDotTex);
  const innerSnowGeo = new THREE.BufferGeometry();
  innerSnowGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3),
  );
  const innerSnowMat = new THREE.PointsMaterial({
    map: snowDotTex,
    color: new THREE.Color("#FFF6EB"),
    size: 0.032,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerSnow = new THREE.Points(innerSnowGeo, innerSnowMat);
  group.add(innerSnow);
  geometries.push(innerSnowGeo);
  materials.push(innerSnowMat);

  const setOpacity = (opacity: number): void => {
    const o = Math.max(0, Math.min(1, opacity));
    baseMat.opacity = o;
    goldMat.opacity = o;
    snowMat.opacity = o * 0.96;
    plaqueMat.opacity = o;
    shadowMat.opacity = o * 0.85;
    innerSnowMat.opacity = o * 0.82;
    group.visible = o > 0.01;
    // Slide down gently as it fades away
    group.position.y = -(1 - o) * 0.55;
  };

  const update = (elapsed: number, dt: number, camDir: THREE.Vector3): void => {
    if (!group.visible) return;
    // Keep front plaque always gently facing the visitor horizontally
    const yaw = Math.atan2(camDir.x, camDir.z);
    plaqueGroup.rotation.y = yaw;

    // Gentle snow globe swirl inside the glass dome
    innerSnow.rotation.y += dt * 0.06;
    const attr = innerSnowGeo.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < flakeCount; i++) {
      const idx = i * 3;
      const spd = velocities[i * 2];
      const phase = velocities[i * 2 + 1];
      arr[idx + 1] -= spd * dt;
      arr[idx] += Math.sin(elapsed * 0.7 + phase) * 0.018 * dt;
      // Keep flakes inside the spherical glass wall
      const x = arr[idx];
      const y = arr[idx + 1];
      const z = arr[idx + 2];
      if (y < -0.78 || x * x + y * y + z * z > glassRadius * glassRadius) {
        const theta = Math.random() * Math.PI * 2;
        const rad = 0.2 + Math.random() * 0.65;
        arr[idx] = Math.cos(theta) * rad;
        arr[idx + 1] = 0.85 + Math.random() * 0.2;
        arr[idx + 2] = Math.sin(theta) * rad;
      }
    }
    attr.needsUpdate = true;
  };

  const dispose = (): void => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    group,
    hitMeshes,
    innerSnow,
    plaqueGroup,
    setOpacity,
    update,
    dispose,
  };
}
