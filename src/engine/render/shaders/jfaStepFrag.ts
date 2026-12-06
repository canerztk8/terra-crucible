export const JFA_STEP_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uJfaTex;
uniform vec2 uResolution;
uniform float uStep;

ivec2 decodeCoord(vec4 raw) {
  ivec4 c = ivec4(round(raw * 255.0));
  if (c.r == 0 && c.g == 0 && c.b == 0 && c.a == 0) {
    return ivec2(-1);
  }
  return ivec2((c.r << 8) | c.g, (c.b << 8) | c.a) - 1;
}

void main() {
  vec2 myPx = floor(vUv * uResolution);
  vec2 invRes = 1.0 / uResolution;

  float bestDistSq = 1e20;
  vec4 bestEncoded = vec4(0.0);

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 sampleUv = (myPx + 0.5 + vec2(float(dx), float(dy)) * uStep) * invRes;
      if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) continue;

      vec4 enc = texture(uJfaTex, sampleUv);
      ivec2 seed = decodeCoord(enc);
      if (seed.x < 0) continue;

      vec2 diff = vec2(seed) - myPx;
      float dSq = dot(diff, diff);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestEncoded = enc;
      }
    }
  }

  fragColor = bestEncoded;
}
`;
