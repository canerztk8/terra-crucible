export const RADIANCE_CASCADE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAlbedoTex;
uniform sampler2D uEmissionTex;
uniform sampler2D uDistTex;
uniform sampler2D uPrevCascadeTex;
uniform sampler2D uBounceTex;

uniform vec2 uResolution;     // 256 x 160 GI buffer
uniform float uCascadeIndex;    // 0 .. 4
uniform float uCascadeCount;    // 5.0
uniform float uIntervalLength;  // base interval in GI px (default 1.75)
uniform float uIntervalOverlap; // e.g. 0.1
uniform float uSunAngle;        // radians
uniform float uSkyIntensity;    // 0..2
uniform float uBounceStrength;  // 0..1
uniform float uPackScale;       // 1.0 for float FBO, 0.25 for RGBA8 fallback

const float TAU = 6.28318530718;

float sampleDistPx(vec2 uv, float maxDim) {
  vec4 d = texture(uDistTex, uv);
  int hi = int(round(d.r * 255.0));
  int lo = int(round(d.g * 255.0));
  return (float((hi << 8) | lo) / 65535.0) * maxDim;
}

vec3 evalSky(vec2 dir) {
  vec2 sunDir = vec2(cos(uSunAngle), sin(uSunAngle));
  float upness = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  float sunElev = clamp(sunDir.y, -0.3, 1.0);

  vec3 dayHorizon = vec3(0.72, 0.80, 0.88);
  vec3 dayZenith  = vec3(0.30, 0.52, 0.82);
  vec3 goldenHor  = vec3(0.95, 0.58, 0.30);
  vec3 nightSky   = vec3(0.05, 0.08, 0.14);

  float goldenFactor = smoothstep(0.55, 0.05, sunElev) * smoothstep(-0.2, 0.08, sunElev);
  float dayFactor = smoothstep(-0.1, 0.25, sunElev);

  vec3 horizonCol = mix(nightSky * 1.4, mix(dayHorizon, goldenHor, goldenFactor), dayFactor);
  vec3 zenithCol  = mix(nightSky, mix(dayZenith, vec3(0.24, 0.36, 0.58), goldenFactor), dayFactor);
  vec3 skyDome = mix(horizonCol, zenithCol, pow(max(0.0, dir.y), 0.7)) * smoothstep(-0.18, 0.08, dir.y);

  float sunAlign = max(0.0, dot(dir, normalize(sunDir)));
  vec3 sunCol = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.95, 0.84), smoothstep(0.1, 0.65, sunElev));
  float sunDisc = pow(sunAlign, 36.0) * 4.5 + pow(sunAlign, 6.0) * 0.35;
  float sunVisible = smoothstep(-0.08, 0.12, sunDir.y);

  return (skyDome * 0.65 + sunCol * sunDisc * sunVisible) * uSkyIntensity * (0.25 + 0.75 * upness);
}

void main() {
  float maxDim = max(uResolution.x, uResolution.y);
  vec2 invRes = 1.0 / uResolution;

  float spacing = pow(2.0, uCascadeIndex);
  vec2 probeGrid = uResolution / spacing;

  vec2 coord = floor(vUv * uResolution);
  vec2 probeCoord = mod(coord, probeGrid);
  vec2 dirBlock = floor(coord / probeGrid);

  float baseIndex = 4.0 * (dirBlock.x + spacing * dirBlock.y);
  float rayCount = pow(4.0, uCascadeIndex + 1.0);
  float angleStep = TAU / rayCount;

  vec2 probeCenter = (probeCoord + 0.5) * spacing;

  float tStart = (uCascadeIndex < 0.5) ? 0.0 : uIntervalLength * pow(4.0, uCascadeIndex - 1.0);
  float tEnd = uIntervalLength * pow(4.0, uCascadeIndex) * (1.0 + uIntervalOverlap);
  float maxRange = tEnd - tStart;

  vec3 totalRadiance = vec3(0.0);

  for (int r = 0; r < 4; r++) {
    float rayIndex = baseIndex + float(r);
    float angle = (rayIndex + 0.5) * angleStep;
    vec2 rayDir = vec2(cos(angle), sin(angle));

    float traveled = 0.0;
    vec3 rayRad = vec3(0.0);
    vec3 trans = vec3(1.0);
    bool hitSolid = false;
    bool outOfBounds = false;

    vec2 curPos = probeCenter + rayDir * tStart;

    for (int stepIdx = 0; stepIdx < 20; stepIdx++) {
      vec2 sampleUv = curPos * invRes;
      if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) {
        outOfBounds = true;
        break;
      }

      float distPx = sampleDistPx(sampleUv, maxDim);
      vec4 em = texture(uEmissionTex, sampleUv);
      vec4 alb = texture(uAlbedoTex, sampleUv);
      float emMax = max(em.r, max(em.g, em.b));

      if (stepIdx == 0 && uCascadeIndex < 0.5 && alb.a >= 0.85) {
        curPos += rayDir * 0.9;
        traveled += 0.9;
        if (traveled >= maxRange) break;
        continue;
      }

      if (distPx < 0.55 && (alb.a >= 0.85 || emMax > 0.025)) {
        vec3 directEmit = em.rgb * 4.0;
        vec3 bounce = texture(uBounceTex, sampleUv).rgb / uPackScale;
        rayRad += trans * (directEmit + bounce * alb.rgb * uBounceStrength);
        hitSolid = true;
        break;
      }

      if (alb.a > 0.05 && alb.a < 0.85) {
        trans *= mix(vec3(1.0), alb.rgb * 1.15, alb.a * 0.22);
      }

      float stepPx = clamp(distPx, 0.75, maxRange - traveled + 0.05);
      curPos += rayDir * stepPx;
      traveled += stepPx;
      if (traveled >= maxRange) break;
    }

    if (!hitSolid) {
      if (outOfBounds || uCascadeIndex >= uCascadeCount - 0.5) {
        rayRad += trans * evalSky(rayDir);
      } else {
        float upperSpacing = spacing * 2.0;
        vec2 upperGrid = uResolution / upperSpacing;
        vec2 rawProbe = (probeCenter / upperSpacing) - 0.5;
        vec2 clampedProbe = clamp(rawProbe, vec2(0.0), upperGrid - 1.0) + 0.5;

        vec2 qBlock = vec2(mod(rayIndex, upperSpacing), floor(rayIndex / upperSpacing));
        vec2 upperUv = (qBlock * upperGrid + clampedProbe) * invRes;
        vec3 merged = texture(uPrevCascadeTex, upperUv).rgb / uPackScale;
        rayRad += trans * merged;
      }
    }

    totalRadiance += rayRad;
  }

  vec3 avgRad = totalRadiance * 0.25;
  fragColor = vec4(avgRad * uPackScale, 1.0);
}
`;
