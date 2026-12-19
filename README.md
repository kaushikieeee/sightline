# SIGHTLINE

**Real-time on-device WebGL atmospheric dehazing, road-geometry enhancement, and low-visibility optical instrument.**

[![CI](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-000000.svg)](./LICENSE)
[![WebGL](https://img.shields.io/badge/GPU-WebGL2%20%2F%20WebGL1-000000.svg)](./docs/ARCHITECTURE.md)
[![Runtime](https://img.shields.io/badge/privacy-100%25%20on--device-000000.svg)](./SECURITY.md)

Sightline transforms a smartphone camera, dashcam clip, or live video feed into a high-acuity monochrome optical instrument engineered for fog, mist, rain glare, and low-light roadways. Every pass executes locally on the GPU via WebGL2/WebGL1 with zero cloud uploads, zero external runtime dependencies, and full offline PWA capability.

---

## Key Capabilities

- **42 Tunable Optical Parameters across 8 Pipeline Stages** — Fine-grained control over Dark Channel Prior scattering removal ($\omega$, $t_0$), ROI airlight tracking, local adaptive contrast gain, unsharp micro-clarity, radiometric tone curves, oncoming headlight glare clamping, motion-gated temporal denoising, multi-operator road-edge extraction, and structure-tensor ink abstraction.
- **Motion-Gated Temporal Accumulation** — Per-pixel luminance-delta motion rejection suppresses sensor shot noise on static road surfaces while eliminating ghost trails on moving traffic and lane dividers.
- **Headlight & Specular Glare Clamp** — Pre-dehaze soft-knee highlight compression prevents oncoming high-beams and wet asphalt blooms from exploding during local contrast amplification.
- **Multi-Operator Road Geometry Engine** — Switch between **Scharr $3\times 3$** (rotationally invariant), **Sobel $3\times 3$**, and a **Symmetric Dual-Width Bright-Ridge Detector** tailored for painted highway stripes, paired with sky/horizon cutoffs and perspective trapezoid masks.
- **7 Diagnostic & Split Viewport Modes** — `Enhanced`, `Vertical Split`, `Horizontal Split`, `Quad 2×2 Telemetry Matrix` (`Raw | Transmission t(x) | Edge Radar | Enhanced`), `Atmospheric Transmission Map`, `Pure Structural Edge Radar`, and `Raw Sensor Bypass`.
- **Dashboard-to-Windshield HUD Projection** — One-tap horizontal mirror transform (`M`), quadrant sensor rotation (`0°/90°/180°/270°`), OLED cabin brightness dimmer, horizon pitch reticle, perspective lane corridor guides, and live 256-bin radiometric histogram.
- **Built-in Koschmieder Synthetic Fog Simulator** — Physically modeled procedural highway fog, oncoming night glare, and mountain whiteout S-curves for instant desktop calibration without camera hardware.
- **Pure Black & White Instrument Interface** — Stark monochrome `#000000` / `#FFFFFF` industrial UI designed to eliminate chromatic night-vision adaptation loss.

---

## Pipeline Overview

```mermaid
flowchart LR
  SRC["Sensor / Video / Fog Simulator"] --> COND["Pass 0: UV Transform + Glare Soft-Knee + Motion-Gated Temporal NR"]
  COND --> STATS["Pass 1: 1/8-Res Dark Channel & Mean Luminance + Gaussian Blur"]
  COND --> DEV["Pass 2: 1/8-Res Local Absolute Deviation + Gaussian Blur"]
  STATS --> AIR["ROI Histogram Airlight Quantile Estimator A"]
  COND --> DEHAZE["Pass 3: DCP Radiance Recovery + Local Gain + Tone Curve + Scharr/Ridge Edges"]
  STATS --> DEHAZE
  DEV --> DEHAZE
  AIR --> DEHAZE
  DEHAZE --> TOON["Pass 4 (Optional): Structure Tensor + Anisotropic Bilateral + ETF Contours"]
  DEHAZE --> COMP["Pass 5: 7-Mode Diagnostic Matrix Compositor + IGN Anti-Banding Dither"]
  TOON --> COMP
  COMP --> OUT["Viewport + Tactical HUD + PNG/WebM Capture"]
```

For full technical details, see:
- [**System Architecture**](./docs/ARCHITECTURE.md) — Framebuffer topology, GPU memory budget, adaptive FPS governor, and module boundaries.
- [**Optical & Mathematical Algorithms**](./docs/ALGORITHMS.md) — Formal equations for Koschmieder inversion, motion-gated EMA, Scharr/Ridge kernels, and Edge-Tangent-Flow Line Integral Convolution.
- [**Complete Options Reference**](./docs/OPTIONS_REFERENCE.md) — Detailed manual for all 42 optical parameters, 9 presets, 7 diagnostic views, and HUD controls.

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`

### Installation & Local Development

```bash
git clone https://github.com/kaushikieeee/sightline.git
cd sightline
npm install
npm run dev
```

Open `http://localhost:5173`. Click **INITIALIZE CAMERA** for a live feed (HTTPS or `localhost` required by browser `getUserMedia` security policy), or click **RUN FOG SIMULATOR** to launch the real-time synthetic highway testbench immediately.

### Verification & Production Build

```bash
npm run typecheck   # Strict TypeScript verification
npm test            # Run Vitest unit test suite
npm run build       # Build offline-ready PWA bundle into dist/
npm run preview     # Preview production build locally
```

---

## Built-In Calibrated Presets

| Key | Code | Preset | Target Optical Condition |
| :-: | :--: | :----- | :----------------------- |
| `1` | `DFG` | **Dense Fog** | High DCP scattering removal ($\omega = 0.88$) + $5.5\times$ local contrast in pure monochrome |
| `2` | `WHT` | **Whiteout Max** | Extreme scattering rejection ($\omega = 0.96$), black-point floor anchor, and corridor edge lock |
| `3` | `LNE` | **Lane Finder** | Symmetric dual-width lane-ridge operator + horizon/trapezoid clutter suppression |
| `4` | `MST` | **Light Mist** | Gentle haze cut ($\omega = 0.58$) and micro-clarity sharpening for morning mist or drizzle |
| `5` | `NGT` | **Night & Glare** | Shadow lift ($\gamma = 0.68$, $1.78\times$ exposure) paired with strong oncoming high-beam glare clamp |
| `6` | `INK` | **Structural Ink** | Structure-tensor anisotropic flow smoothing + Edge-Tangent-Flow contours & stepped tones |
| `7` | `INV` | **Negative Plate** | Photometric inverted white-ground technical plate for high-contrast obstacle silhouettes |
| `8` | `NAT` | **Chroma Retain** | Dehazed structural clarity while preserving brake-light and traffic-signal color cues |
| `9` | `RAW` | **Sensor Bypass** | Neutral $1:1$ unity reference pass |

---

## Keyboard Shortcuts

| Shortcut | Action |
| :------: | :----- |
| `1` – `9` | Activate built-in optical presets |
| `C` | Cycle 7 diagnostic & split viewport modes (`ENH` → `SPL-V` → `SPL-H` → `QUAD` → `DEPTH` → `RADAR` → `RAW`) |
| `T` | Toggle 42-parameter optical inspector drawer |
| `H` | Toggle radiometric telemetry histogram & tactical HUD reticle |
| `M` | Toggle horizontal mirror for dashboard-to-windshield HUD reflection |
| `S` | Export processed viewport frame as timestamped PNG |
| `R` | Start / stop live 30 FPS WebM/MP4 viewport clip recording |
| `F` | Toggle fullscreen mode |
| `Space` | Hold to peek unprocessed raw sensor feed |
| `?` | Toggle keyboard shortcut reference modal |

---

## Repository Layout

```text
sightline/
├── .github/
│   ├── ISSUE_TEMPLATE/          # Structured bug & feature request templates
│   ├── PULL_REQUEST_TEMPLATE.md # PR verification checklist
│   └── workflows/               # CI verification & GitHub Pages deployment
├── docs/
│   ├── ALGORITHMS.md            # Mathematical derivations & GLSL shader models
│   ├── ARCHITECTURE.md          # WebGL FBO topology & subsystem design
│   └── OPTIONS_REFERENCE.md     # Complete 42-parameter & HUD reference manual
├── public/
│   ├── icon.svg                 # Monochrome optical reticle vector icon
│   ├── manifest.webmanifest     # Standalone PWA manifest
│   └── sw.js                    # Offline cache-first Service Worker
├── src/
│   ├── config/
│   │   ├── parameters.ts        # 42-parameter metadata registry & sanitizers
│   │   └── presets.ts           # 9 calibrated scenario presets
│   ├── gl/
│   │   ├── airlight.ts          # ROI histogram quantile & clipping analyzer
│   │   ├── engine.ts            # WebGL2/WebGL1 FBO manager & render pipeline
│   │   └── shaders.ts           # 14 GLSL ES 1.00 vertex/fragment shader modules
│   ├── services/
│   │   ├── camera.ts            # Multi-lens camera, torch, hardware zoom & wake lock
│   │   ├── capture.ts           # PNG snapshot exporter & MediaRecorder clip capture
│   │   ├── storage.ts           # LocalStorage, JSON export/import & URL hash codec
│   │   └── synthetic.ts         # Real-time Koschmieder highway fog simulator
│   ├── styles/
│   │   └── main.css             # Strictly monochrome (#000000..#FFFFFF) stylesheet
│   ├── types/
│   │   └── pipeline.ts          # Strict TypeScript interfaces
│   ├── ui/
│   │   └── hud.ts               # 2D reticle, lane corridor & 256-bin histogram
│   └── main.ts                  # Application controller & event wiring
└── tests/                       # Vitest unit tests (parameters, airlight, storage, GLSL)
```

---

## Operational Safety Disclaimer

Sightline is an experimental optical enhancement instrument intended **exclusively for a passenger/co-driver, stationary testing, or a fixed dashboard/windshield cradle configured prior to driving**.

1. Never hold, touch, or adjust the device while operating a vehicle.
2. Optical enhancement can only amplify contrast already captured by the CMOS sensor; it **cannot** see beyond complete optical extinction in zero-visibility fog.
3. Never use Sightline as a substitute for fog lamps, reduced speed, safe following headway, or pulling over when visibility is unsafe.

---

## Contributing & Governance

- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Changelog](./CHANGELOG.md)

---

## Author & License

Engineered by **Kaushik S** ([kaushikieee.dev](https://kaushikieee.dev) · [@kaushikieeee](https://github.com/kaushikieeee)).

Released under the [MIT License](./LICENSE).
