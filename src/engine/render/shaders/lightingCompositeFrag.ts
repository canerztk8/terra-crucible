export const LIGHTING_COMPOSITE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAlbedoTex;
uniform sampler2D uEmissionTex;
uniform sampler2D uMetaTex;
uniform sampler2D uDistTex;
uniform sampler2D uGiTex;
uniform sampler2D uBloomTex;
uniform sampler2D uPressureTex;
uniform sampler2D uAuxTex;

uniform vec2 uResolution;
uniform int uViewMode; // 0:lit, 1:gi, 2:sdf, 3:thermal, 4:pressure, 5:electric, 6:unlit, 7:uv, 8:xray
uniform float uPackScale;
uniform float uAmbientFloor;
uniform float uNormalStrength;
uniform float uBloomIntensity;
uniform float uExposure;
uniform float uSunAngle;
uniform float uSkyIntensity;
uniform float uShadowDepth;
uniform int uBackdropMode; // 0:alpine_golden, 1:overcast_highland, 2:deep_cavern, 3:night_observatory, 4:lab_grid, 5:pure_void

vec3 tonemapFilmic(vec3 x) {
  vec3 v = max(x, vec3(0.0));
  return clamp((v * (1.85 * v + 0.52)) / (v * (1.75 * v + 1.05) + 0.52), 0.0, 1.0);
}

vec3 thermalRamp(float normT) {
  // FLIR scientific ironbow: -200C (0.0) -> 20C (0.08) -> 400C (0.22) -> 1500C (0.63) -> 2500C (1.0)
  float t = clamp(normT, 0.0, 1.0);
  if (t < 0.08) return mix(vec3(0.06, 0.14, 0.45), vec3(0.14, 0.16, 0.24), t / 0.08);
  if (t < 0.22) return mix(vec3(0.14, 0.16, 0.24), vec3(0.62, 0.15, 0.42), (t - 0.08) / 0.14);
  if (t < 0.48) return mix(vec3(0.62, 0.15, 0.42), vec3(0.95, 0.48, 0.10), (t - 0.22) / 0.26);
  return mix(vec3(0.95, 0.48, 0.10), vec3(1.0, 0.98, 0.85), (t - 0.48) / 0.52);
}

float decodeDist(vec2 uv) {
  vec4 d = texture(uDistTex, uv);
  int hi = int(round(d.r * 255.0));
  int lo = int(round(d.g * 255.0));
  return float((hi << 8) | lo) / 65535.0;
}

void main() {
  vec2 invRes = 1.0 / uResolution;
  vec4 alb = texture(uAlbedoTex, vUv);
  vec4 em = texture(uEmissionTex, vUv);
  vec4 meta = texture(uMetaTex, vUv);
  vec4 aux = texture(uAuxTex, vUv);
  vec4 distData = texture(uDistTex, vUv);
  vec4 giSample = texture(uGiTex, vUv);
  vec3 gi = giSample.rgb / uPackScale;
  float skyVis = giSample.a;
  vec3 bloom = texture(uBloomTex, vUv).rgb * 4.0;

  float auxA = floor(aux.a * 255.0 + 0.5);
  float isFrozen = step(128.0, auxA);
  float xDens = mod(auxA, 128.0) / 127.0;

  // Diagnostic View Modes
  if (uViewMode == 6) {
    // Unlit flat pixel albedo
    vec3 bg = vec3(0.09, 0.11, 0.14);
    fragColor = vec4(mix(bg, alb.rgb, clamp(alb.a * 1.4, 0.0, 1.0)), 1.0);
    return;
  }
  if (uViewMode == 2) {
    // JFA Signed Distance Field
    float d = decodeDist(vUv) * 8.0;
    vec3 col = mix(vec3(0.08, 0.10, 0.12), vec3(0.85, 0.62, 0.24), clamp(d, 0.0, 1.0));
    if (alb.a >= 0.85) col = vec3(0.18, 0.24, 0.28) + distData.b * 0.25;
    fragColor = vec4(col, 1.0);
    return;
  }
  if (uViewMode == 1) {
    // Radiance Cascades GI Only
    vec3 hdr = gi + em.rgb * 4.0;
    fragColor = vec4(pow(tonemapFilmic(hdr * uExposure), vec3(1.0 / 2.2)), 1.0);
    return;
  }
  if (uViewMode == 3) {
    // FLIR Thermal Infrared Camera
    vec3 therm = thermalRamp(meta.b);
    float contour = (alb.a >= 0.85) ? 1.0 : 0.72;
    fragColor = vec4(therm * contour, 1.0);
    return;
  }
  if (uViewMode == 4) {
    // Eulerian Pressure, Wind Velocity & Acoustic Shockwaves
    vec4 p = texture(uPressureTex, vUv);
    float pres = (p.b - 0.5) * 2.0;
    vec3 presCol = pres >= 0.0 ? vec3(0.95, 0.42, 0.18) * pres : vec3(0.18, 0.62, 0.95) * (-pres);
    vec3 velCol = vec3(abs(p.r - 0.5) * 1.4, abs(p.g - 0.5) * 1.4, 0.1);
    float sh = (p.a < 0.995) ? p.a : 0.0;
    vec3 shockCol = vec3(0.55, 0.95, 1.0) * sh * 1.15;
    vec3 base = mix(vec3(0.07, 0.08, 0.10), alb.rgb * 0.45, alb.a);
    fragColor = vec4(base + presCol + velCol + shockCol, 1.0);
    return;
  }
  if (uViewMode == 5) {
    // Electrical Charge & Current Network
    float chg = meta.a;
    vec3 base = alb.rgb * (0.28 + 0.35 * meta.r);
    vec3 spark = mix(vec3(0.0), vec3(0.45, 0.92, 1.0) * 1.8, chg);
    fragColor = vec4(base + spark + em.rgb * 0.6, 1.0);
    return;
  }
  if (uViewMode == 7) {
    // Ultraviolet Mineral Fluorescence
    vec3 uvBase = mix(vec3(0.025, 0.02, 0.07), alb.rgb * 0.16, alb.a);
    vec3 uvGlow = aux.rgb * 1.85 + em.rgb * 2.4 + bloom * 0.7;
    fragColor = vec4(pow(tonemapFilmic((uvBase + uvGlow) * uExposure), vec3(1.0 / 2.2)), 1.0);
    return;
  }
  if (uViewMode == 8) {
    // X-Ray Attenuation & Radiodensity Contrast
    vec3 xr = vec3(0.025, 0.04, 0.055) + vec3(0.76, 0.88, 0.96) * pow(xDens, 1.35) + vec3(0.18, 0.25, 0.30) * meta.r * 0.3;
    fragColor = vec4(clamp(xr, 0.0, 1.0), 1.0);
    return;
  }

  // === VIEW MODE 0: FULL REALISTIC LIT COMPOSITE ===
  // 1. Atmospheric Sky, Ridges, Stars, Lab Grid & GI-Lit Stratified Cavern Backwall
  float sunElev = sin(uSunAngle);
  float dayFac = smoothstep(-0.1, 0.3, sunElev);
  float goldenFac = smoothstep(0.82, 0.18, sunElev) * smoothstep(-0.2, 0.08, sunElev);

  vec2 pCell = floor(vUv * uResolution);
  float px = pCell.x;
  float ridgeFar = 0.58 + 0.085 * sin(px * 0.015 + 0.6) + 0.042 * sin(px * 0.048 - 1.2) + 0.018 * abs(sin(px * 0.11));
  float ridgeNear = 0.44 + 0.06 * sin(px * 0.022 + 2.4) + 0.028 * cos(px * 0.07);

  float shadowAirMin = mix(0.84, 0.34, uShadowDepth);
  float airLightMask = mix(shadowAirMin, 1.0, smoothstep(0.04, 0.44, skyVis));

  // Pixel-grid stratified basalt cavern backwall lit directly by 2D Radiance Cascades GI
  float cellNoise = fract(sin(dot(pCell, vec2(12.9898, 78.233))) * 43758.5453);
  float strata = sin(pCell.y * 0.24 + sin(pCell.x * 0.04) * 2.4) * 0.5 + 0.5;
  vec3 caveWallAlbedo = mix(vec3(0.075, 0.084, 0.104), vec3(0.148, 0.158, 0.184), strata * 0.65 + cellNoise * 0.35);
  float caveAmbientMul = mix(1.55, 0.65, uShadowDepth);
  vec3 caveBackwall = caveWallAlbedo * (gi * 1.65 + vec3(uAmbientFloor * caveAmbientMul + 0.025));

  vec3 airBackground = caveBackwall;

  if (uBackdropMode == 0 || uBackdropMode == 1 || uBackdropMode == 3) {
    vec3 skyTopCol;
    vec3 skyBotCol;
    vec3 peakCol;
    vec3 nearCol;

    if (uBackdropMode == 1) {
      // Overcast Highland
      skyTopCol = vec3(0.22, 0.30, 0.39);
      skyBotCol = vec3(0.46, 0.54, 0.61);
      peakCol = vec3(0.20, 0.26, 0.32) * (0.35 + 0.65 * uSkyIntensity);
      nearCol = vec3(0.12, 0.16, 0.21) * (0.35 + 0.65 * uSkyIntensity);
    } else if (uBackdropMode == 3) {
      // Night Observatory
      skyTopCol = vec3(0.025, 0.045, 0.095);
      skyBotCol = vec3(0.075, 0.115, 0.205);
      peakCol = vec3(0.055, 0.075, 0.125);
      nearCol = vec3(0.032, 0.044, 0.072);
    } else {
      // Alpine Golden Hour (default)
      skyTopCol = mix(vec3(0.05, 0.08, 0.14), mix(vec3(0.14, 0.29, 0.56), vec3(0.18, 0.28, 0.48), goldenFac), dayFac);
      skyBotCol = mix(vec3(0.09, 0.12, 0.18), mix(vec3(0.46, 0.58, 0.70), vec3(0.86, 0.52, 0.26), goldenFac), dayFac);
      peakCol = mix(vec3(0.11, 0.16, 0.24), vec3(0.40, 0.34, 0.32), goldenFac * 0.65) * (0.25 + 0.75 * uSkyIntensity);
      nearCol = mix(vec3(0.06, 0.09, 0.13), vec3(0.14, 0.16, 0.20), goldenFac * 0.45) * (0.28 + 0.72 * uSkyIntensity);
    }

    vec3 skyGrad = mix(skyBotCol, skyTopCol, clamp((vUv.y - 0.38) * 1.65, 0.0, 1.0)) * (uBackdropMode == 3 ? 1.0 : (0.16 + 0.84 * uSkyIntensity));
    if (uBackdropMode == 3 && vUv.y > ridgeFar && cellNoise > 0.9955) {
      float twinkle = fract(cellNoise * 31.7);
      skyGrad += vec3(0.55, 0.65, 0.85) * (0.4 + 0.6 * twinkle);
    }
    vec3 openSkyBackdrop = skyGrad;
    if (vUv.y < ridgeFar) openSkyBackdrop = mix(openSkyBackdrop, peakCol, smoothstep(0.08, 0.32, vUv.y));
    if (vUv.y < ridgeNear) openSkyBackdrop = mix(openSkyBackdrop, nearCol, smoothstep(0.06, 0.24, vUv.y));

    float horizonMix = smoothstep(0.04, 0.24, skyVis);
    vec3 litSky = openSkyBackdrop * (uBackdropMode == 3 ? 1.0 : airLightMask) + gi * (uBackdropMode == 3 ? 0.10 : 0.06);
    airBackground = mix(caveBackwall, litSky, horizonMix);
  } else if (uBackdropMode == 2) {
    // Deep Basalt Cavern full-frame
    airBackground = caveBackwall * 1.18 + vec3(0.022, 0.025, 0.032);
  } else if (uBackdropMode == 4) {
    // Lab Blueprint 64px Chunk Grid
    float majorLine = (mod(pCell.x, 64.0) < 1.0 || mod(pCell.y, 64.0) < 1.0) ? 1.0 : 0.0;
    float minorLine = (mod(pCell.x, 16.0) < 1.0 || mod(pCell.y, 16.0) < 1.0) ? 1.0 : 0.0;
    vec3 gridCol = vec3(0.072, 0.088, 0.112) + minorLine * vec3(0.018, 0.024, 0.032) + majorLine * vec3(0.048, 0.064, 0.086);
    airBackground = gridCol + gi * 0.32;
  } else {
    // Pure Dark Void
    airBackground = vec3(0.052, 0.060, 0.074) + gi * 0.30;
  }

  if (alb.a < 0.02) {
    vec3 finalAir = airBackground + bloom * uBloomIntensity + em.rgb * 4.0;
    vec3 airOut = pow(tonemapFilmic(finalAir * uExposure), vec3(1.0 / 2.2));
    if (isFrozen > 0.5) airOut = mix(airOut, vec3(0.38, 0.86, 1.0), 0.22);
    fragColor = vec4(airOut, 1.0);
    return;
  }

  // 2. Compute 2.5D Pixel Surface Normal from Alpha + Terrain Edges
  float aL = texture(uAlbedoTex, vUv - vec2(invRes.x, 0.0)).a;
  float aR = texture(uAlbedoTex, vUv + vec2(invRes.x, 0.0)).a;
  float aD = texture(uAlbedoTex, vUv - vec2(0.0, invRes.y)).a;
  float aU = texture(uAlbedoTex, vUv + vec2(0.0, invRes.y)).a;
  vec3 normal = normalize(vec3((aL - aR) * uNormalStrength, (aD - aU) * uNormalStrength, 1.0));

  vec3 lightDir = normalize(vec3(cos(uSunAngle), sin(uSunAngle), 0.65));
  float wrapMin = mix(0.76, 0.36, uShadowDepth);
  float ndotl = clamp(dot(normal, lightDir) * mix(0.24, 0.56, uShadowDepth) + mix(0.84, 0.64, uShadowDepth), wrapMin, 1.18);

  // 2-ring GI wrap so sunlight, lamp light, and magma glow penetrate naturally into solid cutaways
  vec3 surfaceGi = gi;
  if (alb.a >= 0.85) {
    vec2 giStep = 2.0 * invRes;
    vec3 giRing1 = (
      texture(uGiTex, vUv + vec2( 1.5,  1.5) * giStep).rgb +
      texture(uGiTex, vUv + vec2(-1.5,  1.5) * giStep).rgb +
      texture(uGiTex, vUv + vec2( 1.5, -1.5) * giStep).rgb +
      texture(uGiTex, vUv + vec2(-1.5, -1.5) * giStep).rgb
    ) * (0.25 / uPackScale);
    vec3 giRing2 = (
      texture(uGiTex, vUv + vec2( 4.0,  0.0) * giStep).rgb +
      texture(uGiTex, vUv + vec2(-4.0,  0.0) * giStep).rgb +
      texture(uGiTex, vUv + vec2( 0.0,  4.0) * giStep).rgb +
      texture(uGiTex, vUv + vec2( 0.0, -4.0) * giStep).rgb
    ) * (0.25 / uPackScale);
    float wrapStrength = mix(1.05, 0.55, uShadowDepth);
    surfaceGi = max(gi, max(giRing1 * (0.85 * wrapStrength), giRing2 * (0.56 * wrapStrength)));
  }

  // Subtle rock crevice AO (never crushes interior geology)
  float aoMin = mix(0.88, 0.54, uShadowDepth);
  float depthAO = (alb.a >= 0.85) ? mix(aoMin, 1.0, distData.b) : 1.0;

  // Metallic / wet specular reflection
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float shininess = mix(6.0, 48.0, 1.0 - meta.g);
  float spec = pow(max(0.0, dot(normal, halfVec)), shininess) * (meta.r * 0.55 + (1.0 - meta.g) * 0.15);

  vec3 linearAlb = pow(alb.rgb, vec3(2.2));
  float strataDepth = mix(0.76, 1.10, smoothstep(0.08, 0.68, vUv.y));
  vec3 ambientTint = mix(vec3(0.88, 0.92, 1.0), vec3(1.0, 0.97, 0.93), dayFac * 0.5);
  float ambientScale = mix(1.45, 0.55, uShadowDepth);
  vec3 ambientFill = vec3(uAmbientFloor * ambientScale) * strataDepth * ambientTint * (0.72 + 0.28 * uSkyIntensity);

  vec3 effectiveLight = ambientFill * (0.82 + 0.18 * ndotl) * mix(0.86, 1.0, distData.b)
                      + surfaceGi * ndotl * depthAO;

  vec3 litSurface;
  if (alb.a < 0.85) {
    // Translucent water, acid, glass, mist: blends refracted backdrop with tinted GI
    vec3 refracted = airBackground * (1.0 - alb.a * 0.62);
    litSurface = refracted + linearAlb * effectiveLight * (0.78 + 0.45 * alb.a) + (surfaceGi + ambientFill * 0.5) * spec;
  } else {
    litSurface = linearAlb * effectiveLight + (surfaceGi * 0.65 + ambientFill * 0.25) * spec * mix(vec3(1.0), linearAlb, meta.r);
  }

  vec3 hdr = litSurface + em.rgb * 4.0 + bloom * uBloomIntensity;
  vec3 mapped = tonemapFilmic(hdr * uExposure);
  vec3 outCol = pow(mapped, vec3(1.0 / 2.2));
  if (isFrozen > 0.5) outCol = mix(outCol, vec3(0.38, 0.86, 1.0), 0.22);
  fragColor = vec4(outCol, 1.0);
}
`;
