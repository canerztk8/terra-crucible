export const JFA_DISTANCE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uJfaTex;
uniform sampler2D uAlbedoTex;
uniform vec2 uResolution;

ivec2 decodeCoord(vec4 raw) {
  ivec4 c = ivec4(round(raw * 255.0));
  if (c.r == 0 && c.g == 0 && c.b == 0 && c.a == 0) {
    return ivec2(-1);
  }
  return ivec2((c.r << 8) | c.g, (c.b << 8) | c.a) - 1;
}

void main() {
  vec2 myPx = floor(vUv * uResolution);
  vec4 enc = texture(uJfaTex, vUv);
  ivec2 seed = decodeCoord(enc);

  float maxDim = max(uResolution.x, uResolution.y);
  float normDist = 1.0;
  if (seed.x >= 0) {
    normDist = clamp(length(vec2(seed) - myPx) / maxDim, 0.0, 1.0);
  }

  // Pack 16-bit distance into R,G for accurate SDF sphere marching on all GPUs
  int d16 = clamp(int(round(normDist * 65535.0)), 0, 65535);
  float rHi = float((d16 >> 8) & 255) / 255.0;
  float gLo = float(d16 & 255) / 255.0;

  // Compute interior thickness factor in B so rock strata get realistic depth AO
  vec2 invRes = 1.0 / uResolution;
  float solidCenter = texture(uAlbedoTex, vUv).a;
  float edgeOpen = 0.0;
  if (solidCenter >= 0.85) {
    float r1 = 1.1;
    float r2 = 3.2;
    float s1 =
      step(0.8, texture(uAlbedoTex, vUv + vec2(r1, 0.0) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv - vec2(r1, 0.0) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv + vec2(0.0, r1) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv - vec2(0.0, r1) * invRes).a);
    float s2 =
      step(0.8, texture(uAlbedoTex, vUv + vec2(r2, 0.0) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv - vec2(r2, 0.0) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv + vec2(0.0, r2) * invRes).a) +
      step(0.8, texture(uAlbedoTex, vUv - vec2(0.0, r2) * invRes).a);
    edgeOpen = clamp(1.0 - (s1 + s2) / 8.0, 0.0, 1.0);
  } else {
    edgeOpen = 1.0;
  }

  fragColor = vec4(rHi, gLo, edgeOpen, 1.0);
}
`;
