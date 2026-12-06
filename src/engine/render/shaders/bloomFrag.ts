export const BLOOM_EXTRACT_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uEmissionTex;
uniform sampler2D uGiTex;
uniform float uPackScale;

void main() {
  vec3 em = texture(uEmissionTex, vUv).rgb * 4.0;
  vec3 gi = texture(uGiTex, vUv).rgb / uPackScale;

  vec3 bright = max(vec3(0.0), em - vec3(0.35)) + max(vec3(0.0), gi - vec3(1.65)) * 0.28;
  fragColor = vec4(bright * 0.25, 1.0);
}
`;

export const BLOOM_BLUR_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uDirection; // (1/w, 0) or (0, 1/h)

void main() {
  const float w0 = 0.227027;
  const float w1 = 0.1945946;
  const float w2 = 0.1216216;
  const float w3 = 0.054054;
  const float w4 = 0.016216;

  vec3 sum = texture(uTex, vUv).rgb * w0;
  sum += texture(uTex, vUv + uDirection * 1.0).rgb * w1;
  sum += texture(uTex, vUv - uDirection * 1.0).rgb * w1;
  sum += texture(uTex, vUv + uDirection * 2.0).rgb * w2;
  sum += texture(uTex, vUv - uDirection * 2.0).rgb * w2;
  sum += texture(uTex, vUv + uDirection * 3.0).rgb * w3;
  sum += texture(uTex, vUv - uDirection * 3.0).rgb * w3;
  sum += texture(uTex, vUv + uDirection * 4.0).rgb * w4;
  sum += texture(uTex, vUv - uDirection * 4.0).rgb * w4;

  fragColor = vec4(sum, 1.0);
}
`;
