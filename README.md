# Sightline

**Physics-Coupled Stopping-Sightline ADAS Co-Pilot, On-Device Fog Clearing, VRU Shield, and Golden-Hour Crash SOS.**

[![CI](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/kaushikieeee/sightline/actions/workflows/deploy-pages.yml)
[![License: Proprietary](https://img.shields.io/badge/license-All%20Rights%20Reserved-000000.svg)](./LICENSE)
[![WebGL](https://img.shields.io/badge/GPU-WebGL2%20%2F%20WebGL1-000000.svg)](./docs/ARCHITECTURE.md)
[![Privacy](https://img.shields.io/badge/privacy-100%25%20on--device-000000.svg)](./SECURITY.md)

---

## Core USP — Why Sightline Is Different

Conventional camera-based fog filters only make pixels look sharper, while factory ADAS requires expensive radar/LiDAR hardware unavailable on rural highways, older cars, and two-wheelers.

**Sightline closes that gap on any smartphone with zero external hardware:** it measures real-time **optical visibility distance ($D_{\text{vis}}$)** directly from the GPU's atmospheric transmission map, fuses it with live GPS speed and tire-road friction physics, and runs a complete **3-Domain ADAS Safety Stack** locally in WebGL at 30–60 FPS:

### 1. Safer Speeds on Rural Roads and Highways (*Safe Speed Co-Pilot*)
- Measures real-time forward visibility distance ($D_{\text{vis}}$) through fog, rain, or darkness directly on-device.
- Solves total stopping distance $D_{\text{stop}} = v\,t_{\text{react}} + \frac{v^2}{2\mu g}$ for **Car / SUV**, **Two-Wheeler**, or **Heavy Truck** across **Dry**, **Wet**, and **Fog-Slick / Rural Mud** surfaces.
- Computes the live **Maximum Safe Speed ($V_{\text{safe}}$)** so drivers never overdrive their sightline, displaying a high-contrast monochrome stopping-distance bar on the HUD with optional spoken/chime slow-down advisories.

### 2. Protecting Two-Wheeler Riders and Pedestrians (*VRU Shield*)
- Runs a zero-download, real-time **Road-Corridor Silhouette & Hazard Detector** directly on the dehazed optical buffer to spot pedestrians, cyclists, two-wheelers, and stalled obstacles hidden inside fog.
- Draws crisp monochrome **HUD Target Brackets** with estimated distance (meters) and **Time-to-Collision (`TTC`)** seconds.
- Includes a dedicated **Two-Wheeler Audio-First Mode** (spoken distance warnings + stricter two-wheeler braking friction margin so riders keep their eyes on the road).

### 3. Emergency Care that Saves Crash Victims (*Golden-Hour Crash SOS*)
- Monitors 3-axis accelerometer impacts (`DeviceMotionEvent`) alongside a live **Test Crash Alert** demo mode.
- Triggers a **15-second cancelable countdown** with audible beacon to prevent false alarms from potholes.
- Generates an instant **Golden-Hour Emergency Dispatch Packet** with exact **GPS coordinates, Google Maps pin, impact G-force, pre-crash speed, fog visibility, and ICE medical notes (blood group / allergies)** — with one-tap **Call `112`**, **SMS**, **WhatsApp**, and a full-screen **Monochrome Fog Rescue Strobe Beacon** so first responders can locate the vehicle in zero visibility.

---

## Additional Capabilities

- **Clean Pure Black & White Sidecar UI** — Unobstructed full-height road view on the left paired with a collapsible docked right Sidecar (`Enhance`, `Safety`, `3D Road`, `Setup`) using clean sans-serif typography and strictly achromatic `#000000`–`#FFFFFF` styling.
- **42 Fine-Tuning Optical Controls + 6 Quick Sliders + 9 Presets** — Dark Channel Prior dehazing, pre-dehaze headlight glare clamping, motion-safe temporal smoothing, Scharr/Sobel/Lane-Ridge edge highlighting, and windshield reflection flip (`M`).
- **GPU WebGL 3D Fog Road Simulator (24 Controls + 6 Scenarios)** — Curved & hilly multi-lane highway, wet asphalt specular reflections, aerodynamic cars & semi-trucks with wet tire-spray plumes, oncoming high-beams, elevated guardrails & overpasses, refractive windshield raindrops cleared by animated wipers, and live hazard drills (*Stalled Car*, *Person Crossing*, *Traffic Cones*, *Two-Wheeler Rider*).

---

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Click **Start Camera** for a live rear-camera feed (`localhost` or HTTPS required), or click **Try 3D Fog Road** to test the ADAS Safe Speed Co-Pilot, VRU Shield, and Crash SOS immediately.

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Run Vitest unit suite (16 tests)
npm run build       # Build offline PWA production bundle
```

### Documentation
- [System Architecture](./docs/ARCHITECTURE.md)
- [Optical & Mathematical Algorithms](./docs/ALGORITHMS.md)
- [Complete Options Reference](./docs/OPTIONS_REFERENCE.md)
- [Security & Privacy Policy](./SECURITY.md)
- [Changelog](./CHANGELOG.md)

---

## Proprietary License — All Rights Reserved

**Copyright (c) 2026 Kaushik S ([kaushikieee.dev](https://kaushikieee.dev) · [@kaushikieeee](https://github.com/kaushikieeee)). All Rights Reserved.**

This repository and all associated source code, shaders, ADAS algorithms, and designs are strictly proprietary to **Kaushik S**. No third party is permitted to use, copy, modify, distribute, deploy, or create derivative works without explicit written permission from the author. See [LICENSE](./LICENSE).
