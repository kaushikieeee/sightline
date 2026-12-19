# System Architecture

This document specifies Sightline's multi-pass GPU rendering topology, framebuffer allocation budget, adaptive resolution governor, and modular TypeScript architecture.

---

## 1. Design Principles

1. **100% Client-Side Deterministic GPU Execution** — All pixel operations run inside WebGL2 (with transparent WebGL1 fallback) using GLSL ES 1.00 shaders so mobile tile-based GPUs (Apple A-series/M-series, Qualcomm Adreno, ARM Mali) sustain 30–60 FPS without CPU frame copies.
2. **Zero Runtime Framework Overhead** — The production bundle compiles down to ~24 kB gzipped TypeScript + ~3 kB gzipped CSS with zero third-party runtime dependencies.
3. **Minimal CPU-GPU Readback** — Only the $1/8$-resolution `mean` FBO (e.g., $160 \times 90 = 14{,}400$ pixels at 720p) is sampled via `gl.readPixels` once every 5 frames to update the 256-bin luminance histogram, clipping metrics, and ROI airlight estimate.
4. **Monochrome Visual Ergonomics** — All interface surfaces, borders, reticles, histograms, and default edge overlays use strictly neutral achromatic values (`R = G = B`) to preserve scotopic/mesopic dark adaptation during night and low-visibility operation.

---

## 2. Multi-Pass WebGL Framebuffer Topology

```mermaid
flowchart TD
  TEX["sourceTex (RGBA Raw Upload)"] --> P0A["FS_RAW_ALIGNED → B.rawAligned (W×H)"]
  TEX --> P0B["FS_CONDITION_ACC → B.accB ⇄ B.accA (W×H)"]
  P0B --> P1["FS_DOWN_STATS → B.mean (W/8 × H/8)"]
  P1 --> B1["FS_BLUR × N → B.mean ⇄ B.meanTmp"]
  P0B --> P2["FS_DOWN_DEV → B.dev (W/8 × H/8)"]
  B1 --> P2
  P2 --> B2["FS_BLUR × N → B.dev ⇄ B.devTmp"]
  B1 -. "Every 5th Frame: gl.readPixels" .-> CPU["analyzeLuminanceBuffer() → Airlight A + 256-Bin Histogram"]
  P0B --> P3["FS_DEHAZE → B.dehazed (W×H, .rgb=Color, .a=EdgeMask)"]
  B1 --> P3
  B2 --> P3
  CPU --> P3
  P3 -- "toon == 0" --> P5["FS_COMPOSITE → Default Backbuffer (Screen)"]
  P3 -- "toon == 1" --> P4A["FS_COPY → B.halfA (W/2 × H/2)"]
  P4A --> P4B["FS_STRUCTURE_TENSOR + FS_BLUR → B.st (W/2 × H/2)"]
  P4A --> P4C["FS_FLOW_BILATERAL × 3 (Across & Along) → B.halfA ⇄ B.halfB"]
  P4B --> P4C
  P4C --> P4D["FS_DOG_RIDGE → B.edgeA (W/2 × H/2)"]
  P4D --> P4E["FS_ETF_FLOW → B.edgeB (W/2 × H/2)"]
  P4C --> P4F["FS_TOON_SYNTH → B.toonOut (W×H)"]
  P4E --> P4F
  P4F --> P5
  P0A --> P5
  B1 --> P5
```

---

## 3. Offscreen Framebuffer Pool & VRAM Budget

At the default `1280×720` (`1280px` HD tier), offscreen `RGBA8` textures consume less than **28 MB** total VRAM:

| Target Name | Resolution | Scale | Channel Assignment | Approx. Size (720p) |
| :---------- | :--------: | :---: | :----------------- | ------------------: |
| `rawAligned` | $W \times H$ | $1\times$ | Zoom/pan/rotation-aligned raw input for Split/Quad views | 3.52 MB |
| `accA`, `accB` | $W \times H$ | $1\times$ | Ping-pong motion-gated temporal accumulation buffers | 7.03 MB |
| `dehazed` | $W \times H$ | $1\times$ | `.rgb` = Dehazed/tone-mapped output, `.a` = Masked edge intensity | 3.52 MB |
| `toonOut` | $W \times H$ | $1\times$ | `.rgb` = Quantized structural ink output, `.a` = Contour/lane mask | 3.52 MB |
| `halfA`, `halfB` | $W/2 \times H/2$ | $1/2\times$ | Ping-pong orientation-aligned bilateral filter targets | 1.76 MB |
| `st`, `stTmp` | $W/2 \times H/2$ | $1/2\times$ | Structure tensor $(E, F, G)$ and separable blur scratch | 1.76 MB |
| `edgeA`, `edgeB` | $W/2 \times H/2$ | $1/2\times$ | DoG + lane-ridge map and ETF line-integral output | 1.76 MB |
| `mean`, `meanTmp` | $W/8 \times H/8$ | $1/8\times$ | `.r` = Dark channel, `.g` = Local mean luminance | 0.11 MB |
| `dev`, `devTmp` | $W/8 \times H/8$ | $1/8\times$ | `.r` = Scaled local mean absolute luminance deviation | 0.11 MB |

---

## 4. Adaptive FPS Resolution Governor

When `autoFpsGovernor` is enabled (`true` by default), `SightlineEngine` evaluates realized throughput once per 1000 ms window:

- If sustained FPS drops below **22 FPS**, `governorScale` steps down by `0.15` (down to a floor of `0.55×` of the selected `resolutionTier`), reallocating FBO dimensions seamlessly on the next frame.
- When sustained FPS exceeds **52 FPS**, `governorScale` steps back up toward `1.0×`.

---

## 5. Module Boundaries

- **`src/types/pipeline.ts`** — Pure TypeScript contracts (`OpticalParams`, `ParamDescriptor`, `SightlineState`, `FrameTelemetry`).
- **`src/config/`** — Declarative 42-parameter metadata (`parameters.ts`) and 9 scenario presets (`presets.ts`). Adding a parameter requires editing only `pipeline.ts`, `parameters.ts`, and its uniform binding.
- **`src/gl/`** — Pure radiometric math (`airlight.ts`), GLSL ES 1.00 shader library (`shaders.ts`), and stateful WebGL resource engine (`engine.ts`).
- **`src/services/`** — Browser hardware and I/O adapters (`camera.ts`, `capture.ts`, `storage.ts`, `synthetic.ts`) cleanly decoupled from DOM layout.
- **`src/ui/hud.ts` & `src/main.ts`** — Monochrome 2D canvas reticle/histogram rendering and DOM event binding.
