/**
 * Custom GLSL shaders for MerryMetrics — "A Christmas Written in Lights".
 * Original Three.js shaders creating depth, ruby rim glow, land illumination,
 * twinkling geographical micro-lights, dotted outer shell, arcs, and starfield.
 */

export const EARTH_SURFACE_VERTEX = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const EARTH_SURFACE_FRAGMENT = /* glsl */ `
  uniform sampler2D uLandMask;
  uniform vec3 uOceanColor;
  uniform vec3 uLandColor;
  uniform vec3 uDeepShadow;
  uniform vec3 uRimRuby;
  uniform vec3 uRimGold;
  uniform vec3 uLightDir;
  uniform float uTime;
  uniform float uReveal;

  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  const float PI = 3.14159265359;

  void main() {
    vec3 nLocal = normalize(vLocalPos);
    float lat = asin(clamp(nLocal.y, -1.0, 1.0));
    float lng = atan(-nLocal.z, nLocal.x);
    vec2 maskUv = vec2((lng / (2.0 * PI)) + 0.5, (lat / PI) + 0.5);

    float land = texture2D(uLandMask, maskUv).r;

    // Subtle equirectangular micro-texture variation to avoid flat plastic shading
    float subtleWave = 0.5 + 0.5 * sin(lng * 26.0 + uTime * 0.08) * cos(lat * 20.0);
    vec3 ocean = mix(uDeepShadow, uOceanColor, 0.65 + 0.35 * subtleWave);
    vec3 landBase = mix(uOceanColor * 1.15, uLandColor, 0.85);
    vec3 baseColor = mix(ocean, landBase, smoothstep(0.2, 0.8, land));

    // Soft directional lighting & spherical terminator
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);
    float ndl = max(dot(N, L), 0.0);
    float backFill = max(dot(N, normalize(vec3(-0.7, -0.35, -0.5))), 0.0);
    float shade = 0.42 + 0.68 * pow(ndl, 1.25) + 0.14 * backFill;

    // Fresnel moonlight-lavender + subtle warm champagne rim near silhouette
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    float warmSide = pow(max(dot(N, normalize(vec3(0.85, 0.45, 0.5))), 0.0), 2.0);
    vec3 twilightRim = mix(uRimRuby, vec3(0.68, 0.74, 0.96), 0.62);
    vec3 rimColor = mix(twilightRim, uRimGold, warmSide * 0.35);

    // Subtle warm champagne graticule engraved gently on the indigo ocean
    float latDeg = lat * (180.0 / PI);
    float lngDeg = lng * (180.0 / PI);
    float gLat = 1.0 - smoothstep(0.0, 0.35, abs(mod(latDeg + 15.0, 30.0) - 15.0));
    float gLng = 1.0 - smoothstep(0.0, 0.35, abs(mod(lngDeg + 15.0, 30.0) - 15.0));
    float graticule = max(gLat, gLng) * (1.0 - land * 0.7) * 0.055;

    vec3 color = baseColor * shade;
    color += rimColor * fresnel * (0.28 + 0.16 * land);
    color += vec3(0.86, 0.88, 0.96) * graticule;
    // Soft luminous pine-gold lift near light source
    color += uRimGold * land * pow(ndl, 1.8) * 0.09;

    color *= mix(0.28, 1.0, uReveal);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export const LAND_PARTICLES_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aBrightness;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReveal;
  uniform float uOpacityScale;
  uniform float uZoomFactor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec3 worldNormal = normalize(mat3(modelMatrix) * normalize(position));
    vec3 viewDir = normalize(cameraPosition - worldPos.xyz);

    // Gentle back-hemisphere fade while preserving subtle horizon silhouette
    float facing = dot(worldNormal, viewDir);
    float horizonFade = smoothstep(-0.18, 0.22, facing);

    // Ultra-gentle asynchronous twinkling
    float twinkle = 0.74 + 0.26 * sin(uTime * (1.1 + fract(aPhase) * 0.9) + aPhase * 6.28318);

    // Smooth cinematic radial reveal wave during opening intro
    float revealThreshold = fract(aPhase * 0.73 + 0.12) * 0.72;
    float revealAlpha = smoothstep(revealThreshold, revealThreshold + 0.28, uReveal);

    vec4 mvPos = viewMatrix * worldPos;
    float dist = max(1.0, -mvPos.z);

    gl_PointSize = aSize * uPixelRatio * (390.0 / dist) * (0.9 + 0.25 * uZoomFactor);
    gl_PointSize = clamp(gl_PointSize, 0.95, 11.5);

    vColor = aColor * (0.96 + 0.42 * aBrightness * twinkle);
    vAlpha = horizonFade * twinkle * revealAlpha * uOpacityScale * (0.52 + 0.48 * aBrightness);

    gl_Position = projectionMatrix * mvPos;
  }
`;

export const LAND_PARTICLES_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.08, d);
    float hotCenter = smoothstep(0.24, 0.0, d);
    vec3 col = mix(vColor, vec3(1.0, 0.95, 0.86), hotCenter * 0.32);
    gl_FragColor = vec4(col, core * vAlpha);
  }
`;

/**
 * Outer dotted spherical rim shell inspired directly by the reference video.
 * Emphasizes the silhouette edge using Fresnel weighting in ruby-rose & champagne.
 */
export const SHELL_DOTS_VERTEX = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReveal;
  uniform vec3 uRubyColor;
  uniform vec3 uGoldColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec3 N = normalize(mat3(modelMatrix) * normalize(position));
    vec3 V = normalize(cameraPosition - worldPos.xyz);

    float ndv = abs(dot(N, V));
    float edgeBoost = pow(1.0 - min(1.0, ndv), 2.35);
    float twinkle = 0.78 + 0.22 * sin(uTime * 0.9 + aPhase * 12.0);
    float warmMix = pow(max(dot(N, normalize(vec3(0.85, 0.4, 0.4))), 0.0), 1.8);

    vec4 mvPos = viewMatrix * worldPos;
    float dist = max(1.0, -mvPos.z);
    gl_PointSize = (1.65 + 2.4 * edgeBoost) * uPixelRatio * (2.6 / dist);
    gl_PointSize = clamp(gl_PointSize, 0.8, 5.2);

    vColor = mix(uRubyColor, uGoldColor, warmMix * 0.55);
    vAlpha = (0.045 + edgeBoost * 0.72) * twinkle * uReveal;

    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SHELL_DOTS_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.05, d) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const ATMOSPHERE_FRAGMENT = /* glsl */ `
  uniform vec3 uColorRuby;
  uniform vec3 uColorGold;
  uniform float uIntensity;
  uniform float uReveal;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // For a BackSide outer sphere larger than the planet:
    // dot(-N, V) is 0.0 right at the sphere outer edge and increases toward the planet limb.
    // Multiplying and raising to a high power guarantees a silky fade to exact 0.000 at the outer edge.
    float depth = clamp(dot(-N, V), 0.0, 1.0);
    float outerFade = smoothstep(0.06, 0.62, depth);
    float innerPeak = pow(outerFade, 3.6);
    float glow = innerPeak * uIntensity * uReveal;
    float warm = pow(max(dot(N, normalize(vec3(0.8, 0.45, 0.35))), 0.0), 1.8);
    vec3 col = mix(uColorRuby, uColorGold, warm * 0.25);
    gl_FragColor = vec4(col, clamp(glow, 0.0, 0.24));
  }
`;

/**
 * Translucent crystal snow-globe dome shader:
 * Soft pearly Fresnel edge + curved upper-left specular reflection highlight
 * + delicate twilight-rose lower bounce sheen, evoking a cozy glass snow globe.
 */
export const SNOW_GLOBE_GLASS_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vWorldNormal;

  void main() {
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SNOW_GLOBE_GLASS_FRAGMENT = /* glsl */ `
  uniform float uReveal;
  uniform float uHeroGloss;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndv = max(dot(N, V), 0.0);

    // Delicate crystal glass rim + subtle icy blue-lavender toy globe edge tint
    float rim = pow(1.0 - ndv, 2.8);
    float outerLip = smoothstep(0.0, 0.14, 1.0 - ndv);
    float bodyTint = pow(1.0 - ndv, 1.6) * 0.24 * uHeroGloss;

    // Iconic glossy upper-left curved snow-globe window reflection + tiny secondary dot
    vec3 L1 = normalize(vec3(-0.56, 0.56, 0.61));
    vec3 H1 = normalize(L1 + V);
    float specSoft = pow(max(dot(N, H1), 0.0), 7.0) * (0.14 + 0.14 * uHeroGloss);
    float specCrisp = smoothstep(0.955, 0.985, dot(N, normalize(vec3(-0.62, 0.42, 0.66)))) * (0.35 + 0.62 * uHeroGloss);
    float specDot = smoothstep(0.982, 0.994, dot(N, normalize(vec3(-0.74, 0.18, 0.65)))) * 0.72 * uHeroGloss;

    // Subtle upper-right gentle cool fill arc & soft lower-right lavender bounce
    vec3 L2 = normalize(vec3(0.54, -0.62, 0.56));
    float bounce = pow(max(dot(N, L2), 0.0), 3.6) * (0.12 + 0.16 * uHeroGloss);
    float topSheen = smoothstep(0.55, 0.95, N.y) * rim * 0.35 * uHeroGloss;

    vec3 rimCol = mix(vec3(0.92, 0.95, 1.0), vec3(0.84, 0.91, 1.0), uHeroGloss);
    vec3 tintCol = vec3(0.58, 0.68, 1.0);
    vec3 bounceCol = mix(vec3(0.95, 0.7, 0.82), vec3(0.88, 0.78, 1.0), uHeroGloss);

    vec3 col =
      tintCol * bodyTint +
      rimCol * (rim * (0.28 + 0.28 * uHeroGloss) + specSoft + topSheen) +
      vec3(1.0) * (specCrisp + specDot) +
      bounceCol * bounce;

    float alpha = (
      bodyTint * 0.85 +
      rim * (0.24 + 0.3 * uHeroGloss) * outerLip +
      specSoft * 0.55 +
      specCrisp * 0.85 +
      specDot * 0.78 +
      bounce * 0.42 +
      topSheen * 0.5
    ) * uReveal;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
  }
`;

export const ARC_VERTEX = /* glsl */ `
  attribute float aProgress;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uPulseColor;

  varying float vPulse;
  varying float vEdge;

  void main() {
    float head = fract(uTime * uSpeed);
    float dist = mod(head - aProgress + 1.0, 1.0);
    vPulse = exp(-dist * 9.0);
    vEdge = smoothstep(0.0, 0.08, aProgress) * smoothstep(1.0, 0.92, aProgress);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ARC_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uPulseColor;

  varying float vPulse;
  varying float vEdge;

  void main() {
    vec3 col = mix(uColor, uPulseColor, vPulse * 0.9);
    float alpha = (uOpacity * 0.42 + vPulse * uOpacity * 0.85) * vEdge;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const STARFIELD_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float twinkle = 0.68 + 0.32 * sin(uTime * (0.45 + fract(aPhase) * 0.7) + aPhase * 6.28318);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / max(4.0, -mvPos.z)), 0.7, 4.2);
    vColor = aColor;
    vAlpha = twinkle * uOpacity;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const STARFIELD_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.02, d) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export const COLUMN_VERTEX = /* glsl */ `
  varying float vHeight;
  varying vec3 vCol;
  void main() {
    vHeight = clamp(position.y + 0.5, 0.0, 1.0);
    vCol = vec3(0.96, 0.81, 0.51);
    vec4 instancePos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      instancePos = instanceMatrix * instancePos;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instancePos;
  }
`;

export const COLUMN_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying float vHeight;
  varying vec3 vCol;

  void main() {
    float tip = smoothstep(0.62, 1.0, vHeight);
    vec3 col = mix(vCol * 0.62, mix(vCol, vec3(1.0, 0.96, 0.88), 0.48), tip);
    float alpha = uOpacity * (0.25 + 0.75 * pow(vHeight, 0.68));
    gl_FragColor = vec4(col, alpha);
  }
`;
