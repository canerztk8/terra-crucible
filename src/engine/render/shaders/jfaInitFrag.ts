export const JFA_INIT_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAlbedoTex;
uniform sampler2D uEmissionTex;
uniform vec2 uResolution;     // GI grid resolution (256 x 160)
uniform vec2 uFullResolution; // World simulation resolution (512 x 320)

void main() {
  ivec2 px = clamp(ivec2(floor(vUv * uResolution)), ivec2(0), ivec2(uResolution) - 1);

  // Sample 2x2 full-res cells corresponding to this GI texel so 1px emitters & thin walls seed cleanly
  vec2 fullBase = vec2(px) * 2.0 + 0.5;
  vec2 invFull = 1.0 / uFullResolution;

  bool isSeed = false;
  for (int dy = 0; dy < 2; dy++) {
    for (int dx = 0; dx < 2; dx++) {
      vec2 suv = (fullBase + vec2(float(dx), float(dy))) * invFull;
      vec4 alb = texture(uAlbedoTex, suv);
      vec4 em = texture(uEmissionTex, suv);
      float emMax = max(em.r, max(em.g, em.b));
      if (alb.a >= 0.85 || emMax > 0.025) {
        isSeed = true;
      }
    }
  }

  if (!isSeed) {
    fragColor = vec4(0.0);
    return;
  }

  int xEnc = px.x + 1;
  int yEnc = px.y + 1;

  fragColor = vec4(
    float((xEnc >> 8) & 255) / 255.0,
    float(xEnc & 255) / 255.0,
    float((yEnc >> 8) & 255) / 255.0,
    float(yEnc & 255) / 255.0
  );
}
`;
