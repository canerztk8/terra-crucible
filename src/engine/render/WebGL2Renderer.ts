import { SimulationEngine } from '../sim/SimulationEngine';
import { WORLD_CELLS, WORLD_HEIGHT, WORLD_WIDTH } from '../sim/WorldGrid';
import { PRESSURE_H, PRESSURE_W } from '../sim/PressureField';
import { FULLSCREEN_VERT } from './shaders/fullscreenVert';
import { JFA_INIT_FRAG } from './shaders/jfaInitFrag';
import { JFA_STEP_FRAG } from './shaders/jfaStepFrag';
import { JFA_DISTANCE_FRAG } from './shaders/jfaDistanceFrag';
import { RADIANCE_CASCADE_FRAG } from './shaders/radianceCascadeFrag';
import { BLOOM_BLUR_FRAG, BLOOM_EXTRACT_FRAG } from './shaders/bloomFrag';
import { LIGHTING_COMPOSITE_FRAG } from './shaders/lightingCompositeFrag';

export type ViewMode = 'lit' | 'gi' | 'sdf' | 'thermal' | 'pressure' | 'electric' | 'unlit' | 'uv' | 'xray';

// Half-res GI & SDF buffer (448x256 divides cleanly by 1, 2, 4, 8, 16 for 5 Radiance Cascades)
export const GI_WIDTH = WORLD_WIDTH / 2;   // 448
export const GI_HEIGHT = WORLD_HEIGHT / 2; // 256

export type BackdropId =
  | 'alpine_golden'
  | 'overcast_highland'
  | 'deep_cavern'
  | 'night_observatory'
  | 'lab_grid'
  | 'pure_void';

export interface BackdropMeta {
  id: BackdropId;
  label: string;
  subtitle: string;
  previewCss: string;
}

export const BACKDROP_LIST: BackdropMeta[] = [
  {
    id: 'alpine_golden',
    label: 'Alpine Golden Hour',
    subtitle: 'Golden-slate alpine mountain peaks & deep basalt cave strata',
    previewCss: 'linear-gradient(180deg, #3f5878 0%, #c8874f 52%, #151920 55%, #0c0e13 100%)',
  },
  {
    id: 'overcast_highland',
    label: 'Overcast Highland',
    subtitle: 'Crisp slate-mist highland ridges & wet granite valley haze',
    previewCss: 'linear-gradient(180deg, #4b5d6e 0%, #7d8f9c 50%, #192028 54%, #0f1318 100%)',
  },
  {
    id: 'deep_cavern',
    label: 'Deep Basalt Cavern',
    subtitle: 'Full subterranean stratified basalt rock wall lit purely by GI',
    previewCss: 'linear-gradient(180deg, #1b1f27 0%, #13161d 55%, #0d1015 100%)',
  },
  {
    id: 'night_observatory',
    label: 'Night Observatory',
    subtitle: 'Starlit midnight alpine silhouette & dark basalt chamber below',
    previewCss: 'linear-gradient(180deg, #0b1120 0%, #17233b 52%, #0c0e14 55%, #07090d 100%)',
  },
  {
    id: 'lab_grid',
    label: 'Lab Blueprint Grid',
    subtitle: 'Clean 64×64 engineering chunk grid for precision physics testing',
    previewCss: 'linear-gradient(180deg, #10151c 0%, #0d1218 100%)',
  },
  {
    id: 'pure_void',
    label: 'Pure Dark Void',
    subtitle: 'Distraction-free matte obsidian background with dynamic GI glow',
    previewCss: 'linear-gradient(180deg, #0a0c10 0%, #080a0d 100%)',
  },
];

export const BACKDROP_INDEX: Record<BackdropId, number> = {
  alpine_golden: 0,
  overcast_highland: 1,
  deep_cavern: 2,
  night_observatory: 3,
  lab_grid: 4,
  pure_void: 5,
};

export interface LightingSettings {
  sunAngle: number;       // radians, 0.62 = warm afternoon right, 1.57 = noon, -0.3 = night
  skyIntensity: number;   // 0..2
  ambientFloor: number;   // 0..0.55
  shadowDepth: number;    // 0..1 (0 = bright open readability, 0.5 = balanced, 1 = deep shadows)
  bounceStrength: number; // 0..1
  intervalLength: number; // 1.0..4.0 (GI px)
  intervalOverlap: number;// 0..0.3
  normalStrength: number; // 0..4
  bloomIntensity: number; // 0..1.5
  exposure: number;       // 0.4..2.0
  backdrop: BackdropId;
}

export const DEFAULT_LIGHTING: LightingSettings = {
  sunAngle: 0.62,
  skyIntensity: 1.05,
  ambientFloor: 0.24,
  shadowDepth: 0.48,
  bounceStrength: 0.56,
  intervalLength: 2.1,
  intervalOverlap: 0.12,
  normalStrength: 1.6,
  bloomIntensity: 0.46,
  exposure: 1.12,
  backdrop: 'alpine_golden',
};

interface FboTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

const VIEW_MODE_INDEX: Record<ViewMode, number> = {
  lit: 0,
  gi: 1,
  sdf: 2,
  thermal: 3,
  pressure: 4,
  electric: 5,
  unlit: 6,
  uv: 7,
  xray: 8,
};

function sampleBlackbody(tempC: number): [number, number, number] {
  if (tempC < 525) return [0, 0, 0];
  const t = Math.min(1.0, (tempC - 525) / 2200);
  const intensity = Math.pow(t, 1.45) * 3.8;
  const r = Math.min(1.0, 0.85 + 0.15 * t) * intensity;
  const g = Math.max(0, Math.pow(Math.max(0, t - 0.1), 1.25)) * intensity * 0.95;
  const b = Math.max(0, Math.pow(Math.max(0, t - 0.45), 1.6)) * intensity * 0.85;
  return [r, g, b];
}

export class WebGL2Renderer {
  public readonly gl: WebGL2RenderingContext;
  public usesFloatGI: boolean;
  public packScale: number;

  private readonly albedoBuf = new Uint8Array(WORLD_CELLS * 4);
  private readonly emissionBuf = new Uint8Array(WORLD_CELLS * 4);
  private readonly metaBuf = new Uint8Array(WORLD_CELLS * 4);
  private readonly auxBuf = new Uint8Array(WORLD_CELLS * 4);
  private readonly pressureBuf = new Uint8Array(PRESSURE_W * PRESSURE_H * 4);

  private albedoTex!: WebGLTexture;
  private emissionTex!: WebGLTexture;
  private metaTex!: WebGLTexture;
  private auxTex!: WebGLTexture;
  private pressureTex!: WebGLTexture;

  private jfaPing!: FboTarget;
  private jfaPong!: FboTarget;
  private distTarget!: FboTarget;
  private rcPing!: FboTarget;
  private rcPong!: FboTarget;
  private bounceTarget!: FboTarget;
  private bloomA!: FboTarget;
  private bloomB!: FboTarget;

  private vao!: WebGLVertexArrayObject;
  private jfaInitProg!: WebGLProgram;
  private jfaStepProg!: WebGLProgram;
  private jfaDistProg!: WebGLProgram;
  private rcProg!: WebGLProgram;
  private bloomExtractProg!: WebGLProgram;
  private bloomBlurProg!: WebGLProgram;
  private compositeProg!: WebGLProgram;

  private activeGiTarget!: FboTarget;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL2 is required for Terra Crucible rendering.');
    }
    this.gl = gl;

    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extHalf = gl.getExtension('EXT_color_buffer_half_float');
    this.usesFloatGI = Boolean(extFloat || extHalf);
    this.packScale = this.usesFloatGI ? 1.0 : 0.25;

    this.initResources();
  }

  private compileShader(type: number, src: string, label: string): WebGLShader {
    const { gl } = this;
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`Failed to allocate shader: ${label}`);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Unknown compile error';
      gl.deleteShader(shader);
      throw new Error(`Shader compile error [${label}]:\n${log}`);
    }
    return shader;
  }

  private createProgram(fragSrc: string, label: string): WebGLProgram {
    const { gl } = this;
    const vs = this.compileShader(gl.VERTEX_SHADER, FULLSCREEN_VERT, `${label}_vert`);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragSrc, `${label}_frag`);
    const prog = gl.createProgram();
    if (!prog) throw new Error(`Failed to allocate program: ${label}`);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? 'Unknown link error';
      gl.deleteProgram(prog);
      throw new Error(`Shader link error [${label}]:\n${log}`);
    }
    return prog;
  }

  private createDataTexture(width: number, height: number, filter: number): WebGLTexture {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return tex;
  }

  private createFboTarget(
    width: number,
    height: number,
    filter: number,
    isFloat: boolean
  ): FboTarget {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    if (isFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }

    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE && isFloat) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.usesFloatGI = false;
      this.packScale = 0.25;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, width, height };
  }

  private initResources(): void {
    const { gl } = this;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);

    // Full 896x512 simulation data textures
    this.albedoTex = this.createDataTexture(WORLD_WIDTH, WORLD_HEIGHT, gl.NEAREST);
    this.emissionTex = this.createDataTexture(WORLD_WIDTH, WORLD_HEIGHT, gl.NEAREST);
    this.metaTex = this.createDataTexture(WORLD_WIDTH, WORLD_HEIGHT, gl.NEAREST);
    this.auxTex = this.createDataTexture(WORLD_WIDTH, WORLD_HEIGHT, gl.NEAREST);
    this.pressureTex = this.createDataTexture(PRESSURE_W, PRESSURE_H, gl.LINEAR);

    // Half-res 448x256 JFA SDF + Radiance Cascades GI targets (distTarget stays NEAREST for 16-bit RG unpack!)
    this.jfaPing = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.NEAREST, false);
    this.jfaPong = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.NEAREST, false);
    this.distTarget = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.NEAREST, false);

    this.rcPing = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.LINEAR, this.usesFloatGI);
    this.rcPong = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.LINEAR, this.usesFloatGI);
    this.bounceTarget = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.LINEAR, this.usesFloatGI);
    this.activeGiTarget = this.rcPing;

    this.bloomA = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.LINEAR, false);
    this.bloomB = this.createFboTarget(GI_WIDTH, GI_HEIGHT, gl.LINEAR, false);

    this.jfaInitProg = this.createProgram(JFA_INIT_FRAG, 'jfaInit');
    this.jfaStepProg = this.createProgram(JFA_STEP_FRAG, 'jfaStep');
    this.jfaDistProg = this.createProgram(JFA_DISTANCE_FRAG, 'jfaDist');
    this.rcProg = this.createProgram(RADIANCE_CASCADE_FRAG, 'radianceCascade');
    this.bloomExtractProg = this.createProgram(BLOOM_EXTRACT_FRAG, 'bloomExtract');
    this.bloomBlurProg = this.createProgram(BLOOM_BLUR_FRAG, 'bloomBlur');
    this.compositeProg = this.createProgram(LIGHTING_COMPOSITE_FRAG, 'composite');
  }

  private uploadSimTextures(sim: SimulationEngine): void {
    const { gl } = this;
    const reg = sim.registry;
    const { matId, temp, colorVar, charge, ph, energy, frozenMask } = sim.grid;
    const palette = reg.paletteRGB;
    const litmusId = reg.getId('litmus');

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      const dstY = WORLD_HEIGHT - 1 - y;
      const srcRow = y * WORLD_WIDTH;
      const dstRow = dstY * WORLD_WIDTH;

      for (let x = 0; x < WORLD_WIDTH; x++) {
        const si = srcRow + x;
        const di4 = (dstRow + x) * 4;
        const m = matId[si];
        const isFrozenBit = frozenMask[si] ? 128 : 0;

        if (m === 0) {
          this.albedoBuf[di4] = 0;
          this.albedoBuf[di4 + 1] = 0;
          this.albedoBuf[di4 + 2] = 0;
          this.albedoBuf[di4 + 3] = 0;

          this.emissionBuf[di4] = 0;
          this.emissionBuf[di4 + 1] = 0;
          this.emissionBuf[di4 + 2] = 0;
          this.emissionBuf[di4 + 3] = 0;

          this.metaBuf[di4] = 0;
          this.metaBuf[di4 + 1] = 255;
          const tNorm = Math.max(0, Math.min(255, ((temp[si] + 200) / 2700) * 255)) | 0;
          this.metaBuf[di4 + 2] = tNorm;
          this.metaBuf[di4 + 3] = 0;

          this.auxBuf[di4] = 0;
          this.auxBuf[di4 + 1] = 0;
          this.auxBuf[di4 + 2] = 0;
          this.auxBuf[di4 + 3] = isFrozenBit;
          continue;
        }

        const cv = colorVar[si];
        const shade = cv & 3;
        const grain = (((cv >> 2) & 15) - 7) * 1.6;
        const pBase = (m * 4 + shade) * 3;

        let r = Math.max(0, Math.min(255, palette[pBase] + grain)) | 0;
        let g = Math.max(0, Math.min(255, palette[pBase + 1] + grain)) | 0;
        let b = Math.max(0, Math.min(255, palette[pBase + 2] + grain)) | 0;
        if (m === litmusId) {
          const pVal = ph[si];
          if (pVal < 60) {
            r = 232;
            g = 68;
            b = 82;
          } else if (pVal > 80) {
            r = 56;
            g = 126;
            b = 236;
          } else {
            r = 126;
            g = 108;
            b = 206;
          }
        }
        const a = Math.max(0, Math.min(255, (reg.opacity[m] * 255) | 0));

        this.albedoBuf[di4] = r;
        this.albedoBuf[di4 + 1] = g;
        this.albedoBuf[di4 + 2] = b;
        this.albedoBuf[di4 + 3] = a;

        let er = reg.emitR[m];
        let eg = reg.emitG[m];
        let eb = reg.emitB[m];

        const chg = charge[si];
        if (chg > 10) {
          const cf = chg / 255;
          er += reg.emitChargeR[m] * cf;
          eg += reg.emitChargeG[m] * cf;
          eb += reg.emitChargeB[m] * cf;
        }

        const cellTemp = temp[si];
        if (reg.blackbody[m] && cellTemp >= 525) {
          const [br, bg, bb] = sampleBlackbody(cellTemp);
          er = Math.max(er, br);
          eg = Math.max(eg, bg);
          eb = Math.max(eb, bb);
        }

        this.emissionBuf[di4] = Math.min(255, (er * 0.25 * 255) | 0);
        this.emissionBuf[di4 + 1] = Math.min(255, (eg * 0.25 * 255) | 0);
        this.emissionBuf[di4 + 2] = Math.min(255, (eb * 0.25 * 255) | 0);
        this.emissionBuf[di4 + 3] = a;

        this.metaBuf[di4] = (reg.metallic[m] * 255) | 0;
        this.metaBuf[di4 + 1] = (reg.roughness[m] * 255) | 0;
        this.metaBuf[di4 + 2] = Math.max(0, Math.min(255, ((cellTemp + 200) / 2700) * 255)) | 0;
        this.metaBuf[di4 + 3] = chg;

        const eBoost = energy[si] > 180 ? 1 : 0;
        this.auxBuf[di4] = Math.min(255, Math.round((reg.uvR[m] + eBoost * 0.55) * 255));
        this.auxBuf[di4 + 1] = Math.min(255, Math.round((reg.uvG[m] + eBoost * 0.2) * 255));
        this.auxBuf[di4 + 2] = Math.min(255, Math.round((reg.uvB[m] + eBoost * 0.65) * 255));
        const xDens = Math.min(127, Math.round((Math.log1p(Math.max(0, reg.density[m])) / Math.log1p(22000)) * 127));
        this.auxBuf[di4 + 3] = isFrozenBit | xDens;
      }
    }

    const pf = sim.pressure;
    for (let y = 0; y < PRESSURE_H; y++) {
      const dstY = PRESSURE_H - 1 - y;
      for (let x = 0; x < PRESSURE_W; x++) {
        const si = y * PRESSURE_W + x;
        const di4 = (dstY * PRESSURE_W + x) * 4;
        this.pressureBuf[di4] = Math.max(0, Math.min(255, 127 + pf.vx[si] * 14)) | 0;
        this.pressureBuf[di4 + 1] = Math.max(0, Math.min(255, 127 + pf.vy[si] * 14)) | 0;
        this.pressureBuf[di4 + 2] = Math.max(0, Math.min(255, 127 + pf.pressure[si] * 4)) | 0;
        this.pressureBuf[di4 + 3] = pf.solid[si] ? 255 : Math.min(254, Math.round(Math.abs(pf.shock[si]) * 18));
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, this.albedoTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WORLD_WIDTH, WORLD_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, this.albedoBuf);

    gl.bindTexture(gl.TEXTURE_2D, this.emissionTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WORLD_WIDTH, WORLD_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, this.emissionBuf);

    gl.bindTexture(gl.TEXTURE_2D, this.metaTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WORLD_WIDTH, WORLD_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, this.metaBuf);

    gl.bindTexture(gl.TEXTURE_2D, this.auxTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WORLD_WIDTH, WORLD_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, this.auxBuf);

    gl.bindTexture(gl.TEXTURE_2D, this.pressureTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PRESSURE_W, PRESSURE_H, gl.RGBA, gl.UNSIGNED_BYTE, this.pressureBuf);
  }

  private bindTex(unit: number, tex: WebGLTexture, uniformLoc: WebGLUniformLocation | null): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (uniformLoc) gl.uniform1i(uniformLoc, unit);
  }

  private drawPass(target: FboTarget | null, width: number, height: number): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  public render(
    sim: SimulationEngine,
    viewMode: ViewMode,
    lighting: LightingSettings,
    canvasWidth: number,
    canvasHeight: number
  ): void {
    const { gl } = this;
    this.uploadSimTextures(sim);
    gl.bindVertexArray(this.vao);

    // === PASS 1: Half-Res 448x256 JFA Distance Field (9 step passes) ===
    gl.useProgram(this.jfaInitProg);
    this.bindTex(0, this.albedoTex, gl.getUniformLocation(this.jfaInitProg, 'uAlbedoTex'));
    this.bindTex(1, this.emissionTex, gl.getUniformLocation(this.jfaInitProg, 'uEmissionTex'));
    gl.uniform2f(gl.getUniformLocation(this.jfaInitProg, 'uResolution'), GI_WIDTH, GI_HEIGHT);
    gl.uniform2f(gl.getUniformLocation(this.jfaInitProg, 'uFullResolution'), WORLD_WIDTH, WORLD_HEIGHT);
    this.drawPass(this.jfaPing, GI_WIDTH, GI_HEIGHT);

    gl.useProgram(this.jfaStepProg);
    const stepTexLoc = gl.getUniformLocation(this.jfaStepProg, 'uJfaTex');
    const stepResLoc = gl.getUniformLocation(this.jfaStepProg, 'uResolution');
    const stepValLoc = gl.getUniformLocation(this.jfaStepProg, 'uStep');
    gl.uniform2f(stepResLoc, GI_WIDTH, GI_HEIGHT);

    let readJfa = this.jfaPing;
    let writeJfa = this.jfaPong;
    let jfaStart = 1;
    while (jfaStart * 2 < Math.max(GI_WIDTH, GI_HEIGHT)) {
      jfaStart <<= 1;
    }
    for (let step = jfaStart; step >= 1; step >>= 1) {
      this.bindTex(0, readJfa.tex, stepTexLoc);
      gl.uniform1f(stepValLoc, step);
      this.drawPass(writeJfa, GI_WIDTH, GI_HEIGHT);
      const tmp = readJfa;
      readJfa = writeJfa;
      writeJfa = tmp;
    }

    gl.useProgram(this.jfaDistProg);
    this.bindTex(0, readJfa.tex, gl.getUniformLocation(this.jfaDistProg, 'uJfaTex'));
    this.bindTex(1, this.albedoTex, gl.getUniformLocation(this.jfaDistProg, 'uAlbedoTex'));
    gl.uniform2f(gl.getUniformLocation(this.jfaDistProg, 'uResolution'), GI_WIDTH, GI_HEIGHT);
    this.drawPass(this.distTarget, GI_WIDTH, GI_HEIGHT);

    // === PASS 2: 5-Cascade Half-Res 2D Radiance Cascades Global Illumination ===
    gl.useProgram(this.rcProg);
    this.bindTex(0, this.albedoTex, gl.getUniformLocation(this.rcProg, 'uAlbedoTex'));
    this.bindTex(1, this.emissionTex, gl.getUniformLocation(this.rcProg, 'uEmissionTex'));
    this.bindTex(2, this.distTarget.tex, gl.getUniformLocation(this.rcProg, 'uDistTex'));
    this.bindTex(4, this.bounceTarget.tex, gl.getUniformLocation(this.rcProg, 'uBounceTex'));

    const prevCascLoc = gl.getUniformLocation(this.rcProg, 'uPrevCascadeTex');
    const cIdxLoc = gl.getUniformLocation(this.rcProg, 'uCascadeIndex');
    gl.uniform2f(gl.getUniformLocation(this.rcProg, 'uResolution'), GI_WIDTH, GI_HEIGHT);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uCascadeCount'), 5.0);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uIntervalLength'), lighting.intervalLength);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uIntervalOverlap'), lighting.intervalOverlap);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uSunAngle'), lighting.sunAngle);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uSkyIntensity'), lighting.skyIntensity);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uBounceStrength'), lighting.bounceStrength);
    gl.uniform1f(gl.getUniformLocation(this.rcProg, 'uPackScale'), this.packScale);

    let rcRead = this.rcPing;
    let rcWrite = this.rcPong;
    for (let c = 4; c >= 0; c--) {
      this.bindTex(3, rcRead.tex, prevCascLoc);
      gl.uniform1f(cIdxLoc, c);
      this.drawPass(rcWrite, GI_WIDTH, GI_HEIGHT);
      const tmp = rcRead;
      rcRead = rcWrite;
      rcWrite = tmp;
    }

    const tempSwap = this.bounceTarget;
    this.bounceTarget = rcRead;
    if (rcRead === this.rcPing) {
      this.rcPing = tempSwap;
    } else {
      this.rcPong = tempSwap;
    }
    this.activeGiTarget = this.bounceTarget;

    // === PASS 3: Half-Res Separable HDR Bloom ===
    gl.useProgram(this.bloomExtractProg);
    this.bindTex(0, this.emissionTex, gl.getUniformLocation(this.bloomExtractProg, 'uEmissionTex'));
    this.bindTex(1, this.activeGiTarget.tex, gl.getUniformLocation(this.bloomExtractProg, 'uGiTex'));
    gl.uniform1f(gl.getUniformLocation(this.bloomExtractProg, 'uPackScale'), this.packScale);
    this.drawPass(this.bloomA, this.bloomA.width, this.bloomA.height);

    gl.useProgram(this.bloomBlurProg);
    const blurTexLoc = gl.getUniformLocation(this.bloomBlurProg, 'uTex');
    const blurDirLoc = gl.getUniformLocation(this.bloomBlurProg, 'uDirection');

    this.bindTex(0, this.bloomA.tex, blurTexLoc);
    gl.uniform2f(blurDirLoc, 1.0 / this.bloomA.width, 0.0);
    this.drawPass(this.bloomB, this.bloomB.width, this.bloomB.height);

    this.bindTex(0, this.bloomB.tex, blurTexLoc);
    gl.uniform2f(blurDirLoc, 0.0, 1.0 / this.bloomB.height);
    this.drawPass(this.bloomA, this.bloomA.width, this.bloomA.height);

    // === PASS 4: Full-Res Deferred Composite & Tone Mapping ===
    gl.useProgram(this.compositeProg);
    this.bindTex(0, this.albedoTex, gl.getUniformLocation(this.compositeProg, 'uAlbedoTex'));
    this.bindTex(1, this.emissionTex, gl.getUniformLocation(this.compositeProg, 'uEmissionTex'));
    this.bindTex(2, this.metaTex, gl.getUniformLocation(this.compositeProg, 'uMetaTex'));
    this.bindTex(3, this.distTarget.tex, gl.getUniformLocation(this.compositeProg, 'uDistTex'));
    this.bindTex(4, this.activeGiTarget.tex, gl.getUniformLocation(this.compositeProg, 'uGiTex'));
    this.bindTex(5, this.bloomA.tex, gl.getUniformLocation(this.compositeProg, 'uBloomTex'));
    this.bindTex(6, this.pressureTex, gl.getUniformLocation(this.compositeProg, 'uPressureTex'));
    this.bindTex(7, this.auxTex, gl.getUniformLocation(this.compositeProg, 'uAuxTex'));

    gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uResolution'), WORLD_WIDTH, WORLD_HEIGHT);
    gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uViewMode'), VIEW_MODE_INDEX[viewMode]);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uPackScale'), this.packScale);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uAmbientFloor'), lighting.ambientFloor);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uNormalStrength'), lighting.normalStrength);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uBloomIntensity'), lighting.bloomIntensity);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uExposure'), lighting.exposure);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uSunAngle'), lighting.sunAngle);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uSkyIntensity'), lighting.skyIntensity);
    gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uShadowDepth'), lighting.shadowDepth ?? 0.48);
    gl.uniform1i(
      gl.getUniformLocation(this.compositeProg, 'uBackdropMode'),
      BACKDROP_INDEX[lighting.backdrop ?? 'alpine_golden']
    );

    this.drawPass(null, canvasWidth, canvasHeight);
  }

  public dispose(): void {
    const { gl } = this;
    gl.deleteTexture(this.albedoTex);
    gl.deleteTexture(this.emissionTex);
    gl.deleteTexture(this.metaTex);
    gl.deleteTexture(this.auxTex);
    gl.deleteTexture(this.pressureTex);
    for (const t of [this.jfaPing, this.jfaPong, this.distTarget, this.rcPing, this.rcPong, this.bounceTarget, this.bloomA, this.bloomB]) {
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    }
    gl.deleteVertexArray(this.vao);
  }
}
