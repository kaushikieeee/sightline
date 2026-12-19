# Sightline

**Physics-coupled stopping-sightline ADAS co-pilot for any smartphone: on-device fog clearing, VRU Shield, and Golden-Hour Crash SOS.**

![CI](https://github.com/kaushikieeee/sightline/actions/workflows/ci.yml/badge.svg) ![Deploy Pages](https://github.com/kaushikieeee/sightline/actions/workflows/pages.yml/badge.svg) ![License: Proprietary](https://img.shields.io/badge/license-proprietary-red) ![WebGL](https://img.shields.io/badge/WebGL-on--device-blue) ![Privacy](https://img.shields.io/badge/privacy-no%20upload-green)

> **Hackathon links**
> Live demo: `[add Pages URL]` | Demo video (2 min): `[add Google Drive link]` | Pitch deck: `[add Google Drive link]`

---

## 1. Theme

**Primary theme:** Safer Speeds on Rural Roads and Highways

Sightline's Safe Speed Co-Pilot is the core of the submission. VRU Shield and Crash SOS are supporting modules that touch the hackathon's other two themes: *Protecting Two-Wheeler Riders and Pedestrians* (before a collision) and *Emergency Care that Saves Crash Victims* (after one).

## 2. Problem definition

Drivers and riders routinely travel faster than they can stop within the distance they can actually see. In fog, rain, or darkness, visibility drops sharply, but speed does not. Factory ADAS that could help depends on radar or LiDAR, which rural highways, older cars, and two-wheelers do not have. Camera "fog filters" only make the picture look better; they do not tell the driver how fast is safe.

## 3. Road users and place

| Who gets hurt | Where | When |
|---|---|---|
| Car, SUV and truck occupants who overdrive their sightline | Rural roads and highways, especially unlit stretches | Fog, heavy rain, night |
| Two-wheeler riders (low protection, high exposure) | Highways and state roads shared with trucks | Early morning fog, dusk, night |
| Pedestrians and cyclists hidden in low visibility | Village stretches with no footpaths or lighting | Dawn, dusk, winter fog |
| Crash victims waiting for help | Remote highways with slow emergency response | Any time, worst in zero visibility |

## 4. Proposed solution

Sightline runs entirely in a phone browser (installable PWA), with no extra hardware and no data leaving the device. It has three modules:

1. **Safe Speed Co-Pilot.** Measures forward visibility distance (D<sub>vis</sub>) from the GPU's atmospheric transmission map, combines it with live GPS speed and tire-road friction, and computes the **Maximum Safe Speed** so the driver never overdrives their sightline.
2. **VRU Shield.** Detects pedestrians, cyclists, two-wheelers, and stalled obstacles in the dehazed camera feed, draws target brackets with distance and time-to-collision (TTC), and offers an audio-first mode for riders.
3. **Golden-Hour Crash SOS.** Detects impacts with the accelerometer, runs a cancelable 15-second countdown, then produces an emergency dispatch packet (GPS pin, impact G-force, pre-crash speed, visibility, ICE medical notes) with one-tap Call 112, SMS, and WhatsApp, plus a full-screen strobe beacon so responders can find the vehicle in fog.

**The core physics:**

$$D_{stop} = v\,t_{react} + \frac{v^2}{2\mu g}$$

Sightline solves for the largest $v$ where $D_{stop} \le D_{vis}$, for Car/SUV, Two-Wheeler, or Heavy Truck across Dry, Wet, and Fog-Slick/Rural Mud surfaces, and shows it as a high-contrast stopping-distance bar on the HUD with optional spoken or chime slow-down advisories.

## 5. Novelty

- **Visibility becomes a speed limit.** Existing fog filters improve how an image looks. Sightline converts measured visibility into a concrete, physics-based speed recommendation.
- **ADAS without ADAS hardware.** Radar and LiDAR are replaced by the phone's camera, GPS, and accelerometer, which makes the safety stack reachable on older cars and two-wheelers.
- **Dehaze once, use everywhere.** The same dark-channel-prior dehazing pass feeds the visibility measurement, the hazard detector, and the display, all in WebGL at 30-60 FPS.
- **Two-wheeler aware.** A stricter friction margin and an audio-first mode, so riders do not look down at a screen.
- **Fully on-device.** Zero-download detection, no cloud inference, no uploaded video.

## 6. Road safety impact

**Target outcome:** fewer overdriving-in-low-visibility events, and faster emergency response after crashes in poor visibility.

| Module | Metric | How it is measured |
|---|---|---|
| Safe Speed Co-Pilot | % of low-visibility trip time spent above V<sub>safe</sub> | Logged GPS speed vs. computed V<sub>safe</sub>, with and without the advisory |
| VRU Shield | Detection range and TTC lead time for a hidden VRU | Hazard Drill scenario in the simulator; field tests `[planned]` |
| Crash SOS | Time from impact to dispatch packet ready; false-alarm rate | Test Crash Alert mode; pothole and hard-braking trials `[planned]` |

`[Add your own target number once you have baseline measurements, e.g. "reduce time above V_safe by X%".]`

## 7. Evidence

> Fill in with cited, checkable sources. Do not include a figure without a source.

- **Fog and low-visibility crashes:** `[cite MoRTH "Road Accidents in India" annual report, fog/weather-related crash and fatality figures]`
- **Two-wheeler share of road deaths:** `[cite MoRTH figure for the latest year]`
- **Night and rural share of fatalities:** `[cite source]`
- **Post-crash response and the "golden hour":** `[cite a source on time-to-treatment and survival]`
- **Field observation:** `[optional: a short note on fog conditions you observed near Coimbatore or on your travel routes, with dates]`

## 8. Feasibility

| Question | Answer |
|---|---|
| Who deploys it? | Individual drivers and riders (free PWA); fleet operators, logistics companies, and state transport departments as pilot partners |
| Hardware needed | None beyond a smartphone with camera, GPS, and accelerometer |
| Rough cost | End user: free. Hosting: static site on GitHub Pages (no server). `[Add a pilot cost estimate if you have one]` |
| Privacy | All processing is local; no video or location leaves the device |
| Pilot path | Fleet pilot on a fog-prone corridor, comparing speed logs with and without the advisory |
| Scalability | Runs on any modern browser, so it scales without new infrastructure; road-condition presets and friction models are configurable per region |

---

## How it works

```
Camera frame
   │
   ▼
WebGL dark-channel-prior dehazing ──► atmospheric transmission map ──► D_vis
   │                                                                     │
   ├──► road-corridor silhouette detector ──► VRU brackets, distance, TTC│
   │                                                                     ▼
GPS speed + vehicle type + surface friction μ ──────────────► D_stop vs D_vis ──► V_safe + HUD + audio
                                                                         
Accelerometer (DeviceMotionEvent) ──► impact detect ──► 15 s cancel window ──► dispatch packet + beacon
```

**Additional capabilities**

- **Tesla-style always-on HUD sidecar** with gear/speed cluster, top-down surround radar, turn indicators with relay-tick sounds (Classic Relay / Soft Chime / Muted), overtake arrows with live safety hints, and takeover / accident-prevented alerts.
- **Speed limit detection:** on-device Tesseract.js OCR of red-ring signs (`SpeedSignReader`) fused with OpenStreetMap `maxspeed` data via GPS (`GpsSpeedLimitService`).
- **3D fog road simulator:** Three.js world with continuous multi-lane traffic, AI lane changes, oncoming cars, hills, trees, streetlamps, and five presets (Highway Fog, Mountain Whiteout, Midnight Glare, Hazard Drill, Coastal Drizzle).
- **Fog clearing and Compare mode:** dehazing with pre-dehaze headlight glare clamping, motion-safe temporal smoothing, a vertical split Compare view (Original vs Sightline), and windshield reflection flip (`M`).

## Setup and run

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Click **Start Camera** for a live rear-camera feed (localhost or HTTPS required), or **Try 3D Fog Road** to test the Safe Speed Co-Pilot, VRU Shield, and Crash SOS immediately with no camera.

```bash
npm run typecheck   # strict TypeScript check
npm test            # Vitest unit suite (16 tests)
npm run build       # offline PWA production bundle
```

**Quick evaluator path (2 minutes):** open the live demo → **Try 3D Fog Road** → pick *Highway Fog* and watch V<sub>safe</sub> change as visibility drops → pick *Hazard Drill* for VRU Shield → tap **Test Crash Alert** to see the SOS flow.

## Data and components

- **No training dataset or downloaded model.** Detection is classical image processing on the dehazed buffer.
- **Reference data:** OpenStreetMap `maxspeed` tags (speed limits); friction coefficients for Dry, Wet, and Fog-Slick/Rural Mud surfaces as defined in the options reference.
- **Libraries:** TypeScript, WebGL, Three.js (simulator), Tesseract.js (sign OCR), Vitest (tests).
- **Hardware components:** none; any smartphone.

## Results and known limits

- **Tested:** 16 unit tests pass; simulator scenarios exercise all three modules. `[Add numbers: e.g. V_safe accuracy against known visibility in the simulator, SOS trigger latency.]`
- **Field testing:** `[state honestly what has and has not been tested on real roads]`
- **Where it fails (be explicit for evaluators):**
  - Camera-only visibility and distance estimates are approximate and depend on camera, lens, and lighting.
  - Heavy glare, dirty windshields, or extreme darkness reduce detection quality.
  - Friction values are model presets, not measured from the actual road.
  - Crash detection thresholds can false-trigger on severe potholes, which is why the 15-second cancel window exists.
  - Sightline is an advisory aid, not a replacement for driver attention.

## Demo and pitch links

- Demo video (2 min max): `[add link]`
- Pitch deck (PDF/PPT, 50 MB max): `[add link]`

## Team

| Name | Role |
|---|---|
| Kaushik S (Team Leader) | Concept, ADAS algorithms, WebGL pipeline and full-stack development |
| Bhavyaa Sathasivam | Road safety research and evidence (crash data, citations, field observations) |
| Nanditha V | Testing, QA and documentation (scenario testing, bug reports, README and docs) |
| Harish Velavan | UI/UX design and demo video (HUD and UI design, demo video, pitch visuals) |

## Documentation

[System Architecture](docs/ARCHITECTURE.md) · [Optical and Mathematical Algorithms](docs/ALGORITHMS.md) · [Complete Options Reference](docs/OPTIONS.md) · [Security and Privacy Policy](SECURITY.md) · [Changelog](CHANGELOG.md)

> Adjust these paths to match your repository.

## Credits

HUD palette and telemetry styling inspired by LibreCorsa (`--color-lc-void`, `--color-lc-crimson`, `--color-lc-cyan`, `--color-lc-amber`, `--color-lc-green` tokens and cockpit layout cues), adapted for public road safety rather than racetrack telemetry.

## License

Proprietary License. All Rights Reserved.

Copyright (c) 2026 Kaushik S ([kaushikieee.dev](https://kaushikieee.dev) · [@kaushikieeee](https://github.com/kaushikieeee)). This repository and all associated source code, shaders, ADAS algorithms, and designs are proprietary to Kaushik S. No third party may use, copy, modify, distribute, deploy, or create derivative works without explicit written permission from the author.

**Evaluation access:** the author grants hackathon organisers and evaluators permission to view, download, and run this repository solely for the purpose of judging this submission. See [LICENSE](LICENSE).
