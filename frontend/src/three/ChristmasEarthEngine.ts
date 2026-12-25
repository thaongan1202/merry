import * as THREE from "three";
import {
  CELEBRATION_VISUAL,
  DECORATIVE_SANTA_ROUTE,
  GLOBE_VISUAL,
  MARKER_VISUAL,
  PALETTE,
  QUALITY_PRESETS,
  type QualityPreset,
} from "../config/visualConfig";
import { buildCountryLabels, type CountryLabelPoint } from "./countryLabels";
import { createEarthAssetBundle, type EarthAssetBundle } from "./earthAssets";
import {
  buildGreatCircleArcPoints,
  easeInOutCubic,
  latLngToVector3,
  slerpDirection,
} from "./geoMath";
import { createGlassEffects, type GlassEffectsBundle } from "./glassShatter";
import {
  createSnowGlobePedestal,
  type SnowGlobePedestalBundle,
} from "./snowGlobePedestal";
import {
  ARC_FRAGMENT,
  ARC_VERTEX,
  ATMOSPHERE_FRAGMENT,
  ATMOSPHERE_VERTEX,
  COLUMN_FRAGMENT,
  COLUMN_VERTEX,
  EARTH_SURFACE_FRAGMENT,
  EARTH_SURFACE_VERTEX,
  LAND_PARTICLES_FRAGMENT,
  LAND_PARTICLES_VERTEX,
  SHELL_DOTS_FRAGMENT,
  SHELL_DOTS_VERTEX,
  SNOW_GLOBE_GLASS_FRAGMENT,
  SNOW_GLOBE_GLASS_VERTEX,
  STARFIELD_FRAGMENT,
  STARFIELD_VERTEX,
} from "./shaders";

export interface EngineCityMarker {
  city_id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  color: string;
  size: number;
  isSelected: boolean;
  isCelebrating: boolean;
  isSnowing: boolean;
  columnValue?: number | null; // Optional real metric for regional 3D column
  columnColor?: string;
  columnLabel?: string;
  tooltipPrimary: string;
  tooltipSecondary: string;
}

export interface EngineArc {
  id: string;
  latA: number;
  lngA: number;
  latB: number;
  lngB: number;
  color: string;
  pulseColor: string;
  opacity: number;
  speed: number;
  altitudeBoost?: number;
}

export interface HoveredMarkerScreen {
  marker: EngineCityMarker;
  x: number;
  y: number;
}

interface CelebrationInstance {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  burst: THREE.Points;
  burstMat: THREE.PointsMaterial;
  velocities: Float32Array;
  startedAt: number;
}

interface ShootingStar {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  progress: number;
  speed: number;
  length: number;
}

export interface EngineCallbacks {
  onSelectCity: (cityId: string) => void;
  onHoverCity: (info: HoveredMarkerScreen | null) => void;
  onEnterSnowGlobe?: () => void;
  onShakeSnowGlobe?: (nextCrackLevel: 0 | 1 | 2 | 3) => void;
  onShatterSnowGlobe?: () => void;
  onFpsSample?: (fps: number) => void;
}

export class ChristmasEarthEngine {
  private container: HTMLElement;
  private labelCanvas: HTMLCanvasElement;
  private labelCtx: CanvasRenderingContext2D | null;
  private countryLabels: CountryLabelPoint[];
  private showCountryLabels = true;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private globeGroup: THREE.Group;
  private orbitalGroup: THREE.Group;
  private markersGroup: THREE.Group;
  private arcsGroup: THREE.Group;
  private celebrationsGroup: THREE.Group;
  private columnsMesh: THREE.InstancedMesh | null = null;
  private columnBaseRingMesh: THREE.InstancedMesh | null = null;
  private assets: EarthAssetBundle;

  private surfaceMat: THREE.ShaderMaterial;
  private particleMat: THREE.ShaderMaterial;
  private shellMat: THREE.ShaderMaterial;
  private glassMat: THREE.ShaderMaterial;
  private atmoMat: THREE.ShaderMaterial;
  private coastMat: THREE.LineBasicMaterial;
  private borderMat: THREE.LineBasicMaterial;
  private starMat: THREE.ShaderMaterial;
  private orbitalNodeMat: THREE.PointsMaterial;
  private orbitalLineMat: THREE.LineBasicMaterial;
  private columnMat: THREE.ShaderMaterial;
  private pedestal: SnowGlobePedestalBundle;
  private glassEffects: GlassEffectsBundle;
  private glassMesh: THREE.Mesh;
  private snowGlobeHero = false;
  private pedestalOpacity = 0;
  private lookAtY = 0;
  private targetLookAtY = 0;

  // Interactive Snow Globe Shake physics (zero React rerenders per frame!)
  private shakePos = new THREE.Vector2(0, 0);
  private shakeVel = new THREE.Vector2(0, 0);
  private shakeOffsetWorld = new THREE.Vector3(0, 0, 0);
  private shakeBurstTimer = 0;
  private shakeEnergy = 0;
  private shakeCooldownUntil = 0;
  private shakeDragDirX = 0;
  private crackLevel: 0 | 1 | 2 = 0;
  private isShakingGlobe = false;
  private camRightTmp = new THREE.Vector3();
  private camUpTmp = new THREE.Vector3();

  private markerMeshes: THREE.Mesh[] = [];
  private markerSprites: THREE.Sprite[] = [];
  private markerRingSelected: THREE.Mesh[] = [];
  private glowTexture: THREE.CanvasTexture;
  private markerData: EngineCityMarker[] = [];
  private celebrationList: CelebrationInstance[] = [];
  private shootingStar: ShootingStar | null = null;
  private nextShootingStarAt = 0;

  private callbacks: EngineCallbacks;
  private quality: QualityPreset;
  private reducedMotion: boolean;
  private autoRotate = true;
  private showShootingStars = true;
  private showSantaRoute = false;
  private revealProgress = 1.0;
  private revealTarget = 1.0;
  private showRegionalColumns = false;

  // Spherical camera state (camera looks at origin; smooth damping)
  private camDir = new THREE.Vector3();
  private targetDir = new THREE.Vector3();
  private camDistance: number = GLOBE_VISUAL.cameraDefaultDistance;
  private targetDistance: number = GLOBE_VISUAL.cameraDefaultDistance;

  // Active one-shot fly-to animation
  private flyAnim: {
    startDir: THREE.Vector3;
    endDir: THREE.Vector3;
    startDist: number;
    endDist: number;
    startTime: number;
    durationMs: number;
  } | null = null;

  // Pointer interaction state
  private isDragging = false;
  private dragMoved = false;
  private lastPointer = { x: 0, y: 0 };
  private pointerDownPos = { x: 0, y: 0 };
  private pointerNdc = new THREE.Vector2(-99, -99);
  private raycaster = new THREE.Raycaster();
  private hoveredCityId: string | null = null;

  // Loop management
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsed = 0;
  private fpsFrames = 0;
  private fpsWindowStart = 0;
  private isTabHidden = false;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private activeArcs: EngineArc[] = [];
  private santaArcGroup: THREE.Group | null = null;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    options: {
      quality: QualityPreset;
      reducedMotion: boolean;
      autoRotate?: boolean;
      revealInitially?: boolean;
      snowGlobeHero?: boolean;
    },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = options.quality;
    this.reducedMotion = options.reducedMotion;
    this.autoRotate = options.autoRotate ?? !options.reducedMotion;
    this.snowGlobeHero = Boolean(options.snowGlobeHero);
    this.pedestalOpacity = this.snowGlobeHero ? 1.0 : 0.0;
    this.lookAtY = this.snowGlobeHero ? -0.24 : 0.0;
    this.targetLookAtY = this.lookAtY;
    this.revealProgress =
      options.revealInitially && !options.reducedMotion ? 0.08 : 1.0;
    this.revealTarget = 1.0;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio || 1,
        QUALITY_PRESETS[this.quality].maxDpr,
      ),
    );
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "none";
    container.appendChild(this.renderer.domElement);

    // Lightweight 2D overlay canvas for zero-React-rerender country name labels
    this.labelCanvas = document.createElement("canvas");
    this.labelCanvas.style.position = "absolute";
    this.labelCanvas.style.inset = "0";
    this.labelCanvas.style.width = "100%";
    this.labelCanvas.style.height = "100%";
    this.labelCanvas.style.pointerEvents = "none";
    this.labelCanvas.setAttribute("aria-hidden", "true");
    container.appendChild(this.labelCanvas);
    this.labelCtx = this.labelCanvas.getContext("2d");
    this.countryLabels = buildCountryLabels(GLOBE_VISUAL.radius + 0.01);

    // Scene & Camera
    this.scene = new THREE.Scene();
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(
      GLOBE_VISUAL.cameraFov,
      w / h,
      0.1,
      100,
    );
    this.renderer.setSize(w, h, false);
    this.syncLabelCanvasSize(w, h);

    // Aspect-aware default framing so mobile portrait fits the full Earth cleanly
    const aspectScale = this.computeAspectScale(w / h);
    this.camDistance = this.snowGlobeHero
      ? this.computeHeroDistance(w / h)
      : GLOBE_VISUAL.cameraDefaultDistance * aspectScale;
    this.targetDistance = this.camDistance;

    // Default initial orientation overlooking Europe / Africa / Middle East / Asia corridor
    latLngToVector3(
      GLOBE_VISUAL.defaultLat,
      GLOBE_VISUAL.defaultLng,
      1,
      this.camDir,
    );
    this.targetDir.copy(this.camDir);
    this.camera.position.copy(this.camDir).multiplyScalar(this.camDistance);
    this.camera.lookAt(0, this.lookAtY, 0);

    // Pre-generate silky radial starlight sprite texture (zero chunky donuts!)
    this.glowTexture = this.createGlowSpriteTexture();

    // Groups
    this.globeGroup = new THREE.Group();
    this.orbitalGroup = new THREE.Group();
    this.markersGroup = new THREE.Group();
    this.arcsGroup = new THREE.Group();
    this.celebrationsGroup = new THREE.Group();

    this.scene.add(this.globeGroup);
    this.globeGroup.add(this.markersGroup);
    this.globeGroup.add(this.arcsGroup);
    this.globeGroup.add(this.celebrationsGroup);
    this.scene.add(this.orbitalGroup);

    // Natural Earth geometry & mask assets
    this.assets = createEarthAssetBundle(this.quality);

    // 1. Starfield
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERTEX,
      fragmentShader: STARFIELD_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uOpacity: { value: 0.9 },
      },
    });
    const stars = new THREE.Points(this.assets.starfieldGeometry, this.starMat);
    this.scene.add(stars);

    // 2. Earth core surface sphere
    const sphereGeo = new THREE.SphereGeometry(GLOBE_VISUAL.radius, 72, 48);
    this.surfaceMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_SURFACE_VERTEX,
      fragmentShader: EARTH_SURFACE_FRAGMENT,
      uniforms: {
        uLandMask: { value: this.assets.landMaskTexture },
        uOceanColor: { value: new THREE.Color(GLOBE_VISUAL.oceanColor) },
        uLandColor: { value: new THREE.Color(GLOBE_VISUAL.landTintColor) },
        uDeepShadow: { value: new THREE.Color(GLOBE_VISUAL.deepShadowColor) },
        uRimRuby: { value: new THREE.Color(GLOBE_VISUAL.rubyLightColor) },
        uRimGold: { value: new THREE.Color(GLOBE_VISUAL.rimGoldColor) },
        uLightDir: { value: new THREE.Vector3(0.9, 0.55, 0.6).normalize() },
        uTime: { value: 0 },
        uReveal: { value: this.revealProgress },
      },
    });
    const earthMesh = new THREE.Mesh(sphereGeo, this.surfaceMat);
    this.globeGroup.add(earthMesh);

    // 3. Coastlines & country borders
    this.coastMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(GLOBE_VISUAL.coastLineColor),
      transparent: true,
      opacity: GLOBE_VISUAL.coastOpacityBase,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.borderMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(GLOBE_VISUAL.borderLineColor),
      transparent: true,
      opacity: GLOBE_VISUAL.borderOpacityBase,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.globeGroup.add(
      new THREE.LineSegments(this.assets.coastLinesGeometry, this.coastMat),
    );
    this.globeGroup.add(
      new THREE.LineSegments(this.assets.borderLinesGeometry, this.borderMat),
    );

    // 4. Geographically accurate land particle cloud
    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: LAND_PARTICLES_VERTEX,
      fragmentShader: LAND_PARTICLES_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uReveal: { value: this.revealProgress },
        uOpacityScale: { value: 1.15 },
        uZoomFactor: { value: 0.35 },
      },
    });
    const landPoints = new THREE.Points(
      this.assets.landParticlesGeometry,
      this.particleMat,
    );
    this.globeGroup.add(landPoints);

    // 5. Outer dotted spherical atmospheric rim shell (signature reference technique)
    this.shellMat = new THREE.ShaderMaterial({
      vertexShader: SHELL_DOTS_VERTEX,
      fragmentShader: SHELL_DOTS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uReveal: { value: this.revealProgress },
        uRubyColor: { value: new THREE.Color(GLOBE_VISUAL.atmosphereColor) },
        uGoldColor: { value: new THREE.Color(PALETTE.champagne) },
      },
    });
    const shellDots = new THREE.Points(
      this.assets.shellDotsGeometry,
      this.shellMat,
    );
    this.globeGroup.add(shellDots);

    // 6. Translucent crystal snow-globe glass dome (soft pearly rim + upper-left highlight arc)
    const glassGeo = new THREE.SphereGeometry(GLOBE_VISUAL.glassRadius, 64, 48);
    this.glassMat = new THREE.ShaderMaterial({
      vertexShader: SNOW_GLOBE_GLASS_VERTEX,
      fragmentShader: SNOW_GLOBE_GLASS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uReveal: { value: this.revealProgress },
        uHeroGloss: { value: this.snowGlobeHero ? 1.0 : 0.0 },
      },
    });
    this.glassMesh = new THREE.Mesh(glassGeo, this.glassMat);
    this.globeGroup.add(this.glassMesh);

    // 7. Soft BackSide Fresnel atmospheric halo (moonlight-pearl & warm champagne mist)
    const haloGeo = new THREE.SphereGeometry(GLOBE_VISUAL.haloRadius, 48, 32);
    this.atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColorRuby: { value: new THREE.Color(GLOBE_VISUAL.atmosphereColor) },
        uColorGold: { value: new THREE.Color(PALETTE.champagneLight) },
        uIntensity: { value: GLOBE_VISUAL.atmosphereIntensity },
        uReveal: { value: this.revealProgress },
      },
    });
    this.globeGroup.add(new THREE.Mesh(haloGeo, this.atmoMat));

    // 8. Subtle orbital constellation nodes & lines (soft lavender-gold)
    this.orbitalNodeMat = new THREE.PointsMaterial({
      color: new THREE.Color(PALETTE.champagneLight),
      size: 0.014,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.orbitalLineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color("#C9C0E8"),
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.orbitalGroup.add(
      new THREE.Points(this.assets.orbitalNodesGeometry, this.orbitalNodeMat),
    );
    this.orbitalGroup.add(
      new THREE.LineSegments(
        this.assets.orbitalLinesGeometry,
        this.orbitalLineMat,
      ),
    );

    // 8. Column shader material (reused across regional updates)
    this.columnMat = new THREE.ShaderMaterial({
      vertexShader: COLUMN_VERTEX,
      fragmentShader: COLUMN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0.92 },
      },
    });

    // 9. Handcrafted 3D Snow Globe pedestal + inner floating snow motes
    this.pedestal = createSnowGlobePedestal(GLOBE_VISUAL.glassRadius);
    this.pedestal.setOpacity(this.pedestalOpacity);
    this.scene.add(this.pedestal.group);

    // 10. Crystalline glass crack overlay + exploding shatter shards
    this.glassEffects = createGlassEffects(GLOBE_VISUAL.glassRadius);
    this.scene.add(this.glassEffects.group);

    // Event bindings
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.scheduleNextShootingStar();

    // Start loop
    this.lastFrameTime = performance.now();
    this.fpsWindowStart = this.lastFrameTime;
    this.loop(this.lastFrameTime);
  }

  public setReveal(progress: number): void {
    this.revealTarget = Math.max(0.05, Math.min(1, progress));
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled && !this.reducedMotion;
  }

  public setShowCountryLabels(enabled: boolean): void {
    this.showCountryLabels = enabled;
    if (!enabled && this.labelCtx) {
      this.labelCtx.clearRect(
        0,
        0,
        this.container.clientWidth,
        this.container.clientHeight,
      );
    }
  }

  private syncLabelCanvasSize(w: number, h: number): void {
    if (!this.labelCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.labelCanvas.width = Math.max(1, Math.floor(w * dpr));
    this.labelCanvas.height = Math.max(1, Math.floor(h * dpr));
    this.labelCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private renderCountryLabels(zoomNorm: number): void {
    const ctx = this.labelCtx;
    if (!ctx) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    ctx.clearRect(0, 0, w, h);
    if (
      !this.showCountryLabels ||
      this.revealProgress < 0.72 ||
      this.snowGlobeHero ||
      this.pedestalOpacity > 0.35
    )
      return;

    const fadeReveal = Math.min(1, (this.revealProgress - 0.72) / 0.28);
    const fontSize = zoomNorm > 0.5 ? 10.5 : 9.5;
    ctx.font = `500 ${fontSize}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Simple greedy screen-space bounding boxes so ZERO labels ever overlap
    const placed: Array<[number, number, number, number]> = [];
    const camNorm = this.camDir;
    const projected = new THREE.Vector3();

    for (const label of this.countryLabels) {
      if (zoomNorm < label.minZoomNorm) continue;
      const facing = label.normal.dot(camNorm);
      // Fade cleanly near horizon limb
      if (facing < 0.22) continue;

      projected.copy(label.position).project(this.camera);
      if (projected.z > 1) continue;
      const sx = (projected.x * 0.5 + 0.5) * w;
      const sy = (-projected.y * 0.5 + 0.5) * h;
      if (sx < 36 || sx > w - 36 || sy < 68 || sy > h - 68) continue;

      const text = label.name.toUpperCase();
      const tw = ctx.measureText(text).width + text.length * 1.4;
      const th = fontSize + 6;
      const x0 = sx - tw * 0.5 - 4;
      const x1 = sx + tw * 0.5 + 4;
      const y0 = sy - th * 0.5 - 2;
      const y1 = sy + th * 0.5 + 2;

      let collides = false;
      for (const [px0, py0, px1, py1] of placed) {
        if (x0 < px1 && x1 > px0 && y0 < py1 && y1 > py0) {
          collides = true;
          break;
        }
      }
      if (collides) continue;
      placed.push([x0, y0, x1, y1]);

      const horizonAlpha = Math.min(1, (facing - 0.22) / 0.45);
      const alpha = (0.46 + 0.26 * zoomNorm) * horizonAlpha * fadeReveal;
      // Soft twilight halo outline for instant readability over fairy lights
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = `rgba(18, 20, 44, ${alpha * 0.92})`;
      ctx.strokeText(text, sx, sy);
      ctx.fillStyle = `rgba(255, 248, 232, ${alpha})`;
      ctx.fillText(text, sx, sy);
    }
  }

  public setShowShootingStars(enabled: boolean): void {
    this.showShootingStars = enabled && !this.reducedMotion;
    if (!enabled && this.shootingStar) {
      this.scene.remove(this.shootingStar.line);
      this.shootingStar.line.geometry.dispose();
      this.shootingStar.mat.dispose();
      this.shootingStar = null;
    }
  }

  public setShowSantaRoute(enabled: boolean): void {
    this.showSantaRoute = enabled;
    this.rebuildSantaRoute();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.autoRotate = false;
      this.revealProgress = 1;
      this.revealTarget = 1;
    }
  }

  public setMarkers(
    markers: EngineCityMarker[],
    showRegionalColumns: boolean,
  ): void {
    this.markerData = markers;
    this.showRegionalColumns = showRegionalColumns;
    this.rebuildMarkers();
    this.rebuildRegionalColumns();
  }

  public setArcs(arcs: EngineArc[]): void {
    this.activeArcs = arcs;
    this.rebuildArcs();
  }

  public focusLatLng(
    lat: number,
    lng: number,
    distance: number = GLOBE_VISUAL.cameraFocusDistance,
    lngOffset: number = GLOBE_VISUAL.selectedOffsetLng,
  ): void {
    const startDir = this.camDir.clone().normalize();
    const endDir = latLngToVector3(lat, lng + lngOffset, 1).normalize();
    if (this.reducedMotion) {
      this.flyAnim = null;
      this.camDir.copy(endDir);
      this.targetDir.copy(endDir);
      this.camDistance = distance;
      this.targetDistance = distance;
      return;
    }
    this.flyAnim = {
      startDir,
      endDir,
      startDist: this.camDistance,
      endDist: Math.max(
        GLOBE_VISUAL.cameraMinDistance,
        Math.min(GLOBE_VISUAL.cameraMaxDistance, distance),
      ),
      startTime: performance.now(),
      durationMs: GLOBE_VISUAL.cameraTransitionMs,
    };
  }

  public zoomBy(delta: number): void {
    this.flyAnim = null;
    this.targetDistance = Math.max(
      GLOBE_VISUAL.cameraMinDistance,
      Math.min(GLOBE_VISUAL.cameraMaxDistance, this.targetDistance + delta),
    );
  }

  private computeAspectScale(aspect: number): number {
    if (aspect < 0.85) {
      return Math.min(2.25, Math.max(1.0, 0.92 / Math.max(0.38, aspect)));
    }
    return 1.0;
  }

  private computeHeroDistance(aspect: number): number {
    if (aspect < 0.85) {
      return 5.0 * Math.min(1.58, Math.max(1.0, 0.82 / Math.max(0.42, aspect)));
    }
    return 5.4;
  }

  public setSnowGlobeHero(enabled: boolean): void {
    if (this.snowGlobeHero === enabled) return;
    this.snowGlobeHero = enabled;
    this.targetLookAtY = enabled ? -0.24 : 0.0;
    const startDir = this.camDir.clone().normalize();
    const endDist = enabled
      ? this.computeHeroDistance(this.camera.aspect)
      : GLOBE_VISUAL.cameraDefaultDistance *
        this.computeAspectScale(this.camera.aspect);

    const endDir = enabled
      ? latLngToVector3(14, GLOBE_VISUAL.defaultLng, 1).normalize()
      : latLngToVector3(
          GLOBE_VISUAL.defaultLat,
          GLOBE_VISUAL.defaultLng,
          1,
        ).normalize();

    if (enabled) {
      this.autoRotate = !this.reducedMotion;
      // Reassemble a fresh pristine snow globe when returning to hero
      this.crackLevel = 0;
      this.shakeEnergy = 0;
      this.shakePos.set(0, 0);
      this.shakeVel.set(0, 0);
      this.glassMesh.visible = true;
      this.glassEffects.reset();
    } else {
      this.shakePos.set(0, 0);
      this.shakeVel.set(0, 0);
      this.shakeBurstTimer = 0;
    }

    if (this.reducedMotion) {
      this.flyAnim = null;
      this.pedestalOpacity = enabled ? 1.0 : 0.0;
      this.pedestal.setOpacity(this.pedestalOpacity);
      this.lookAtY = this.targetLookAtY;
      this.camDir.copy(endDir);
      this.targetDir.copy(endDir);
      this.camDistance = endDist;
      this.targetDistance = endDist;
      return;
    }

    this.flyAnim = {
      startDir,
      endDir,
      startDist: this.camDistance,
      endDist,
      startTime: performance.now(),
      durationMs: enabled ? 1100 : 1280,
    };
  }

  private createGlowSpriteTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.14, "rgba(255, 252, 245, 0.95)");
    grad.addColorStop(0.26, "rgba(255, 255, 255, 0.42)");
    grad.addColorStop(0.55, "rgba(255, 255, 255, 0.11)");
    grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  public resetView(): void {
    const aspectScale = this.computeAspectScale(this.camera.aspect);
    this.focusLatLng(
      GLOBE_VISUAL.defaultLat,
      GLOBE_VISUAL.defaultLng,
      GLOBE_VISUAL.cameraDefaultDistance * aspectScale,
      0,
    );
  }

  public triggerCelebration(lat: number, lng: number): void {
    const group = new THREE.Group();
    const pos = latLngToVector3(lat, lng, GLOBE_VISUAL.radius + 0.012);
    group.position.copy(pos);
    const normal = pos.clone().normalize();
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

    // Expanding champagne ring
    const ringGeo = new THREE.RingGeometry(0.015, 0.023, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.champagneLight),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    // Localized champagne particle burst
    const count = this.reducedMotion
      ? 12
      : CELEBRATION_VISUAL.burstParticleCount;
    const bPos = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 0.04 + Math.random() * 0.11;
      velocities[i * 3] = Math.cos(angle) * spd;
      velocities[i * 3 + 1] = Math.sin(angle) * spd;
      velocities[i * 3 + 2] = 0.03 + Math.random() * 0.09;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
    const burstMat = new THREE.PointsMaterial({
      color: new THREE.Color(PALETTE.champagneLight),
      size: 0.024,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const burst = new THREE.Points(bGeo, burstMat);
    group.add(burst);

    this.celebrationsGroup.add(group);
    this.celebrationList.push({
      group,
      ring,
      ringMat,
      burst,
      burstMat,
      velocities,
      startedAt: performance.now(),
    });
  }

  private rebuildMarkers(): void {
    // Clean up existing marker meshes & sprites
    for (const m of this.markerMeshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      this.markersGroup.remove(m);
    }
    for (const s of this.markerSprites) {
      s.material.dispose();
      this.markersGroup.remove(s);
    }
    for (const r of this.markerRingSelected) {
      r.geometry.dispose();
      (r.material as THREE.Material).dispose();
      this.markersGroup.remove(r);
    }
    this.markerMeshes = [];
    this.markerSprites = [];
    this.markerRingSelected = [];

    const hitGeo = new THREE.SphereGeometry(0.032, 10, 8);
    const hitMatShared = new THREE.MeshBasicMaterial({
      visible: false,
    });
    const selectedRingGeo = new THREE.RingGeometry(0.022, 0.0245, 36);
    const upZ = new THREE.Vector3(0, 0, 1);

    for (const data of this.markerData) {
      const pos = latLngToVector3(
        data.lat,
        data.lng,
        GLOBE_VISUAL.radius + MARKER_VISUAL.surfaceOffset,
      );
      const normal = pos.clone().normalize();

      // Invisible generous raycast hit target (easier hover/tap on mobile & desktop)
      const hitMesh = new THREE.Mesh(hitGeo.clone(), hitMatShared.clone());
      hitMesh.position.copy(pos);
      hitMesh.userData = { city_id: data.city_id };
      this.markersGroup.add(hitMesh);
      this.markerMeshes.push(hitMesh);

      // Silky radial starlight glow sprite (no chunky rings!)
      const spriteMat = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: new THREE.Color(data.color),
        transparent: true,
        opacity: data.isSelected ? 1.0 : 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.copy(pos);
      sprite.scale.setScalar(data.size);
      sprite.userData = {
        phase: (data.lat * 13.7 + data.lng * 7.3) % 6.283,
        baseScale: data.size,
        pulse: data.isSelected || data.isCelebrating || data.isSnowing,
        isCelebrating: data.isCelebrating,
      };
      this.markersGroup.add(sprite);
      this.markerSprites.push(sprite);

      // Razor-thin champagne halo ONLY for selected or celebrating cities
      if (data.isSelected || data.isCelebrating) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(
            data.isCelebrating ? PALETTE.champagneLight : PALETTE.warmIvory,
          ),
          transparent: true,
          opacity: data.isSelected ? 0.72 : 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const ring = new THREE.Mesh(selectedRingGeo.clone(), ringMat);
        ring.position.copy(pos);
        ring.quaternion.setFromUnitVectors(upZ, normal);
        ring.userData = {
          city_id: data.city_id,
          phase: (data.lat * 7.1 + data.lng * 5.3) % 6.283,
        };
        this.markersGroup.add(ring);
        this.markerRingSelected.push(ring);
      }
    }

    hitGeo.dispose();
    hitMatShared.dispose();
    selectedRingGeo.dispose();
  }

  private rebuildRegionalColumns(): void {
    if (this.columnsMesh) {
      this.columnsMesh.geometry.dispose();
      this.globeGroup.remove(this.columnsMesh);
      this.columnsMesh = null;
    }
    if (this.columnBaseRingMesh) {
      this.columnBaseRingMesh.geometry.dispose();
      (this.columnBaseRingMesh.material as THREE.Material).dispose();
      this.globeGroup.remove(this.columnBaseRingMesh);
      this.columnBaseRingMesh = null;
    }
    if (!this.showRegionalColumns) return;

    const entries = this.markerData.filter(
      (m) => m.columnValue !== null && m.columnValue !== undefined,
    );
    if (entries.length === 0) return;

    const maxAbs = Math.max(
      1,
      ...entries.map((e) => Math.abs(e.columnValue ?? 0)),
    );

    const cylGeo = new THREE.BoxGeometry(0.0085, 1, 0.0085);
    const mesh = new THREE.InstancedMesh(
      cylGeo,
      this.columnMat,
      entries.length,
    );
    const ringGeo = new THREE.RingGeometry(0.007, 0.0105, 18);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PALETTE.champagne),
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const baseRings = new THREE.InstancedMesh(ringGeo, ringMat, entries.length);

    const dummy = new THREE.Object3D();
    const ringDummy = new THREE.Object3D();
    const upY = new THREE.Vector3(0, 1, 0);
    const upZ = new THREE.Vector3(0, 0, 1);
    const col = new THREE.Color();

    entries.forEach((entry, idx) => {
      const val = entry.columnValue ?? 0;
      const norm = Math.max(0.08, Math.abs(val) / maxAbs);
      const height = 0.04 + norm * 0.28;
      const basePos = latLngToVector3(
        entry.lat,
        entry.lng,
        GLOBE_VISUAL.radius + 0.006,
      );
      const normal = basePos.clone().normalize();
      const center = basePos.clone().addScaledVector(normal, height * 0.5);

      dummy.position.copy(center);
      dummy.quaternion.setFromUnitVectors(upY, normal);
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      col.set(entry.columnColor ?? entry.color);
      mesh.setColorAt(idx, col);

      ringDummy.position.copy(basePos);
      ringDummy.quaternion.setFromUnitVectors(upZ, normal);
      ringDummy.updateMatrix();
      baseRings.setMatrixAt(idx, ringDummy.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    baseRings.instanceMatrix.needsUpdate = true;

    this.columnsMesh = mesh;
    this.columnBaseRingMesh = baseRings;
    this.globeGroup.add(mesh);
    this.globeGroup.add(baseRings);
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mat = child.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
      group.remove(child);
    }
  }

  private rebuildArcs(): void {
    this.clearGroup(this.arcsGroup);
    for (const arc of this.activeArcs) {
      const { positions, progress } = buildGreatCircleArcPoints(
        arc.latA,
        arc.lngA,
        arc.latB,
        arc.lngB,
        GLOBE_VISUAL.radius + 0.006,
        72,
        arc.altitudeBoost ?? 0.24,
      );
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aProgress", new THREE.BufferAttribute(progress, 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: ARC_VERTEX,
        fragmentShader: ARC_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: this.elapsed },
          uSpeed: { value: arc.speed },
          uOpacity: { value: arc.opacity },
          uColor: { value: new THREE.Color(arc.color) },
          uPulseColor: { value: new THREE.Color(arc.pulseColor) },
        },
      });
      this.arcsGroup.add(new THREE.Line(geo, mat));
    }
  }

  private rebuildSantaRoute(): void {
    if (this.santaArcGroup) {
      this.clearGroup(this.santaArcGroup);
      this.globeGroup.remove(this.santaArcGroup);
      this.santaArcGroup = null;
    }
    if (!this.showSantaRoute) return;

    const group = new THREE.Group();
    for (let i = 1; i < DECORATIVE_SANTA_ROUTE.length; i++) {
      const [latA, lngA] = DECORATIVE_SANTA_ROUTE[i - 1];
      const [latB, lngB] = DECORATIVE_SANTA_ROUTE[i];
      const { positions, progress } = buildGreatCircleArcPoints(
        latA,
        lngA,
        latB,
        lngB,
        GLOBE_VISUAL.radius + 0.01,
        44,
        0.16,
      );
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aProgress", new THREE.BufferAttribute(progress, 1));
      const mat = new THREE.ShaderMaterial({
        vertexShader: ARC_VERTEX,
        fragmentShader: ARC_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: this.elapsed - i * 0.4 },
          uSpeed: { value: 0.24 },
          uOpacity: { value: 0.62 },
          uColor: { value: new THREE.Color(PALETTE.champagne) },
          uPulseColor: { value: new THREE.Color(PALETTE.warmIvory) },
        },
      });
      group.add(new THREE.Line(geo, mat));
    }
    this.santaArcGroup = group;
    this.globeGroup.add(group);
  }

  private scheduleNextShootingStar(): void {
    this.nextShootingStarAt = performance.now() + 9000 + Math.random() * 14000;
  }

  private spawnShootingStar(): void {
    const startAngle = Math.random() * Math.PI * 2;
    const origin = new THREE.Vector3(
      Math.cos(startAngle) * 6.5,
      2.2 + Math.random() * 2.5,
      -5.0 - Math.random() * 4.0,
    );
    const dir = new THREE.Vector3(
      -0.8 + Math.random() * 0.4,
      -0.45 - Math.random() * 0.25,
      0.1,
    ).normalize();
    const length = 1.4;
    const geo = new THREE.BufferGeometry().setFromPoints([
      origin.clone(),
      origin.clone().addScaledVector(dir, length),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(PALETTE.warmIvory),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.shootingStar = {
      line,
      mat,
      origin,
      dir,
      progress: 0,
      speed: 1.5,
      length,
    };
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.syncLabelCanvasSize(w, h);
    if (!this.flyAnim) {
      if (this.snowGlobeHero) {
        this.targetDistance = this.computeHeroDistance(w / h);
      } else {
        const targetScale = this.computeAspectScale(w / h);
        this.targetDistance = Math.max(
          GLOBE_VISUAL.cameraMinDistance,
          Math.min(
            GLOBE_VISUAL.cameraMaxDistance * 1.4,
            GLOBE_VISUAL.cameraDefaultDistance * targetScale,
          ),
        );
      }
    }
  }

  public triggerShake(heavy = false): void {
    if (!this.snowGlobeHero) return;
    this.pedestal.addSnowImpulse(
      (Math.random() - 0.5) * 2.2,
      1.6,
      heavy ? 3.2 : 2.2,
    );
    if (!this.reducedMotion) {
      this.shakeBurstTimer = 0.62;
      this.shakeVel.x += (Math.random() > 0.5 ? 1 : -1) * (heavy ? 5.2 : 3.6);
      this.shakeVel.y += heavy ? 2.4 : 1.5;
    }
    this.commitShakeStep();
  }

  private commitShakeStep(): void {
    const now = performance.now();
    if (now < this.shakeCooldownUntil) return;
    this.shakeCooldownUntil = now + 520;
    this.shakeEnergy = 0;

    // Escalate gently: Shake 1 & 2 = surprise discovery, Shake 3 = crack 1,
    // Shake 4 = crack 2, Shake 5 = glass shatter Easter egg -> Explore!
    this.shakeCount += 1;
    if (this.shakeCount >= 5) {
      this.shakeCount = 0;
      this.crackLevel = 0;
      this.glassMesh.visible = false;
      this.glassEffects.triggerShatter();
      this.callbacks.onShakeSnowGlobe?.(3);
      this.callbacks.onShatterSnowGlobe?.();
      return;
    }
    if (this.shakeCount === 3) {
      this.crackLevel = 1;
      this.glassEffects.setCrackLevel(1);
    } else if (this.shakeCount === 4) {
      this.crackLevel = 2;
      this.glassEffects.setCrackLevel(2);
    }
    this.callbacks.onShakeSnowGlobe?.(this.crackLevel);
  }

  private shakeCount = 0;

  private handlePointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragMoved = false;
    this.isShakingGlobe = false;
    this.shakeDragDirX = 0;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.flyAnim = null; // User interaction immediately interrupts fly-to
    if (this.snowGlobeHero) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const heroHits = this.raycaster.intersectObjects(
        this.pedestal.hitMeshes,
        false,
      );
      if (heroHits.length > 0) {
        this.isShakingGlobe = true;
      }
    }
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      if (
        Math.hypot(
          e.clientX - this.pointerDownPos.x,
          e.clientY - this.pointerDownPos.y,
        ) > 6
      ) {
        this.dragMoved = true;
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };

      // Physically lift, tilt & shake the entire Snow Globe in Hero mode!
      if (this.snowGlobeHero && this.isShakingGlobe) {
        this.shakePos.x = Math.max(
          -0.55,
          Math.min(0.55, this.shakePos.x + dx * 0.0045),
        );
        this.shakePos.y = Math.max(
          -0.28,
          Math.min(0.45, this.shakePos.y - dy * 0.0042),
        );
        this.shakeVel.x = dx * 0.06;
        this.shakeVel.y = -dy * 0.06;
        const speed = Math.hypot(dx, dy);
        this.pedestal.addSnowImpulse(
          dx * 0.032,
          -dy * 0.032,
          Math.min(0.65, speed * 0.015),
        );
        const dirSign = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
        const reversed =
          dirSign !== 0 &&
          this.shakeDragDirX !== 0 &&
          dirSign !== this.shakeDragDirX;
        if (dirSign !== 0) this.shakeDragDirX = dirSign;
        if (reversed) this.shakeEnergy += 0.48;
        else this.shakeEnergy += speed * 0.0048;

        if (this.shakeEnergy >= 1.0) {
          this.commitShakeStep();
        }
        this.renderer.domElement.style.cursor = "grabbing";
        return;
      }

      const sensitivity =
        0.0042 * (this.camDistance / GLOBE_VISUAL.cameraDefaultDistance);
      const spherical = new THREE.Spherical().setFromVector3(this.targetDir);
      spherical.theta -= dx * sensitivity;
      spherical.phi = Math.max(
        0.18,
        Math.min(Math.PI - 0.18, spherical.phi - dy * sensitivity),
      );
      this.targetDir.setFromSpherical(spherical).normalize();
      this.autoRotate = false;
      this.renderer.domElement.style.cursor = "grabbing";
      return;
    }

    this.updateHoverRaycast(rect);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.isShakingGlobe = false;
    this.renderer.domElement.releasePointerCapture?.(e.pointerId);
    this.renderer.domElement.style.cursor = this.hoveredCityId
      ? "pointer"
      : "grab";

    if (!this.dragMoved) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (this.snowGlobeHero) {
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const heroHits = this.raycaster.intersectObjects(
          this.pedestal.hitMeshes,
          false,
        );
        if (heroHits.length > 0) {
          this.callbacks.onEnterSnowGlobe?.();
        }
        return;
      }
      const hit = this.pickCityMarker();
      if (hit) {
        this.callbacks.onSelectCity(hit.city_id);
      }
    }
  };

  private handlePointerLeave = (): void => {
    if (!this.isDragging) {
      this.hoveredCityId = null;
      this.callbacks.onHoverCity(null);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.flyAnim = null;
    this.zoomBy(e.deltaY * 0.0018);
  };

  private handleVisibility = (): void => {
    this.isTabHidden = document.hidden;
    if (!this.isTabHidden) {
      this.lastFrameTime = performance.now();
    }
  };

  private pickCityMarker(): EngineCityMarker | null {
    if (this.markerMeshes.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.markerMeshes, false);
    if (hits.length === 0) return null;

    const camNorm = this.camera.position.clone().normalize();
    for (const hit of hits) {
      const meshNormal = hit.object.position.clone().normalize();
      // Back-face occlusion check: ignore markers behind the Earth horizon
      if (meshNormal.dot(camNorm) < 0.08) continue;
      const cid = hit.object.userData?.city_id as string | undefined;
      if (cid) {
        return this.markerData.find((m) => m.city_id === cid) ?? null;
      }
    }
    return null;
  }

  private updateHoverRaycast(rect: DOMRect): void {
    if (this.snowGlobeHero) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const heroHits = this.raycaster.intersectObjects(
        this.pedestal.hitMeshes,
        false,
      );
      this.renderer.domElement.style.cursor =
        heroHits.length > 0 ? "pointer" : "grab";
      if (this.hoveredCityId !== null) {
        this.hoveredCityId = null;
        this.callbacks.onHoverCity(null);
      }
      return;
    }
    const marker = this.pickCityMarker();
    if (!marker) {
      if (this.hoveredCityId !== null) {
        this.hoveredCityId = null;
        this.renderer.domElement.style.cursor = "grab";
        this.callbacks.onHoverCity(null);
      }
      return;
    }
    this.hoveredCityId = marker.city_id;
    this.renderer.domElement.style.cursor = "pointer";
    const worldPos = latLngToVector3(
      marker.lat,
      marker.lng,
      GLOBE_VISUAL.radius + MARKER_VISUAL.surfaceOffset,
    );
    worldPos.project(this.camera);
    const x = (worldPos.x * 0.5 + 0.5) * rect.width;
    const y = (-worldPos.y * 0.5 + 0.5) * rect.height;
    this.callbacks.onHoverCity({ marker, x, y });
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", this.handlePointerDown);
    dom.addEventListener("pointermove", this.handlePointerMove);
    dom.addEventListener("pointerup", this.handlePointerUp);
    dom.addEventListener("pointerleave", this.handlePointerLeave);
    dom.addEventListener("wheel", this.handleWheel, { passive: false });
    document.addEventListener("visibilitychange", this.handleVisibility);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);
    if (this.isTabHidden) return;

    const dt = Math.min(
      0.05,
      Math.max(0.001, (now - this.lastFrameTime) / 1000),
    );
    this.lastFrameTime = now;
    this.elapsed += dt;

    // Optional dev FPS sampling
    this.fpsFrames++;
    if (now - this.fpsWindowStart >= 1000) {
      this.callbacks.onFpsSample?.(this.fpsFrames);
      this.fpsFrames = 0;
      this.fpsWindowStart = now;
    }

    // Smooth intro reveal interpolation
    this.revealProgress +=
      (this.revealTarget - this.revealProgress) * Math.min(1, dt * 2.4);

    // Camera animation or gentle orbit
    if (this.flyAnim) {
      const tRaw = (now - this.flyAnim.startTime) / this.flyAnim.durationMs;
      const t = easeInOutCubic(Math.min(1, Math.max(0, tRaw)));
      slerpDirection(
        this.flyAnim.startDir,
        this.flyAnim.endDir,
        t,
        this.camDir,
      );
      this.targetDir.copy(this.camDir);
      this.camDistance =
        this.flyAnim.startDist +
        (this.flyAnim.endDist - this.flyAnim.startDist) * t;
      this.targetDistance = this.camDistance;
      if (tRaw >= 1) this.flyAnim = null;
    } else {
      if (this.autoRotate && !this.isDragging) {
        const spherical = new THREE.Spherical().setFromVector3(this.targetDir);
        spherical.theta += GLOBE_VISUAL.autoRotateSpeed * dt;
        this.targetDir.setFromSpherical(spherical).normalize();
      }
      const damp = Math.min(1, dt * 7.5);
      this.camDir.lerp(this.targetDir, damp).normalize();
      this.camDistance += (this.targetDistance - this.camDistance) * damp;
    }

    // Smoothly fade pedestal, glass gloss & spring-damped shake physics
    const pedTarget = this.snowGlobeHero ? 1.0 : 0.0;
    this.pedestalOpacity +=
      (pedTarget - this.pedestalOpacity) * Math.min(1, dt * 3.4);

    if (this.shakeBurstTimer > 0) {
      this.shakeBurstTimer = Math.max(0, this.shakeBurstTimer - dt);
      const env = this.shakeBurstTimer / 0.62;
      const wobble = Math.sin(this.elapsed * 34.0) * env * 0.22;
      this.shakePos.x = wobble;
      this.shakePos.y = Math.abs(Math.sin(this.elapsed * 18.0)) * env * 0.1;
    } else if (!this.isShakingGlobe) {
      // Silky harmonic spring back to rest center
      const stiffness = 115;
      const damping = 12.5;
      this.shakeVel.x +=
        (-stiffness * this.shakePos.x - damping * this.shakeVel.x) * dt;
      this.shakeVel.y +=
        (-stiffness * this.shakePos.y - damping * this.shakeVel.y) * dt;
      this.shakePos.x += this.shakeVel.x * dt;
      this.shakePos.y += this.shakeVel.y * dt;
      if (
        Math.abs(this.shakePos.x) < 0.0008 &&
        Math.abs(this.shakePos.y) < 0.0008 &&
        this.shakeVel.lengthSq() < 0.0001
      ) {
        this.shakePos.set(0, 0);
        this.shakeVel.set(0, 0);
      }
    }

    this.lookAtY += (this.targetLookAtY - this.lookAtY) * Math.min(1, dt * 3.8);
    this.camera.position.copy(this.camDir).multiplyScalar(this.camDistance);
    this.camera.lookAt(0, this.lookAtY, 0);

    // Apply physical shake translation + playful tilt cleanly in camera plane
    this.camera.getWorldDirection(this.camRightTmp);
    this.camUpTmp.set(0, 1, 0);
    this.camRightTmp.cross(this.camUpTmp).normalize();
    this.shakeOffsetWorld
      .copy(this.camRightTmp)
      .multiplyScalar(this.shakePos.x)
      .addScaledVector(this.camUpTmp, this.shakePos.y);

    const tiltZ = -this.shakePos.x * 0.34;
    const tiltX = this.shakePos.y * 0.18;

    this.globeGroup.position.copy(this.shakeOffsetWorld);
    this.globeGroup.rotation.z = tiltZ;
    this.globeGroup.rotation.x = tiltX;

    this.pedestal.setOpacity(this.pedestalOpacity);
    this.pedestal.group.position.x = this.shakeOffsetWorld.x;
    this.pedestal.group.position.z = this.shakeOffsetWorld.z;
    this.pedestal.group.position.y =
      -(1 - this.pedestalOpacity) * 0.55 + this.shakeOffsetWorld.y;
    this.pedestal.group.rotation.z = tiltZ;
    this.pedestal.group.rotation.x = tiltX;
    this.pedestal.update(this.elapsed, dt, this.camDir);

    this.glassEffects.group.position.copy(this.shakeOffsetWorld);
    this.glassEffects.group.rotation.z = tiltZ;
    this.glassEffects.group.rotation.x = tiltX;
    this.glassEffects.update(dt);

    // Restore smooth glass dome once shatter finishes if ever re-entering
    if (
      !this.glassEffects.isShattering() &&
      !this.snowGlobeHero &&
      !this.glassMesh.visible
    ) {
      this.glassMesh.visible = true;
    }

    this.glassMat.uniforms.uHeroGloss.value = this.pedestalOpacity;

    // Zoom-linked border clarity
    const zoomNorm = Math.max(
      0,
      Math.min(
        1,
        (GLOBE_VISUAL.cameraMaxDistance - this.camDistance) /
          (GLOBE_VISUAL.cameraMaxDistance - GLOBE_VISUAL.cameraMinDistance),
      ),
    );
    this.borderMat.opacity =
      GLOBE_VISUAL.borderOpacityBase +
      (GLOBE_VISUAL.borderOpacityClose - GLOBE_VISUAL.borderOpacityBase) *
        zoomNorm;
    this.coastMat.opacity =
      GLOBE_VISUAL.coastOpacityBase +
      (GLOBE_VISUAL.coastOpacityClose - GLOBE_VISUAL.coastOpacityBase) *
        zoomNorm;

    // Update shader uniforms
    this.surfaceMat.uniforms.uTime.value = this.elapsed;
    this.surfaceMat.uniforms.uReveal.value = this.revealProgress;
    this.particleMat.uniforms.uTime.value = this.elapsed;
    this.particleMat.uniforms.uReveal.value = this.revealProgress;
    this.particleMat.uniforms.uZoomFactor.value = zoomNorm;
    this.shellMat.uniforms.uTime.value = this.elapsed;
    this.shellMat.uniforms.uReveal.value = this.revealProgress;
    this.glassMat.uniforms.uReveal.value = this.revealProgress;
    this.atmoMat.uniforms.uReveal.value = this.revealProgress;
    this.starMat.uniforms.uTime.value = this.elapsed;

    // Gentle orbital constellation counter-drift
    if (!this.reducedMotion) {
      this.orbitalGroup.rotation.y = this.elapsed * 0.012;
      this.orbitalGroup.rotation.x = Math.sin(this.elapsed * 0.05) * 0.04;
    }

    // Back-face occlusion + gentle orbital shimmer on city starlight sprites
    const camNorm = this.camDir;
    const zoomScale = Math.max(0.58, Math.min(1.15, this.camDistance / 3.4));
    for (let i = 0; i < this.markerSprites.length; i++) {
      const sprite = this.markerSprites[i];
      const hitMesh = this.markerMeshes[i];
      const facing = hitMesh.position.clone().normalize().dot(camNorm);
      const visible = facing > -0.02;
      hitMesh.visible = visible;
      sprite.visible = visible;
      if (visible) {
        const pulse =
          sprite.userData.pulse && !this.reducedMotion
            ? 1 +
              0.22 *
                (0.5 +
                  0.5 * Math.sin(this.elapsed * 2.3 + sprite.userData.phase))
            : 1;
        sprite.scale.setScalar(sprite.userData.baseScale * zoomScale * pulse);
        // Cozy fairy-light twinkle cycling on cities currently celebrating Dec 25
        if (sprite.userData.isCelebrating && !this.reducedMotion) {
          const cycle =
            (this.elapsed * 0.45 + sprite.userData.phase / 6.283) % 1;
          const mat = sprite.material;
          if (cycle < 0.33) mat.color.set(PALETTE.champagneLight);
          else if (cycle < 0.66) mat.color.set(PALETTE.snowWhite);
          else mat.color.set(PALETTE.rubyLight);
        }
      }
    }
    for (const ring of this.markerRingSelected) {
      const facing = ring.position.clone().normalize().dot(camNorm);
      ring.visible = facing > 0.0;
      if (ring.visible && !this.reducedMotion) {
        const wave =
          1 + 0.45 * ((this.elapsed * 0.65 + ring.userData.phase) % 1);
        ring.scale.setScalar(wave);
        const rm = ring.material as THREE.MeshBasicMaterial;
        rm.opacity = (1 - (wave - 1) / 0.45) * 0.72;
      }
    }

    // Animate traveling pulses along active arcs
    for (const child of this.arcsGroup.children) {
      if (
        child instanceof THREE.Line &&
        child.material instanceof THREE.ShaderMaterial
      ) {
        child.material.uniforms.uTime.value = this.elapsed;
      }
    }
    if (this.santaArcGroup) {
      for (const child of this.santaArcGroup.children) {
        if (
          child instanceof THREE.Line &&
          child.material instanceof THREE.ShaderMaterial
        ) {
          child.material.uniforms.uTime.value = this.elapsed;
        }
      }
    }

    // Animate localized celebration bursts
    for (let i = this.celebrationList.length - 1; i >= 0; i--) {
      const cel = this.celebrationList[i];
      const t = (now - cel.startedAt) / CELEBRATION_VISUAL.durationMs;
      if (t >= 1) {
        cel.ring.geometry.dispose();
        cel.ringMat.dispose();
        cel.burst.geometry.dispose();
        cel.burstMat.dispose();
        this.celebrationsGroup.remove(cel.group);
        this.celebrationList.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      cel.ring.scale.setScalar(
        1 + easeOut * (CELEBRATION_VISUAL.ringMaxRadius / 0.02),
      );
      cel.ringMat.opacity = (1 - t) * 0.92;

      const attr = cel.burst.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let p = 0; p < arr.length / 3; p++) {
        arr[p * 3] += cel.velocities[p * 3] * dt;
        arr[p * 3 + 1] += cel.velocities[p * 3 + 1] * dt;
        arr[p * 3 + 2] += cel.velocities[p * 3 + 2] * dt;
        cel.velocities[p * 3 + 2] -= 0.04 * dt;
      }
      attr.needsUpdate = true;
      cel.burstMat.opacity = (1 - t) * 0.95;
    }

    // Occasional shooting star
    if (this.showShootingStars && !this.reducedMotion) {
      if (!this.shootingStar && now >= this.nextShootingStarAt) {
        this.spawnShootingStar();
      }
      if (this.shootingStar) {
        this.shootingStar.progress += dt * this.shootingStar.speed;
        const p = this.shootingStar.progress;
        if (p >= 1) {
          this.scene.remove(this.shootingStar.line);
          this.shootingStar.line.geometry.dispose();
          this.shootingStar.mat.dispose();
          this.shootingStar = null;
          this.scheduleNextShootingStar();
        } else {
          const head = this.shootingStar.origin
            .clone()
            .addScaledVector(this.shootingStar.dir, p * 7.0);
          const tail = head
            .clone()
            .addScaledVector(this.shootingStar.dir, -this.shootingStar.length);
          const posAttr = this.shootingStar.line.geometry.getAttribute(
            "position",
          ) as THREE.BufferAttribute;
          posAttr.setXYZ(0, tail.x, tail.y, tail.z);
          posAttr.setXYZ(1, head.x, head.y, head.z);
          posAttr.needsUpdate = true;
          this.shootingStar.mat.opacity = Math.sin(p * Math.PI) * 0.7;
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.renderCountryLabels(zoomNorm);
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener("pointerdown", this.handlePointerDown);
    dom.removeEventListener("pointermove", this.handlePointerMove);
    dom.removeEventListener("pointerup", this.handlePointerUp);
    dom.removeEventListener("pointerleave", this.handlePointerLeave);
    dom.removeEventListener("wheel", this.handleWheel);
    document.removeEventListener("visibilitychange", this.handleVisibility);

    this.clearGroup(this.arcsGroup);
    if (this.santaArcGroup) this.clearGroup(this.santaArcGroup);
    for (const m of this.markerMeshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const s of this.markerSprites) {
      s.material.dispose();
    }
    for (const r of this.markerRingSelected) {
      r.geometry.dispose();
      (r.material as THREE.Material).dispose();
    }
    this.glowTexture.dispose();
    for (const cel of this.celebrationList) {
      cel.ring.geometry.dispose();
      cel.ringMat.dispose();
      cel.burst.geometry.dispose();
      cel.burstMat.dispose();
    }
    if (this.shootingStar) {
      this.shootingStar.line.geometry.dispose();
      this.shootingStar.mat.dispose();
    }
    if (this.columnsMesh) this.columnsMesh.geometry.dispose();
    if (this.columnBaseRingMesh) {
      this.columnBaseRingMesh.geometry.dispose();
      (this.columnBaseRingMesh.material as THREE.Material).dispose();
    }

    this.surfaceMat.dispose();
    this.particleMat.dispose();
    this.shellMat.dispose();
    this.glassMat.dispose();
    this.atmoMat.dispose();
    this.coastMat.dispose();
    this.borderMat.dispose();
    this.starMat.dispose();
    this.orbitalNodeMat.dispose();
    this.orbitalLineMat.dispose();
    this.columnMat.dispose();
    this.pedestal.dispose();
    this.glassEffects.dispose();
    this.assets.dispose();

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
    if (this.labelCanvas.parentNode === this.container) {
      this.container.removeChild(this.labelCanvas);
    }
  }
}
