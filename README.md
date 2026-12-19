# Sightline

**Real-time on-device WebGL fog clearing, headlight glare reduction, lane highlighting, and interactive 3D fog road simulator.**

[![CI](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-000000.svg)](./LICENSE)
[![WebGL](https://img.shields.io/badge/GPU-WebGL2%20%2F%20WebGL1-000000.svg)](./docs/ARCHITECTURE.md)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20on--device-000000.svg)](./SECURITY.md)

Sightline turns your phone camera, dashcam footage, or built-in 3D highway simulator into a clean, distraction-free black-and-white visibility tool for foggy, rainy, and dark roads. Everything runs locally on your GPU with zero cloud uploads and full offline PWA support.

---

## Highlights

- **Clean Sidecar Design (No Menubar Clutter)** — Full-height, unobstructed road view on the left paired with a collapsible docked right Sidecar organized into three plain-English tabs: **Enhance**, **3D Road**, and **Setup**. Strictly pure black, white, and neutral gray with clean sans-serif typography.
- **Plain, Everyday Controls + Deep Fine-Tuning** — Start immediately with 9 one-tap presets and 6 everyday sliders (*Fog Clearing*, *Detail Boost*, *Brightness*, *Headlight Glare Cut*, *Lane & Edge Highlight*, *Zoom*), or open the searchable **All 42 Fine-Tuning Controls** drawer for full control over every GPU stage.
- **GPU WebGL 3D Fog & Highway Simulator (24 Live Controls)** — Real-time procedural 3D curved & hilly highway with height-layered volumetric mist, wet asphalt specular reflections, aerodynamic cars and semi-trucks with wet tire-spray plumes, oncoming high-beam glare, elevated guardrails and highway overpasses, refractive windshield raindrops cleared by animated wipers, and hidden roadside hazard drills (*Stalled Car*, *Crossing Silhouette*, *Traffic Cones*).
- **7 Screen & Compare Views** — *Enhanced*, *Before / After* (draggable left/right or top/bottom split), *4-View* (*Original | Fog Depth | Road Edges | Enhanced*), *Fog Map*, *Edges Only*, and *Original* (plus hold `Space` anytime to peek).
- **Windshield Reflection & Night Cabin Safety** — One-tap horizontal flip for dashboard-to-windshield reflection (`M`), upside-down/rotation mount alignment, OLED screen dimmer, optional horizon & lane guide lines, and Screen Wake Lock.

---

## Processing Pipeline

```mermaid
flowchart LR
  SRC["Camera / Video / Photo / 3D GPU Road Simulator"] --> COND["Pass 0: Framing + Headlight Glare Cut + Motion-Safe Temporal Smoothing"]
  COND --> STATS["Pass 1: 1/8-Scale Dark Channel & Brightness + Gaussian Blur"]
  COND --> DEV["Pass 2: 1/8-Scale Local Contrast Deviation + Gaussian Blur"]
  STATS --> AIR["Sky-Zone Fog Brightness Estimator"]
  COND --> DEHAZE["Pass 3: Fog Clearing + Detail Boost + Brightness Curve + Lane/Edge Finder"]
  STATS --> DEHAZE
  DEV --> DEHAZE
  AIR --> DEHAZE
  DEHAZE --> TOON["Pass 4 (Optional): Clean Outlines & Surface Simplification"]
  DEHAZE --> COMP["Pass 5: Screen / Compare / 4-View Compositor + Gradient Smoothing"]
  TOON --> COMP
  COMP --> OUT["Unobstructed Viewport + Sidecar Controls + Photo/Video Export"]
```

### Deep-Dive Documentation
- [**System Architecture**](./docs/ARCHITECTURE.md) — WebGL framebuffer topology, memory budget, and adaptive FPS governor.
- [**Optical & Mathematical Algorithms**](./docs/ALGORITHMS.md) — Formal derivations for Dark Channel Prior inversion, motion-gated temporal accumulation, Scharr/ridge operators, and Edge-Tangent-Flow contours.
- [**Complete Options Reference**](./docs/OPTIONS_REFERENCE.md) — Reference for all 42 optical controls, 24 3D simulator controls, 9 presets, and Setup options.

---

## Quick Start

```bash
git clone https://github.com/kaushikieeee/sightline.git
cd sightline
npm install
npm run dev
```

Open `http://localhost:5173`. Click **Start Camera** for live rear-camera video (requires `localhost` or HTTPS), or click **Try 3D Fog Road** to launch the interactive 3D simulator immediately.

### Build & Test Commands

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Run Vitest unit test suite (12 tests)
npm run build       # Build offline PWA production bundle into dist/
npm run preview     # Preview production bundle locally
```

---

## Keyboard Shortcuts

| Key | Action |
| :-: | :----- |
| `1` – `9` | Switch driving presets |
| `C` | Cycle screen views (*Enhanced*, *Before / After*, *4-View*, *Fog Map*, *Edges Only*, *Original*) |
| `T` | Hide or show the Sidecar panel |
| `G` | Open the **3D Road** simulator controls |
| `M` | Toggle windshield reflection flip |
| `S` | Save current frame as PNG photo |
| `R` | Start / stop recording a video clip |
| `F` | Toggle fullscreen |
| `Space` | Hold to peek at the original unaltered view |
| `?` | Show shortcuts dialog |

---

## Safety Notice

Sightline is designed for a passenger/co-driver or a fixed dashboard/windshield mount configured before driving. Never hold or adjust the screen while driving. Optical processing can only enhance detail your camera sensor already captures — never substitute it for fog lights, reduced speed, or safe following distance.

---

## Author & License

Made by **Kaushik S** ([kaushikieee.dev](https://kaushikieee.dev) · [@kaushikieeee](https://github.com/kaushikieeee)).

Licensed under the [MIT License](./LICENSE).
