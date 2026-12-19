/**
 * @fileoverview GLSL ES 1.00 shader sources for Sightline's multi-pass WebGL optical pipeline.
 * Compatible with both WebGL2 and WebGL1 contexts across desktop and mobile GPUs.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export const VS_QUAD = `
attribute vec2 p;
varying vec2 v;
void main() {
  v = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const GLSL_HEADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;

float lum(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}
`;

/**
 * Pass 0: Optical UV Conditioning (Zoom, Pan, Mount Rotation/Flip),
 * Headlight Specular Glare Soft-Knee Compression, and Motion-Gated Temporal Accumulation.
 */
export const FS_CONDITION_ACC = GLSL_HEADER + `
uniform sampler2D uFrame;
uniform sampler2D uPrev;
uniform float uNr;
uniform float uMotionGate;
uniform float uReset;
uniform float uGlareSuppress;
uniform float uGlareThreshold;
uniform float uZoom;
uniform vec2 uPan;
uniform float uFlipX;
uniform float uFlipY;
uniform float uRot;

vec2 transformUv(vec2 uv) {
  vec2 c = uv - 0.5;
  // Quadrant rotation (0, 1=90deg, 2=180deg, 3=270deg)
  if (uRot > 2.5) {
    c = vec2(-c.y, c.x);
  } else if (uRot > 1.5) {
    c = -c;
  } else if (uRot > 0.5) {
    c = vec2(c.y, -c.x);
  }
  if (uFlipX > 0.5) c.x = -c.x;
  if (uFlipY > 0.5) c.y = -c.y;

  // Digital optical zoom & pan
  float z = max(1.0, uZoom);
  float maxShift = (z - 1.0) / (2.0 * z);
  vec2 shift = clamp(uPan, -1.0, 1.0) * maxShift;
  return clamp(c / z + 0.5 + shift, 0.0, 1.0);
}

void main() {
  vec2 uv = transformUv(v);
  vec3 raw = texture2D(uFrame, uv).rgb;

  // Soft-knee glare compression on localized headlight/streetlamp blooms
  if (uGlareSuppress > 0.001) {
    float Y = lum(raw);
    if (Y > uGlareThreshold) {
      float span = max(0.02, 1.0 - uGlareThreshold);
      float excess = (Y - uGlareThreshold) / span;
      float compressed = uGlareThreshold + span * (excess / (1.0 + excess * (1.0 + 3.0 * uGlareSuppress)));
      float targetY = mix(Y, compressed, uGlareSuppress);
      raw *= targetY / max(Y, 1e-4);
    }
  }

  if (uReset > 0.5 || uNr <= 0.001) {
    gl_FragColor = vec4(raw, 1.0);
    return;
  }

  vec3 prev = texture2D(uPrev, v).rgb;
  float diff = abs(lum(raw) - lum(prev));
  float gateCeil = mix(0.36, 0.035, uMotionGate);
  float motion = smoothstep(0.008, max(0.015, gateCeil), diff) * uMotionGate;
  float blendK = clamp((1.0 - uNr) + uNr * motion, 0.02, 1.0);
  gl_FragColor = vec4(mix(prev, raw, blendK), 1.0);
}
`;

/**
 * Raw conditioned copy (without temporal blur) so Split/Quad comparison shows properly aligned raw input.
 */
export const FS_RAW_ALIGNED = GLSL_HEADER + `
uniform sampler2D uFrame;
uniform float uZoom;
uniform vec2 uPan;
uniform float uFlipX;
uniform float uFlipY;
uniform float uRot;

vec2 transformUv(vec2 uv) {
  vec2 c = uv - 0.5;
  if (uRot > 2.5) c = vec2(-c.y, c.x);
  else if (uRot > 1.5) c = -c;
  else if (uRot > 0.5) c = vec2(c.y, -c.x);
  if (uFlipX > 0.5) c.x = -c.x;
  if (uFlipY > 0.5) c.y = -c.y;
  float z = max(1.0, uZoom);
  float maxShift = (z - 1.0) / (2.0 * z);
  vec2 shift = clamp(uPan, -1.0, 1.0) * maxShift;
  return clamp(c / z + 0.5 + shift, 0.0, 1.0);
}

void main() {
  gl_FragColor = vec4(texture2D(uFrame, transformUv(v)).rgb, 1.0);
}
`;

/**
 * Pass 1: 16 bilinear taps averaging an 8×8 source block into 1/8 resolution.
 * .r = Dark Channel min(R,G,B), .g = Local Mean Luminance.
 */
export const FS_DOWN_STATS = GLSL_HEADER + `
uniform sampler2D uSrc;
uniform vec2 uTs;
void main() {
  float darkSum = 0.0;
  float lumSum = 0.0;
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(float(i), float(j)) - 1.5) * 2.0;
      vec3 c = texture2D(uSrc, v + o * uTs).rgb;
      darkSum += min(c.r, min(c.g, c.b));
      lumSum += lum(c);
    }
  }
  gl_FragColor = vec4(darkSum / 16.0, lumSum / 16.0, 0.0, 1.0);
}
`;

/**
 * Pass 2: Local mean absolute luminance deviation at 1/8 resolution.
 */
export const FS_DOWN_DEV = GLSL_HEADER + `
uniform sampler2D uSrc;
uniform sampler2D uMean;
uniform vec2 uTs;
void main() {
  float devSum = 0.0;
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec2 uv = v + (vec2(float(i), float(j)) - 1.5) * 2.0 * uTs;
      devSum += abs(lum(texture2D(uSrc, uv).rgb) - texture2D(uMean, uv).g);
    }
  }
  gl_FragColor = vec4(clamp((devSum / 16.0) * 4.0, 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

/**
 * Separable 9-tap hardware-bilinear Gaussian blur.
 */
export const FS_BLUR = GLSL_HEADER + `
uniform sampler2D uSrc;
uniform vec2 uDir;
void main() {
  vec4 c = texture2D(uSrc, v) * 0.2270270;
  c += texture2D(uSrc, v + uDir * 1.3846154) * 0.3162162;
  c += texture2D(uSrc, v - uDir * 1.3846154) * 0.3162162;
  c += texture2D(uSrc, v + uDir * 3.2307692) * 0.0702703;
  c += texture2D(uSrc, v - uDir * 3.2307692) * 0.0702703;
  gl_FragColor = c;
}
`;

/**
 * Pass 3: Core Atmospheric Dehazing, Local Contrast Gain, Unsharp Micro-Clarity,
 * Tone Mapping (Exposure, Shadows/Highlights, Black/White Point, Gamma, S-Curve),
 * Vignette, and Multi-Operator Road Geometry Edge Finder.
 * Stores enhanced color in .rgb and normalized edge intensity in .a.
 */
export const FS_DEHAZE = GLSL_HEADER + `
uniform sampler2D uAcc;
uniform sampler2D uMean;
uniform sampler2D uDev;
uniform vec2 uTs;
uniform float uA;

uniform float p_omega;
uniform float p_tFloor;
uniform float p_cgain;
uniform float p_flat;
uniform float p_midtone;
uniform float p_sharpen;
uniform float p_sharpenRadius;
uniform float p_expo;
uniform float p_gam;
uniform float p_scurve;
uniform float p_shadows;
uniform float p_highlights;
uniform float p_blackPoint;
uniform float p_whitePoint;
uniform float p_vignette;
uniform float p_dn;
uniform float p_edge;
uniform float p_edgeOp;
uniform float p_edgeThresh;
uniform float p_edgeRadius;
uniform float p_edgeStyle;
uniform float p_horizonCut;
uniform float p_corridorFocus;
uniform float p_mono;
uniform float p_invert;
uniform float uSkipEdgeApply;

float sampleLuma(vec2 offset) {
  return lum(texture2D(uAcc, v + offset * uTs).rgb);
}

void main() {
  vec3 center = texture2D(uAcc, v).rgb;
  vec3 I = center;

  // Edge-aware spatial bilateral-lite 8-neighbor filter
  if (p_dn > 0.001) {
    float cL = lum(center);
    vec3 accCol = center;
    float wSum = 1.0;

    vec3 n0 = texture2D(uAcc, v + vec2( 2.0,  0.0) * uTs).rgb;
    vec3 n1 = texture2D(uAcc, v + vec2(-2.0,  0.0) * uTs).rgb;
    vec3 n2 = texture2D(uAcc, v + vec2( 0.0,  2.0) * uTs).rgb;
    vec3 n3 = texture2D(uAcc, v + vec2( 0.0, -2.0) * uTs).rgb;
    vec3 n4 = texture2D(uAcc, v + vec2( 1.0,  1.0) * uTs).rgb;
    vec3 n5 = texture2D(uAcc, v + vec2(-1.0,  1.0) * uTs).rgb;
    vec3 n6 = texture2D(uAcc, v + vec2( 1.0, -1.0) * uTs).rgb;
    vec3 n7 = texture2D(uAcc, v + vec2(-1.0, -1.0) * uTs).rgb;

    float kRange = 36.0;
    float w0 = exp(-abs(lum(n0) - cL) * kRange); accCol += n0 * w0; wSum += w0;
    float w1 = exp(-abs(lum(n1) - cL) * kRange); accCol += n1 * w1; wSum += w1;
    float w2 = exp(-abs(lum(n2) - cL) * kRange); accCol += n2 * w2; wSum += w2;
    float w3 = exp(-abs(lum(n3) - cL) * kRange); accCol += n3 * w3; wSum += w3;
    float w4 = exp(-abs(lum(n4) - cL) * kRange); accCol += n4 * w4; wSum += w4;
    float w5 = exp(-abs(lum(n5) - cL) * kRange); accCol += n5 * w5; wSum += w5;
    float w6 = exp(-abs(lum(n6) - cL) * kRange); accCol += n6 * w6; wSum += w6;
    float w7 = exp(-abs(lum(n7) - cL) * kRange); accCol += n7 * w7; wSum += w7;

    I = mix(center, accCol / wSum, p_dn * 0.85);
  }

  float Y = lum(I);
  vec3 chroma = clamp(I / max(Y, 0.02), 0.0, 2.0);

  // Dark Channel Prior transmission & local adaptive contrast
  vec4 stats = texture2D(uMean, v);
  float dark = stats.r;
  float mean = stats.g;
  float dev = texture2D(uDev, v).r / 4.0;

  float t = clamp(1.0 - p_omega * dark / max(uA, 0.15), p_tFloor, 1.0);
  float J = (Y - uA) / t + uA;
  float mJ = (mean - uA) / t + uA;
  float dJ = dev / t;

  float lit = smoothstep(0.02, 0.11, mean);
  float gain = mix(1.0, clamp(0.075 / (dJ + 0.004), 1.0, p_cgain), lit);
  float mOut = mix(mJ, p_midtone, p_flat * lit);
  float Yo = mOut + (J - mJ) * gain;

  // Unsharp mask micro-clarity boost
  if (p_sharpen > 0.001) {
    float r = p_sharpenRadius;
    float blurY = 0.25 * (
      sampleLuma(vec2( r,  0.0)) +
      sampleLuma(vec2(-r,  0.0)) +
      sampleLuma(vec2( 0.0,  r)) +
      sampleLuma(vec2( 0.0, -r))
    );
    float highFreq = (Y - blurY) * min(gain, 4.0);
    Yo += highFreq * p_sharpen;
  }

  // Exposure & Shadow / Highlight recovery
  Yo = Yo * p_expo;
  if (abs(p_shadows) > 0.001) {
    float shMask = pow(clamp(1.0 - Yo, 0.0, 1.0), 2.0);
    Yo += p_shadows * 0.28 * shMask;
  }
  if (abs(p_highlights) > 0.001) {
    float hiMask = pow(clamp(Yo, 0.0, 1.0), 2.0);
    Yo += p_highlights * 0.28 * hiMask;
  }

  // Black/White point remap
  float bp = p_blackPoint;
  float wp = max(bp + 0.05, p_whitePoint);
  Yo = clamp((Yo - bp) / (wp - bp), 0.0, 1.0);

  // Power-law gamma
  Yo = pow(Yo, p_gam);

  // Sigmoidal S-curve contrast
  if (p_scurve > 0.001) {
    float s = Yo * Yo * (3.0 - 2.0 * Yo);
    Yo = mix(Yo, s, p_scurve);
  }

  // Peripheral vignette
  if (abs(p_vignette) > 0.001) {
    vec2 vc = v - 0.5;
    float dist2 = dot(vc, vc) * 2.2;
    Yo = clamp(Yo * (1.0 - p_vignette * dist2 * 0.65), 0.0, 1.0);
  }

  // Monochrome vs partial chroma reconstruction
  vec3 col = Yo * mix(vec3(1.0), chroma, 0.55 * (1.0 - p_mono));
  col = clamp(col, 0.0, 1.0);

  // Structural Road / Lane Edge Detection (always computed for diagnostic/radar views)
  float s = p_edgeRadius;
  float tl = sampleLuma(vec2(-s,  s)), tc = sampleLuma(vec2(0.0,  s)), tr = sampleLuma(vec2(s,  s));
  float ml = sampleLuma(vec2(-s, 0.0)), mc = Y,                        mr = sampleLuma(vec2(s, 0.0));
  float bl = sampleLuma(vec2(-s, -s)), bc = sampleLuma(vec2(0.0, -s)), br = sampleLuma(vec2(s, -s));

  float edgeRaw = 0.0;
  if (p_edgeOp < 0.5) {
    // Scharr 3x3 rotationally invariant operator (normalized by 16 vs Sobel's 4)
    float gx = (3.0 * tr + 10.0 * mr + 3.0 * br) - (3.0 * tl + 10.0 * ml + 3.0 * bl);
    float gy = (3.0 * tl + 10.0 * tc + 3.0 * tr) - (3.0 * bl + 10.0 * bc + 3.0 * br);
    edgeRaw = (length(vec2(gx, gy)) * 0.25) * gain;
  } else if (p_edgeOp < 1.5) {
    // Sobel 3x3 classic operator
    float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
    edgeRaw = length(vec2(gx, gy)) * gain;
  } else {
    // Symmetric bright-ridge detector tailored for painted lane lines
    float rH = max(0.0, min(mc - ml, mc - mr));
    float rV = max(0.0, min(mc - tc, mc - bc));
    float rD1 = max(0.0, min(mc - tl, mc - br));
    float rD2 = max(0.0, min(mc - tr, mc - bl));
    float rWide = max(0.0, min(mc - sampleLuma(vec2(-s * 2.4, 0.0)), mc - sampleLuma(vec2(s * 2.4, 0.0))));
    edgeRaw = max(max(max(rH, rV), max(rD1, rD2)), rWide) * 3.4 * gain;
  }

  // Horizon sky cutoff (v.y = 1.0 at top sky, 0.0 at bottom hood)
  float skyLimit = 1.0 - p_horizonCut;
  float horizonMask = p_horizonCut > 0.005
    ? 1.0 - smoothstep(max(0.05, skyLimit - 0.12), skyLimit, v.y)
    : 1.0;

  // Forward perspective lane trapezoid mask
  float roadProgress = clamp((1.0 - v.y) / max(0.2, 1.0 - p_horizonCut * 0.7), 0.0, 1.0);
  float halfCone = mix(0.16, 0.62, roadProgress);
  float corridor = 1.0 - smoothstep(halfCone, halfCone + 0.18, abs(v.x - 0.5));
  float spatialMask = horizonMask * mix(1.0, corridor, p_corridorFocus);

  float edgeMask = smoothstep(p_edgeThresh, p_edgeThresh + 0.28, edgeRaw) * lit * spatialMask;

  if (p_edge > 0.001 && uSkipEdgeApply < 0.5) {
    vec3 edgeTarget = vec3(1.0); // Pure White (#FFFFFF)
    if (p_edgeStyle > 1.5) {
      edgeTarget = vec3(0.0); // Pure Dark Ink (#000000)
    } else if (p_edgeStyle > 0.5) {
      edgeTarget = lum(col) > 0.52 ? vec3(0.0) : vec3(1.0); // Auto-invert monochrome contrast
    }
    col = mix(col, edgeTarget, edgeMask * p_edge);
  }

  if (p_invert > 0.5 && uSkipEdgeApply < 0.5) {
    col = 1.0 - col;
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(edgeMask, 0.0, 1.0));
}
`;

const TOON_HEADER = GLSL_HEADER + `
vec2 gradDir(vec4 t) {
  float E = t.r;
  float F = t.g * 2.0 - 1.0;
  float G = t.b;
  float d = sqrt((E - G) * (E - G) + 4.0 * F * F);
  float l1 = 0.5 * (E + G + d);
  vec2 g = vec2(l1 - G, F);
  float n = length(g);
  if (n < 1e-4) return E >= G ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  return g / n;
}
`;

export const FS_COPY = GLSL_HEADER + `
uniform sampler2D uSrc;
void main() {
  gl_FragColor = texture2D(uSrc, v);
}
`;

/**
 * Structure Tensor (E, F, G) from 3×3 Sobel gradients at 1/2 resolution.
 */
export const FS_STRUCTURE_TENSOR = GLSL_HEADER + `
uniform sampler2D uSrc;
uniform vec2 uTs;
float L(vec2 o) { return lum(texture2D(uSrc, v + o * uTs).rgb); }
void main() {
  float tl = L(vec2(-1.0,  1.0)), tc = L(vec2(0.0,  1.0)), tr = L(vec2(1.0,  1.0));
  float ml = L(vec2(-1.0,  0.0)),                          mr = L(vec2(1.0,  0.0));
  float bl = L(vec2(-1.0, -1.0)), bc = L(vec2(0.0, -1.0)), br = L(vec2(1.0, -1.0));
  vec2 g = vec2((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl),
                (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br));
  float m = length(g);
  vec2 u = m > 1e-5 ? (g / m) * sqrt(clamp(m * 4.0, 0.0, 1.0)) : vec2(0.0);
  gl_FragColor = vec4(u.x * u.x, u.x * u.y * 0.5 + 0.5, u.y * u.y, 1.0);
}
`;

/**
 * Orientation-aligned separable bilateral filter along/across structure-tensor eigenvectors.
 */
export const FS_FLOW_BILATERAL = TOON_HEADER + `
uniform sampler2D uSrc;
uniform sampler2D uST;
uniform vec2 uTs;
uniform float uAlong;
uniform float uSr;
void main() {
  vec2 g = gradDir(texture2D(uST, v));
  vec2 d = uAlong > 0.5 ? vec2(-g.y, g.x) : g;
  float st = uAlong > 0.5 ? 1.5 : 1.0;
  float sig = uAlong > 0.5 ? 4.0 : 2.0;
  float k = 1.0 / (2.0 * uSr * uSr);
  vec3 c = texture2D(uSrc, v).rgb;
  vec3 s = c;
  float ws = 1.0;
  for (int i = 1; i <= 5; i++) {
    float x = float(i) * st;
    float wsp = exp(-x * x / (2.0 * sig * sig));
    vec3 a = texture2D(uSrc, v + d * x * uTs).rgb;
    vec3 b = texture2D(uSrc, v - d * x * uTs).rgb;
    vec3 da = a - c;
    vec3 db = b - c;
    float wa = wsp * exp(-dot(da, da) * k);
    float wb = wsp * exp(-dot(db, db) * k);
    s += a * wa + b * wb;
    ws += wa + wb;
  }
  gl_FragColor = vec4(s / ws, 1.0);
}
`;

/**
 * Difference-of-Gaussians across edge normal + dual-width bright lane-ridge detector.
 */
export const FS_DOG_RIDGE = TOON_HEADER + `
uniform sampler2D uSrc;
uniform sampler2D uST;
uniform vec2 uTs;
float Ls(vec2 o) { return lum(texture2D(uSrc, v + o * uTs).rgb); }
void main() {
  vec2 g = gradDir(texture2D(uST, v));
  float s1 = 0.0, w1 = 0.0, s2 = 0.0, w2 = 0.0;
  for (int i = -5; i <= 5; i++) {
    float x = float(i);
    float l = Ls(g * x);
    float a = exp(-x * x * 0.5);
    float b = exp(-x * x / 5.12);
    s1 += l * a; w1 += a;
    s2 += l * b; w2 += b;
  }
  float D = s1 / w1 - s2 / w2;
  float L0 = Ls(vec2(0.0));
  float r1 = min(L0 - Ls(g * 2.5), L0 - Ls(-g * 2.5));
  float r2 = min(L0 - Ls(g * 6.0), L0 - Ls(-g * 6.0));
  gl_FragColor = vec4(clamp(D * 3.0 + 0.5, 0.0, 1.0), clamp(max(r1, r2) * 2.0, 0.0, 1.0), 0.0, 1.0);
}
`;

/**
 * Line Integral Convolution along Edge-Tangent Flow (joins broken dashed lane strokes).
 */
export const FS_ETF_FLOW = TOON_HEADER + `
uniform sampler2D uSrc;
uniform sampler2D uST;
uniform vec2 uTs;
void main() {
  vec4 acc = texture2D(uSrc, v);
  float ws = 1.0;
  vec2 g0 = gradDir(texture2D(uST, v));
  vec2 t0 = vec2(-g0.y, g0.x);
  for (int s = 0; s < 2; s++) {
    vec2 p = v;
    vec2 t = s == 0 ? t0 : -t0;
    for (int i = 1; i <= 8; i++) {
      vec2 g = gradDir(texture2D(uST, p));
      vec2 t2 = vec2(-g.y, g.x);
      t = dot(t2, t) < 0.0 ? -t2 : t2;
      p += t * uTs;
      float x = float(i);
      float w = exp(-x * x / 18.0);
      acc += texture2D(uSrc, p) * w;
      ws += w;
    }
  }
  gl_FragColor = acc / ws;
}
`;

/**
 * Structural Abstraction Synthesizer: Quantized monochrome/tonal bands + dark ink + PURE WHITE lane ridges.
 */
export const FS_TOON_SYNTH = GLSL_HEADER + `
uniform sampler2D uBase;
uniform sampler2D uEdge;
uniform float p_levels;
uniform float p_ink;
uniform float p_edge;
uniform float p_mono;
uniform float p_invert;
uniform float p_horizonCut;

void main() {
  vec3 c = texture2D(uBase, v).rgb;
  float L = lum(c);
  vec3 ch = clamp(c / max(L, 0.02), 0.0, 2.0);
  float f = L * p_levels;
  float Lq = (floor(f) + smoothstep(0.3, 0.7, fract(f))) / p_levels;
  vec3 col = Lq * mix(vec3(1.0), ch, 0.85 * (1.0 - p_mono));

  vec4 e = texture2D(uEdge, v);
  float D = (e.r - 0.5) / 3.0;
  float R = e.g * 0.5;
  float inkMask = 1.0 - smoothstep(-0.025, -0.006, D);
  col = mix(col, vec3(0.0), inkMask * p_ink);

  float skyLimit = 1.0 - p_horizonCut;
  float horizonMask = p_horizonCut > 0.005
    ? 1.0 - smoothstep(max(0.05, skyLimit - 0.12), skyLimit, v.y)
    : 1.0;
  float laneMask = smoothstep(0.03, 0.08, R) * horizonMask;
  // Pure stark white lane markings (#FFFFFF) — zero AI colors
  col = mix(col, vec3(1.0), laneMask * p_edge);

  if (p_invert > 0.5) {
    col = 1.0 - col;
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(max(inkMask * p_ink, laneMask), 0.0, 1.0));
}
`;

/**
 * Final Viewport & Diagnostic Matrix Compositor:
 * Modes:
 *  0 = Enhanced
 *  1 = Vertical Split (Left Raw | Right Enhanced)
 *  2 = Horizontal Split (Top Raw | Bottom Enhanced)
 *  3 = Quad Diagnostic Matrix (TL: Raw | TR: Transmission Map | BL: Structural Edge Radar | BR: Enhanced)
 *  4 = Atmospheric Transmission Map t(x)
 *  5 = Pure Structural Edge Radar (Black & White)
 *  6 = Raw Sensor Bypass
 */
export const FS_COMPOSITE = GLSL_HEADER + `
uniform sampler2D uEnh;
uniform sampler2D uRaw;
uniform sampler2D uMean;
uniform float uViewMode;
uniform float uSplit;
uniform vec2 uLineW;
uniform float uOmega;
uniform float uTFloor;
uniform float uA;
uniform float uDither;
uniform vec2 uRes;

float transmissionAt(vec2 uv) {
  float dark = texture2D(uMean, uv).r;
  return clamp(1.0 - uOmega * dark / max(uA, 0.15), uTFloor, 1.0);
}

void main() {
  vec3 outCol = vec3(0.0);

  if (uViewMode < 0.5) {
    // 0: Enhanced
    outCol = texture2D(uEnh, v).rgb;
  } else if (uViewMode < 1.5) {
    // 1: Vertical Split
    if (abs(v.x - uSplit) < uLineW.x) {
      gl_FragColor = vec4(1.0);
      return;
    }
    outCol = v.x < uSplit ? texture2D(uRaw, v).rgb : texture2D(uEnh, v).rgb;
  } else if (uViewMode < 2.5) {
    // 2: Horizontal Split (v.y = 1 top, 0 bottom)
    float splitY = 1.0 - uSplit;
    if (abs(v.y - splitY) < uLineW.y) {
      gl_FragColor = vec4(1.0);
      return;
    }
    outCol = v.y > splitY ? texture2D(uRaw, v).rgb : texture2D(uEnh, v).rgb;
  } else if (uViewMode < 3.5) {
    // 3: Quad 2x2 Diagnostic Matrix
    if (abs(v.x - 0.5) < uLineW.x || abs(v.y - 0.5) < uLineW.y) {
      gl_FragColor = vec4(1.0);
      return;
    }
    vec2 qUv = fract(v * 2.0);
    if (v.y >= 0.5 && v.x < 0.5) {
      // Top-Left: Raw Input
      outCol = texture2D(uRaw, qUv).rgb;
    } else if (v.y >= 0.5 && v.x >= 0.5) {
      // Top-Right: Transmission Map t(x)
      float t = transmissionAt(qUv);
      outCol = vec3(t);
    } else if (v.y < 0.5 && v.x < 0.5) {
      // Bottom-Left: Structural Edge Radar
      float e = texture2D(uEnh, qUv).a;
      outCol = vec3(e);
    } else {
      // Bottom-Right: Enhanced Output
      outCol = texture2D(uEnh, qUv).rgb;
    }
  } else if (uViewMode < 4.5) {
    // 4: Transmission Map t(x)
    outCol = vec3(transmissionAt(v));
  } else if (uViewMode < 5.5) {
    // 5: Pure Structural Edge Radar
    outCol = vec3(texture2D(uEnh, v).a);
  } else {
    // 6: Raw Sensor Bypass
    outCol = texture2D(uRaw, v).rgb;
  }

  // Interleaved Gradient Noise anti-banding dither
  if (uDither > 0.001) {
    vec2 px = v * uRes;
    float ign = fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715))));
    outCol += ((ign - 0.5) / 255.0) * (1.8 * uDither);
  }

  gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}
`;
