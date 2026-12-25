import * as THREE from "three";

/**
 * Cheerful handcrafted 3D Snow Globe pedestal & miniature rim ornaments.
 * Vivid candy-cane red & crisp white striped base, glossy red trim collars,
 * fluffy snow cushion, tiny clay pine trees, wrapped gifts, candy cane, and
 * swirling inner snowflakes. Fades smoothly away as the visitor enters the globe.
 */
export interface SnowGlobePedestalBundle {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  innerSnow: THREE.Points;
  plaqueGroup: THREE.Group;
  setOpacity: (opacity: number) => void;
  addSnowImpulse: (ix: number, iy: number, swirl: number) => void;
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
    // Crisp joyful cherry-red base
    ctx.fillStyle = "#E6334A";
    ctx.fillRect(0, 0, w, h);

    // Bold pure-white candy-cane diagonal stripes
    const stripeCount = 18;
    const stripeW = w / stripeCount;
    for (let i = -stripeCount; i < stripeCount * 2; i++) {
      const x = i * stripeW;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW * 0.48, 0);
      ctx.lineTo(x + stripeW * 0.48 - h * 0.56, h);
      ctx.lineTo(x - h * 0.56, h);
      ctx.closePath();
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    }

    // Light glossy top-to-bottom shading so cylinder feels cute & toy-like
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "rgba(255, 255, 255, 0.22)");
    grad.addColorStop(0.28, "rgba(255, 255, 255, 0.0)");
    grad.addColorStop(0.84, "rgba(48, 12, 32, 0.08)");
    grad.addColorStop(1.0, "rgba(48, 12, 32, 0.24)");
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

function createRibbonBannerTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 112;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    // Cute bright cherry-red ribbon label with crisp white text
    const bg = ctx.createLinearGradient(0, 10, 0, h - 10);
    bg.addColorStop(0, "#EE3B52");
    bg.addColorStop(1, "#D1263E");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 18);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 40px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MerryMetrics 2026", w / 2, h / 2 + 2);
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
      14,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0.0, "rgba(42, 32, 92, 0.34)");
    grad.addColorStop(0.55, "rgba(48, 34, 96, 0.14)");
    grad.addColorStop(1.0, "rgba(48, 34, 96, 0.0)");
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
    grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.42, "rgba(244, 248, 255, 0.78)");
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

  // Bright, soft studio lighting strictly for the toy snow-globe pedestal & mini props
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8d82d4, 1.35);
  const key = new THREE.DirectionalLight(0xfff6eb, 1.55);
  key.position.set(-2.4, 2.8, 3.8);
  const fill = new THREE.DirectionalLight(0xcddbff, 0.75);
  fill.position.set(2.8, 0.6, -2.0);
  group.add(hemi, key, fill);

  // 1. Bright candy-cane striped pedestal base (tapered glossy drum)
  const stripeTex = createCandyStripeTexture();
  textures.push(stripeTex);
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.36),
    new THREE.Vector2(1.04, -1.36),
    new THREE.Vector2(1.07, -1.32),
    new THREE.Vector2(1.02, -1.24),
    new THREE.Vector2(0.89, -1.0),
    new THREE.Vector2(0.82, -0.84),
    new THREE.Vector2(0.79, -0.78),
    new THREE.Vector2(0.0, -0.78),
  ];
  const baseGeo = new THREE.LatheGeometry(profile, 64);
  const baseMat = new THREE.MeshStandardMaterial({
    map: stripeTex,
    roughness: 0.28,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.userData.isSnowGlobeHero = true;
  group.add(baseMesh);
  hitMeshes.push(baseMesh);
  geometries.push(baseGeo);
  materials.push(baseMat);

  // 2. Glossy cherry-red top & bottom molding rings (matches Little.Christmas base)
  const redRimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#E6334A"),
    roughness: 0.24,
    metalness: 0.08,
    transparent: true,
    opacity: 1,
  });
  materials.push(redRimMat);

  const topCollarGeo = new THREE.TorusGeometry(0.81, 0.036, 20, 64);
  const topCollar = new THREE.Mesh(topCollarGeo, redRimMat);
  topCollar.rotation.x = Math.PI / 2;
  topCollar.position.y = -0.8;
  group.add(topCollar);
  geometries.push(topCollarGeo);

  const bottomTrimGeo = new THREE.TorusGeometry(1.045, 0.034, 18, 64);
  const bottomTrim = new THREE.Mesh(bottomTrimGeo, redRimMat);
  bottomTrim.rotation.x = Math.PI / 2;
  bottomTrim.position.y = -1.345;
  group.add(bottomTrim);
  geometries.push(bottomTrimGeo);

  // Subtle crisp white inner ring lip between red collar and snow floor
  const whiteLipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#FFFFFF"),
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.98,
  });
  materials.push(whiteLipMat);
  const whiteLipGeo = new THREE.TorusGeometry(0.77, 0.032, 16, 64);
  const whiteLip = new THREE.Mesh(whiteLipGeo, whiteLipMat);
  whiteLip.rotation.x = Math.PI / 2;
  whiteLip.position.y = -0.765;
  group.add(whiteLip);
  geometries.push(whiteLipGeo);

  // 3. Soft pillowy snow floor cradling the bottom of the glass dome
  const snowFloorGeo = new THREE.CylinderGeometry(0.765, 0.78, 0.06, 48);
  const snowFloor = new THREE.Mesh(snowFloorGeo, whiteLipMat);
  snowFloor.position.y = -0.785;
  group.add(snowFloor);
  geometries.push(snowFloorGeo);

  // 4. Tiny cute clay pine trees & wrapped gifts tucked on the snow rim!
  const pineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#2D9A68"),
    roughness: 0.65,
    transparent: true,
    opacity: 1,
  });
  const pineLightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#3CB378"),
    roughness: 0.62,
    transparent: true,
    opacity: 1,
  });
  const giftGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F6C95E"),
    roughness: 0.35,
    metalness: 0.15,
    transparent: true,
    opacity: 1,
  });
  const giftRedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#E6334A"),
    roughness: 0.35,
    transparent: true,
    opacity: 1,
  });
  materials.push(pineMat, pineLightMat, giftGoldMat, giftRedMat);

  const treeConeGeo1 = new THREE.ConeGeometry(0.08, 0.18, 12);
  const treeConeGeo2 = new THREE.ConeGeometry(0.058, 0.14, 12);
  const trunkGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.06, 8);
  const giftGeo = new THREE.BoxGeometry(0.075, 0.068, 0.075);
  const ribbonGeo = new THREE.BoxGeometry(0.082, 0.072, 0.016);
  const ribbonGeo2 = new THREE.BoxGeometry(0.016, 0.072, 0.082);
  geometries.push(
    treeConeGeo1,
    treeConeGeo2,
    trunkGeo,
    giftGeo,
    ribbonGeo,
    ribbonGeo2,
  );

  // Place cute miniature props neatly on the front snow collar (always facing camera)
  const plaqueGroup = new THREE.Group();
  const makeMiniTree = (x: number, y: number, z: number, scale: number) => {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, giftGoldMat);
    trunk.position.y = 0.03;
    const c1 = new THREE.Mesh(treeConeGeo1, pineMat);
    c1.position.y = 0.12;
    const c2 = new THREE.Mesh(treeConeGeo2, pineLightMat);
    c2.position.y = 0.21;
    t.add(trunk, c1, c2);
    t.position.set(x, y, z);
    t.scale.setScalar(scale);
    plaqueGroup.add(t);
  };
  makeMiniTree(-0.56, -0.76, 0.44, 0.95);
  makeMiniTree(-0.44, -0.76, 0.56, 0.72);
  makeMiniTree(0.55, -0.76, 0.45, 0.92);

  // Two cute tiny wrapped gifts right on the snowy lip
  const gift1 = new THREE.Group();
  gift1.add(
    new THREE.Mesh(giftGeo, giftRedMat),
    new THREE.Mesh(ribbonGeo, giftGoldMat),
    new THREE.Mesh(ribbonGeo2, giftGoldMat),
  );
  gift1.position.set(0.42, -0.725, 0.58);
  gift1.rotation.y = 0.35;
  plaqueGroup.add(gift1);

  const gift2 = new THREE.Group();
  gift2.add(
    new THREE.Mesh(giftGeo, giftGoldMat),
    new THREE.Mesh(ribbonGeo, giftRedMat),
    new THREE.Mesh(ribbonGeo2, giftRedMat),
  );
  gift2.scale.setScalar(0.76);
  gift2.position.set(-0.34, -0.735, 0.63);
  gift2.rotation.y = -0.28;
  plaqueGroup.add(gift2);

  // 5. Cheerful cherry-red ribbon front banner
  const bannerTex = createRibbonBannerTexture();
  textures.push(bannerTex);
  const bannerGeo = new THREE.PlaneGeometry(0.84, 0.184);
  const bannerMat = new THREE.MeshBasicMaterial({
    map: bannerTex,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  });
  const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
  bannerMesh.position.set(0, -1.09, 0.955);
  bannerMesh.rotation.x = -0.44;
  bannerMesh.userData.isSnowGlobeHero = true;
  plaqueGroup.add(bannerMesh);
  group.add(plaqueGroup);
  hitMeshes.push(bannerMesh);
  geometries.push(bannerGeo);
  materials.push(bannerMat);

  // 6. Soft ambient floating shadow underneath the red pedestal
  const shadowTex = createShadowDiscTexture();
  textures.push(shadowTex);
  const shadowGeo = new THREE.PlaneGeometry(2.7, 2.7);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = -1.42;
  group.add(shadowDisc);
  geometries.push(shadowGeo);
  materials.push(shadowMat);

  // 7. Invisible click sphere covering the entire snow globe glass during hero state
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

  // 8. Bright crisp swirling snowflakes inside the glass dome
  const flakeCount = 340;
  const positions = new Float32Array(flakeCount * 3);
  const velocities = new Float32Array(flakeCount * 2);
  for (let i = 0; i < flakeCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 1.01 + Math.random() * (glassRadius - 1.015);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    velocities[i * 2] = 0.05 + Math.random() * 0.09;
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
    color: new THREE.Color("#FFFFFF"),
    size: 0.038,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerSnow = new THREE.Points(innerSnowGeo, innerSnowMat);
  group.add(innerSnow);
  geometries.push(innerSnowGeo);
  materials.push(innerSnowMat);

  // Per-flake inertia velocity vectors for authentic shake-swirl physics
  const flakeVelX = new Float32Array(flakeCount);
  const flakeVelY = new Float32Array(flakeCount);
  const flakeVelZ = new Float32Array(flakeCount);
  let swirlEnergy = 0;

  const addSnowImpulse = (ix: number, iy: number, swirl: number): void => {
    swirlEnergy = Math.min(4.5, swirlEnergy + swirl);
    for (let i = 0; i < flakeCount; i++) {
      const jitter = 0.65 + (i % 7) * 0.1;
      flakeVelX[i] +=
        -ix * 0.62 * jitter + (Math.random() - 0.5) * swirl * 0.72;
      flakeVelY[i] +=
        Math.abs(iy) * 0.36 * jitter +
        swirl * (0.48 + (i % 5) * 0.13) +
        (Math.random() - 0.35) * swirl * 0.5;
      flakeVelZ[i] += (Math.random() - 0.5) * swirl * 0.9;
    }
  };

  const setOpacity = (opacity: number): void => {
    const o = Math.max(0, Math.min(1, opacity));
    baseMat.opacity = o;
    redRimMat.opacity = o;
    whiteLipMat.opacity = o * 0.98;
    pineMat.opacity = o;
    pineLightMat.opacity = o;
    giftGoldMat.opacity = o;
    giftRedMat.opacity = o;
    bannerMat.opacity = o;
    shadowMat.opacity = o * 0.72;
    innerSnowMat.opacity = o * 0.92;
    group.visible = o > 0.01;
    group.position.y = -(1 - o) * 0.55;
  };

  const update = (elapsed: number, dt: number, camDir: THREE.Vector3): void => {
    if (!group.visible) return;
    const yaw = Math.atan2(camDir.x, camDir.z);
    plaqueGroup.rotation.y = yaw;

    // Snow swirls faster while shaken, then gently settles like a real snow globe
    swirlEnergy *= Math.exp(-dt * 1.15);
    innerSnow.rotation.y += dt * (0.07 + swirlEnergy * 0.65);
    const attr = innerSnowGeo.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const drag = Math.exp(-dt * 1.55);
    const maxR = glassRadius - 0.04;
    const maxRSq = maxR * maxR;

    for (let i = 0; i < flakeCount; i++) {
      const idx = i * 3;
      const spd = velocities[i * 2];
      const phase = velocities[i * 2 + 1];

      flakeVelX[i] *= drag;
      flakeVelY[i] *= drag;
      flakeVelZ[i] *= drag;

      arr[idx] +=
        (flakeVelX[i] + Math.sin(elapsed * 0.75 + phase) * 0.025) * dt;
      arr[idx + 1] += (flakeVelY[i] - spd) * dt;
      arr[idx + 2] += flakeVelZ[i] * dt;

      const x = arr[idx];
      const y = arr[idx + 1];
      const z = arr[idx + 2];
      const dSq = x * x + y * y + z * z;
      if (dSq > maxRSq) {
        const inv = (maxR - 0.02) / Math.sqrt(dSq);
        arr[idx] *= inv;
        arr[idx + 1] *= inv;
        arr[idx + 2] *= inv;
        flakeVelX[i] *= -0.35;
        flakeVelY[i] *= -0.35;
        flakeVelZ[i] *= -0.35;
      } else if (y < -0.74) {
        const theta = Math.random() * Math.PI * 2;
        const rad = 0.18 + Math.random() * 0.65;
        arr[idx] = Math.cos(theta) * rad;
        arr[idx + 1] = 0.86 + Math.random() * 0.18;
        arr[idx + 2] = Math.sin(theta) * rad;
        flakeVelY[i] = 0;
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
    addSnowImpulse,
    update,
    dispose,
  };
}
