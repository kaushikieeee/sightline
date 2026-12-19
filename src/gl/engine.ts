/**
 * @fileoverview Multi-pass WebGL2/WebGL1 optical processing engine for Sightline.
 * Manages shader compilation, offscreen framebuffer targets, temporal accumulation,
 * airlight telemetry readback, structural abstraction passes, and diagnostic compositing.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import type {
  FrameTelemetry,
  MountTransform,
  OpticalParams,
  ResolutionTier,
  ViewMode,
} from '../types/pipeline';
import { analyzeLuminanceBuffer } from './airlight';
import {
  FS_BLUR,
  FS_COMPOSITE,
  FS_CONDITION_ACC,
  FS_COPY,
  FS_DEHAZE,
  FS_DOG_RIDGE,
  FS_DOWN_DEV,
  FS_DOWN_STATS,
  FS_ETF_FLOW,
  FS_FLOW_BILATERAL,
  FS_RAW_ALIGNED,
  FS_STRUCTURE_TENSOR,
  FS_TOON_SYNTH,
  VS_QUAD,
} from './shaders';

interface CompiledProgram {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

interface RenderTarget {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
}

interface BufferPool {
  rawAligned: RenderTarget;
  accA: RenderTarget;
  accB: RenderTarget;
  mean: RenderTarget;
  meanTmp: RenderTarget;
  dev: RenderTarget;
  devTmp: RenderTarget;
  dehazed: RenderTarget;
  toonOut: RenderTarget;
  halfA: RenderTarget;
  halfB: RenderTarget;
  st: RenderTarget;
  stTmp: RenderTarget;
  edgeA: RenderTarget;
  edgeB: RenderTarget;
}

export type FrameSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

const VIEW_MODE_INDEX: Record<ViewMode, number> = {
  enhanced: 0,
  'split-v': 1,
  'split-h': 2,
  quad: 3,
  transmission: 4,
  edges: 5,
  raw: 6,
};

/**
 * High-performance GPU optical pipeline executing atmospheric dehazing,
 * local contrast recovery, road-edge detection, and diagnostic visualization.
 */
export class SightlineEngine {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private webglVersion: 1 | 2 = 1;

  private programs: Record<string, CompiledProgram> = {};
  private quadBuffer: WebGLBuffer | null = null;
  private sourceTex: WebGLTexture | null = null;
  private pool: BufferPool | null = null;

  private width = 0;
  private height = 0;
  private statsW = 0;
  private statsH = 0;
  private halfW = 0;
  private halfH = 0;

  private resetAccumulation = true;
  private airlight = -1;
  private frameIndex = 0;
  private readbackBuf: Uint8Array | null = null;
  private histogram = new Uint32Array(256);

  private meanLuminance = 0;
  private meanDarkChannel = 0;
  private shadowClipPct = 0;
  private highlightClipPct = 0;
  private maxHistBin = 1;

  private fps = 0;
  private frameTimeMs = 0;
  private fpsFrames = 0;
  private fpsWindowStart = performance.now();
  private governorScale = 1.0;

  /**
   * Initializes the WebGL optical pipeline bound to the target `<canvas>`.
   *
   * @param {HTMLCanvasElement} canvas - Viewport canvas element.
   * @throws {Error} When neither WebGL2 nor WebGL1 is available or shader compilation fails.
   */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initContext();
  }

  private initContext(): void {
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    };

    const gl2 = this.canvas.getContext('webgl2', attrs);
    if (gl2) {
      this.gl = gl2;
      this.webglVersion = 2;
    } else {
      const gl1 =
        this.canvas.getContext('webgl', attrs) ||
        (this.canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);
      this.gl = gl1;
      this.webglVersion = 1;
    }

    if (!this.gl) {
      throw new Error('WebGL is unavailable on this browser or hardware.');
    }

    const gl = this.gl;
    this.programs = {
      condAcc: this.buildProgram(FS_CONDITION_ACC),
      rawAligned: this.buildProgram(FS_RAW_ALIGNED),
      downStats: this.buildProgram(FS_DOWN_STATS),
      downDev: this.buildProgram(FS_DOWN_DEV),
      blur: this.buildProgram(FS_BLUR),
      dehaze: this.buildProgram(FS_DEHAZE),
      copy: this.buildProgram(FS_COPY),
      st: this.buildProgram(FS_STRUCTURE_TENSOR),
      bilat: this.buildProgram(FS_FLOW_BILATERAL),
      dog: this.buildProgram(FS_DOG_RIDGE),
      flow: this.buildProgram(FS_ETF_FLOW),
      toon: this.buildProgram(FS_TOON_SYNTH),
      composite: this.buildProgram(FS_COMPOSITE),
    };

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    this.sourceTex = this.createTexture(0, 0);
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl!;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Unable to allocate WebGL shader.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(`GLSL compile failure: ${log}`);
    }
    return shader;
  }

  private buildProgram(fragmentSource: string): CompiledProgram {
    const gl = this.gl!;
    const vs = this.compileShader(gl.VERTEX_SHADER, VS_QUAD);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) throw new Error('Unable to allocate WebGL program.');

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'Unknown link failure';
      gl.deleteProgram(program);
      throw new Error(`GLSL link failure: ${log}`);
    }

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) {
        uniforms[info.name] = gl.getUniformLocation(program, info.name);
      }
    }

    return { program, uniforms };
  }

  private createTexture(w: number, h: number): WebGLTexture {
    const gl = this.gl!;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGL texture.');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (w > 0 && h > 0) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    return tex;
  }

  private createTarget(w: number, h: number): RenderTarget {
    const gl = this.gl!;
    const texture = this.createTexture(w, h);
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('Failed to create WebGL framebuffer.');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, fbo, width: w, height: h };
  }

  private destroyTarget(target?: RenderTarget): void {
    if (!target || !this.gl) return;
    this.gl.deleteTexture(target.texture);
    this.gl.deleteFramebuffer(target.fbo);
  }

  private allocatePool(w: number, h: number): void {
    if (this.pool) {
      Object.values(this.pool).forEach((t) => this.destroyTarget(t as RenderTarget));
    }
    this.width = w;
    this.height = h;
    this.statsW = Math.max(1, Math.ceil(w / 8));
    this.statsH = Math.max(1, Math.ceil(h / 8));
    this.halfW = Math.max(1, Math.ceil(w / 2));
    this.halfH = Math.max(1, Math.ceil(h / 2));

    this.pool = {
      rawAligned: this.createTarget(w, h),
      accA: this.createTarget(w, h),
      accB: this.createTarget(w, h),
      mean: this.createTarget(this.statsW, this.statsH),
      meanTmp: this.createTarget(this.statsW, this.statsH),
      dev: this.createTarget(this.statsW, this.statsH),
      devTmp: this.createTarget(this.statsW, this.statsH),
      dehazed: this.createTarget(w, h),
      toonOut: this.createTarget(w, h),
      halfA: this.createTarget(this.halfW, this.halfH),
      halfB: this.createTarget(this.halfW, this.halfH),
      st: this.createTarget(this.halfW, this.halfH),
      stTmp: this.createTarget(this.halfW, this.halfH),
      edgeA: this.createTarget(this.halfW, this.halfH),
      edgeB: this.createTarget(this.halfW, this.halfH),
    };

    this.canvas.width = w;
    this.canvas.height = h;
    this.readbackBuf = new Uint8Array(this.statsW * this.statsH * 4);
    this.resetAccumulation = true;
  }

  /**
   * Resets temporal accumulation history and airlight smoothing (called when switching inputs).
   */
  public resetHistory(): void {
    this.resetAccumulation = true;
    this.airlight = -1;
    this.governorScale = 1.0;
  }

  private bindTex(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null): void {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (loc !== null) gl.uniform1i(loc, unit);
  }

  private bindTarget(target: RenderTarget | null): void {
    const gl = this.gl!;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.width, target.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.width, this.height);
    }
  }

  private drawQuad(): void {
    this.gl!.drawArrays(this.gl!.TRIANGLE_STRIP, 0, 4);
  }

  private blurTarget(a: RenderTarget, tmp: RenderTarget, passes: number): void {
    const gl = this.gl!;
    const p = this.programs.blur;
    gl.useProgram(p.program);
    const count = Math.max(1, Math.min(5, Math.round(passes)));
    for (let i = 0; i < count; i++) {
      this.bindTarget(tmp);
      this.bindTex(0, a.texture, p.uniforms.uSrc);
      gl.uniform2f(p.uniforms.uDir, 1 / a.width, 0);
      this.drawQuad();

      this.bindTarget(a);
      this.bindTex(0, tmp.texture, p.uniforms.uSrc);
      gl.uniform2f(p.uniforms.uDir, 0, 1 / a.height);
      this.drawQuad();
    }
  }

  private computeSourceDimensions(
    source: FrameSource,
    maxTier: ResolutionTier,
    rotation: 0 | 90 | 180 | 270
  ): [number, number] | null {
    let sw = 0;
    let sh = 0;
    if (source instanceof HTMLVideoElement) {
      if (source.readyState < 2) return null;
      sw = source.videoWidth;
      sh = source.videoHeight;
    } else if (source instanceof HTMLImageElement) {
      sw = source.naturalWidth;
      sh = source.naturalHeight;
    } else {
      sw = source.width;
      sh = source.height;
    }
    if (!sw || !sh) return null;

    if (rotation === 90 || rotation === 270) {
      const tmp = sw;
      sw = sh;
      sh = tmp;
    }

    const effectiveMax = Math.max(320, Math.round(maxTier * this.governorScale));
    const scale = Math.min(1, effectiveMax / Math.max(sw, sh));
    return [Math.max(16, Math.round(sw * scale)), Math.max(16, Math.round(sh * scale))];
  }

  private computeDividerHalfWidth(): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const dispScale =
      Math.min(
        (rect.width || this.width) / Math.max(1, this.width),
        (rect.height || this.height) / Math.max(1, this.height)
      ) || 1;
    const px = Math.max(1, 1.25 / dispScale);
    return [px / Math.max(1, this.width), px / Math.max(1, this.height)];
  }

  /**
   * Executes the full multi-pass optical pipeline for a single frame.
   *
   * @param {FrameSource} source - Active video, image, or synthetic canvas source.
   * @param {OpticalParams} params - Current 42-parameter optical configuration.
   * @param {ViewMode} viewMode - Viewport / diagnostic display mode.
   * @param {number} splitPos - Split divider position in `[0, 1]`.
   * @param {ResolutionTier} resolutionTier - Maximum internal resolution tier.
   * @param {boolean} autoFpsGovernor - Dynamically adjusts internal resolution if FPS drops.
   * @param {MountTransform} mount - Physical rotation/mirror transforms.
   * @param {boolean} [forceRawPeek=false] - Temporary hold-to-peek raw override.
   * @returns {boolean} True if a frame was rendered.
   */
  public renderFrame(
    source: FrameSource,
    params: OpticalParams,
    viewMode: ViewMode,
    splitPos: number,
    resolutionTier: ResolutionTier,
    autoFpsGovernor: boolean,
    mount: MountTransform,
    forceRawPeek = false
  ): boolean {
    const gl = this.gl;
    if (!gl || !this.sourceTex) return false;

    const dims = this.computeSourceDimensions(source, resolutionTier, mount.rotation);
    if (!dims) return false;

    const t0 = performance.now();

    if (!this.pool || dims[0] !== this.width || dims[1] !== this.height) {
      this.allocatePool(dims[0], dims[1]);
    }
    const B = this.pool!;

    // Upload raw frame into sourceTex
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    const rotIndex = mount.rotation === 90 ? 1 : mount.rotation === 180 ? 2 : mount.rotation === 270 ? 3 : 0;
    const flipX = mount.windshieldHudMirror ? 1 : 0;
    const flipY = mount.flipVertical ? 1 : 0;

    // Pass 0A: Conditioned raw frame (for aligned split/quad/bypass comparisons)
    {
      const p = this.programs.rawAligned;
      gl.useProgram(p.program);
      this.bindTarget(B.rawAligned);
      this.bindTex(0, this.sourceTex, p.uniforms.uFrame);
      gl.uniform1f(p.uniforms.uZoom, params.zoom);
      gl.uniform2f(p.uniforms.uPan, params.panX, params.panY);
      gl.uniform1f(p.uniforms.uFlipX, flipX);
      gl.uniform1f(p.uniforms.uFlipY, flipY);
      gl.uniform1f(p.uniforms.uRot, rotIndex);
      this.drawQuad();
    }

    // Pass 0B: Glare soft-knee + Motion-gated temporal accumulation
    {
      const p = this.programs.condAcc;
      gl.useProgram(p.program);
      this.bindTarget(B.accB);
      this.bindTex(0, this.sourceTex, p.uniforms.uFrame);
      this.bindTex(1, B.accA.texture, p.uniforms.uPrev);
      gl.uniform1f(p.uniforms.uNr, params.nr);
      gl.uniform1f(p.uniforms.uMotionGate, params.motionGate);
      gl.uniform1f(p.uniforms.uReset, this.resetAccumulation ? 1 : 0);
      gl.uniform1f(p.uniforms.uGlareSuppress, params.glareSuppress);
      gl.uniform1f(p.uniforms.uGlareThreshold, params.glareThreshold);
      gl.uniform1f(p.uniforms.uZoom, params.zoom);
      gl.uniform2f(p.uniforms.uPan, params.panX, params.panY);
      gl.uniform1f(p.uniforms.uFlipX, flipX);
      gl.uniform1f(p.uniforms.uFlipY, flipY);
      gl.uniform1f(p.uniforms.uRot, rotIndex);
      this.drawQuad();

      const swap = B.accA;
      B.accA = B.accB;
      B.accB = swap;
      this.resetAccumulation = false;
    }

    const acc = B.accA;

    // Pass 1: 1/8-res Dark Channel + Local Mean Luminance
    {
      const p = this.programs.downStats;
      gl.useProgram(p.program);
      this.bindTarget(B.mean);
      this.bindTex(0, acc.texture, p.uniforms.uSrc);
      gl.uniform2f(p.uniforms.uTs, 1 / this.width, 1 / this.height);
      this.drawQuad();
      this.blurTarget(B.mean, B.meanTmp, params.patchPasses);
    }

    // Pass 2: 1/8-res Local Luminance Deviation
    {
      const p = this.programs.downDev;
      gl.useProgram(p.program);
      this.bindTarget(B.dev);
      this.bindTex(0, acc.texture, p.uniforms.uSrc);
      this.bindTex(1, B.mean.texture, p.uniforms.uMean);
      gl.uniform2f(p.uniforms.uTs, 1 / this.width, 1 / this.height);
      this.drawQuad();
      this.blurTarget(B.dev, B.devTmp, params.patchPasses);
    }

    // Telemetry & Airlight readback every 5 frames
    if (this.airlight < 0 || this.frameIndex % 5 === 0) {
      this.updateRadiometricTelemetry(params);
    }
    this.frameIndex++;

    const effectiveAirlight = params.autoAirlight >= 0.5 ? this.airlight : params.manualAirlight;
    const isToon = params.toon >= 0.5;

    // Pass 3: Core Dehazing, Tone Curve & Multi-Operator Road Edge Detection
    {
      const p = this.programs.dehaze;
      gl.useProgram(p.program);
      this.bindTarget(B.dehazed);
      this.bindTex(0, acc.texture, p.uniforms.uAcc);
      this.bindTex(1, B.mean.texture, p.uniforms.uMean);
      this.bindTex(2, B.dev.texture, p.uniforms.uDev);
      gl.uniform2f(p.uniforms.uTs, 1 / this.width, 1 / this.height);
      gl.uniform1f(p.uniforms.uA, effectiveAirlight);

      gl.uniform1f(p.uniforms.p_omega, params.omega);
      gl.uniform1f(p.uniforms.p_tFloor, params.tFloor);
      gl.uniform1f(p.uniforms.p_cgain, params.cgain);
      gl.uniform1f(p.uniforms.p_flat, params.flat);
      gl.uniform1f(p.uniforms.p_midtone, params.midtone);
      gl.uniform1f(p.uniforms.p_sharpen, params.sharpen);
      gl.uniform1f(p.uniforms.p_sharpenRadius, params.sharpenRadius);
      gl.uniform1f(p.uniforms.p_expo, params.expo);
      gl.uniform1f(p.uniforms.p_gam, params.gam);
      gl.uniform1f(p.uniforms.p_scurve, params.scurve);
      gl.uniform1f(p.uniforms.p_shadows, params.shadows);
      gl.uniform1f(p.uniforms.p_highlights, params.highlights);
      gl.uniform1f(p.uniforms.p_blackPoint, params.blackPoint);
      gl.uniform1f(p.uniforms.p_whitePoint, params.whitePoint);
      gl.uniform1f(p.uniforms.p_vignette, params.vignette);
      gl.uniform1f(p.uniforms.p_dn, params.dn);
      gl.uniform1f(p.uniforms.p_edge, params.edge);
      gl.uniform1f(p.uniforms.p_edgeOp, params.edgeOp);
      gl.uniform1f(p.uniforms.p_edgeThresh, params.edgeThresh);
      gl.uniform1f(p.uniforms.p_edgeRadius, params.edgeRadius);
      gl.uniform1f(p.uniforms.p_edgeStyle, params.edgeStyle);
      gl.uniform1f(p.uniforms.p_horizonCut, params.horizonCut);
      gl.uniform1f(p.uniforms.p_corridorFocus, params.corridorFocus);
      gl.uniform1f(p.uniforms.p_mono, params.mono);
      gl.uniform1f(p.uniforms.p_invert, params.invert);
      gl.uniform1f(p.uniforms.uSkipEdgeApply, isToon ? 1 : 0);
      this.drawQuad();
    }

    // Optional Pass 4: Structural Abstraction / ETF Ink Mode
    let finalEnhancedTarget = B.dehazed;
    if (isToon) {
      this.runStructuralAbstraction(params);
      finalEnhancedTarget = B.toonOut;
    }

    // Pass 5: Final Viewport & Diagnostic Compositor to Screen
    {
      const p = this.programs.composite;
      const activeMode: ViewMode = forceRawPeek ? 'raw' : viewMode;
      const [lineWx, lineWy] = this.computeDividerHalfWidth();

      gl.useProgram(p.program);
      this.bindTarget(null);
      this.bindTex(0, finalEnhancedTarget.texture, p.uniforms.uEnh);
      this.bindTex(1, B.rawAligned.texture, p.uniforms.uRaw);
      this.bindTex(2, B.mean.texture, p.uniforms.uMean);
      gl.uniform1f(p.uniforms.uViewMode, VIEW_MODE_INDEX[activeMode]);
      gl.uniform1f(p.uniforms.uSplit, splitPos);
      gl.uniform2f(p.uniforms.uLineW, lineWx, lineWy);
      gl.uniform1f(p.uniforms.uOmega, params.omega);
      gl.uniform1f(p.uniforms.uTFloor, params.tFloor);
      gl.uniform1f(p.uniforms.uA, effectiveAirlight);
      gl.uniform1f(p.uniforms.uDither, params.dither);
      gl.uniform2f(p.uniforms.uRes, this.width, this.height);
      this.drawQuad();
    }

    // FPS & Adaptive Resolution Governor accounting
    const elapsed = performance.now() - t0;
    this.frameTimeMs = this.frameTimeMs === 0 ? elapsed : this.frameTimeMs * 0.85 + elapsed * 0.15;
    this.fpsFrames++;
    const now = performance.now();
    if (now - this.fpsWindowStart >= 1000) {
      this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsWindowStart));
      this.fpsFrames = 0;
      this.fpsWindowStart = now;

      if (autoFpsGovernor) {
        if (this.fps < 22 && this.governorScale > 0.6) {
          this.governorScale = Math.max(0.55, this.governorScale - 0.15);
        } else if (this.fps >= 52 && this.governorScale < 1.0) {
          this.governorScale = Math.min(1.0, this.governorScale + 0.15);
        }
      } else if (this.governorScale !== 1.0) {
        this.governorScale = 1.0;
      }
    }

    return true;
  }

  private runStructuralAbstraction(params: OpticalParams): void {
    const gl = this.gl!;
    const B = this.pool!;

    // Half-res copy
    {
      const p = this.programs.copy;
      gl.useProgram(p.program);
      this.bindTarget(B.halfA);
      this.bindTex(0, B.dehazed.texture, p.uniforms.uSrc);
      this.drawQuad();
    }

    // Structure tensor + Gaussian smoothing
    {
      const p = this.programs.st;
      gl.useProgram(p.program);
      this.bindTarget(B.st);
      this.bindTex(0, B.halfA.texture, p.uniforms.uSrc);
      gl.uniform2f(p.uniforms.uTs, 1 / this.halfW, 1 / this.halfH);
      this.drawQuad();
      this.blurTarget(B.st, B.stTmp, 1);
    }

    // Orientation-aligned bilateral filter (3 iterations across + along flow)
    {
      const p = this.programs.bilat;
      gl.useProgram(p.program);
      gl.uniform2f(p.uniforms.uTs, 1 / this.halfW, 1 / this.halfH);
      gl.uniform1f(p.uniforms.uSr, 0.03 + 0.22 * params.abst);
      for (let i = 0; i < 3; i++) {
        this.bindTarget(B.halfB);
        this.bindTex(0, B.halfA.texture, p.uniforms.uSrc);
        this.bindTex(1, B.st.texture, p.uniforms.uST);
        gl.uniform1f(p.uniforms.uAlong, 0);
        this.drawQuad();

        this.bindTarget(B.halfA);
        this.bindTex(0, B.halfB.texture, p.uniforms.uSrc);
        this.bindTex(1, B.st.texture, p.uniforms.uST);
        gl.uniform1f(p.uniforms.uAlong, 1);
        this.drawQuad();
      }
    }

    // DoG outlines + bright lane ridges -> ETF line integral convolution
    {
      const pDog = this.programs.dog;
      gl.useProgram(pDog.program);
      this.bindTarget(B.edgeA);
      this.bindTex(0, B.halfA.texture, pDog.uniforms.uSrc);
      this.bindTex(1, B.st.texture, pDog.uniforms.uST);
      gl.uniform2f(pDog.uniforms.uTs, 1 / this.halfW, 1 / this.halfH);
      this.drawQuad();

      const pFlow = this.programs.flow;
      gl.useProgram(pFlow.program);
      this.bindTarget(B.edgeB);
      this.bindTex(0, B.edgeA.texture, pFlow.uniforms.uSrc);
      this.bindTex(1, B.st.texture, pFlow.uniforms.uST);
      gl.uniform2f(pFlow.uniforms.uTs, 1 / this.halfW, 1 / this.halfH);
      this.drawQuad();
    }

    // Full-res quantized synthesis into B.toonOut
    {
      const p = this.programs.toon;
      gl.useProgram(p.program);
      this.bindTarget(B.toonOut);
      this.bindTex(0, B.halfA.texture, p.uniforms.uBase);
      this.bindTex(1, B.edgeB.texture, p.uniforms.uEdge);
      gl.uniform1f(p.uniforms.p_levels, Math.max(2, Math.round(params.levels)));
      gl.uniform1f(p.uniforms.p_ink, params.ink);
      gl.uniform1f(p.uniforms.p_edge, params.edge);
      gl.uniform1f(p.uniforms.p_mono, params.mono);
      gl.uniform1f(p.uniforms.p_invert, params.invert);
      gl.uniform1f(p.uniforms.p_horizonCut, params.horizonCut);
      this.drawQuad();
    }
  }

  private updateRadiometricTelemetry(params: OpticalParams): void {
    const gl = this.gl;
    if (!gl || !this.pool || !this.readbackBuf) return;

    this.bindTarget(this.pool.mean);
    gl.readPixels(0, 0, this.statsW, this.statsH, gl.RGBA, gl.UNSIGNED_BYTE, this.readbackBuf);

    const stats = analyzeLuminanceBuffer(
      this.readbackBuf,
      this.statsW,
      this.statsH,
      params.airlightPct,
      params.airlightRoi,
      this.histogram
    );

    this.airlight = this.airlight < 0 ? stats.airlight : 0.8 * this.airlight + 0.2 * stats.airlight;
    this.meanLuminance = stats.meanLuminance;
    this.shadowClipPct = stats.shadowClipPct;
    this.highlightClipPct = stats.highlightClipPct;
    this.maxHistBin = stats.maxHistBin;

    let darkSum = 0;
    const total = Math.max(1, this.statsW * this.statsH);
    for (let i = 0; i < total; i++) {
      darkSum += this.readbackBuf[i * 4] ?? 0;
    }
    this.meanDarkChannel = darkSum / (total * 255);
  }

  /**
   * Returns the latest 1/8-resolution RGBA readback buffer for zero-overhead on-device VRU detection.
   */
  public getStatsBuffer(): {
    rgba: Uint8Array;
    width: number;
    height: number;
    meanDarkChannel: number;
  } | null {
    if (!this.readbackBuf || this.statsW < 1 || this.statsH < 1) return null;
    return {
      rgba: this.readbackBuf,
      width: this.statsW,
      height: this.statsH,
      meanDarkChannel: this.meanDarkChannel,
    };
  }

  /**
   * Returns a snapshot of current pipeline telemetry for HUD display.
   *
   * @param {OpticalParams} params - Current optical parameters.
   * @returns {FrameTelemetry} Live frame metrics and 256-bin histogram reference.
   */
  public getTelemetry(params: OpticalParams): FrameTelemetry {
    const effectiveA =
      params.autoAirlight >= 0.5
        ? this.airlight < 0
          ? params.manualAirlight
          : this.airlight
        : params.manualAirlight;

    return {
      fps: this.fps,
      frameTimeMs: this.frameTimeMs,
      width: this.width,
      height: this.height,
      airlight: effectiveA,
      meanLuminance: this.meanLuminance,
      shadowClipPct: this.shadowClipPct,
      highlightClipPct: this.highlightClipPct,
      histogram: this.histogram,
      maxHistBin: this.maxHistBin,
      webglVersion: this.webglVersion,
    };
  }
}
