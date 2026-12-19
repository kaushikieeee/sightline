# Changelog

All notable changes to **Sightline** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-12-19

### Added
- **Safer Speeds on Rural Roads & Highways (ADAS Safe-Speed Co-Pilot)**: Real-time visibility-coupled stopping distance physics (`speedPhysics.ts`), vehicle class (`Car / SUV`, `Two-Wheeler`, `Heavy Truck`) and road friction (`Dry`, `Wet`, `Fog-Slick / Rural Mud`) models, live GPS/simulator speed monitoring, HUD sightline bar, and voice/chime slow-down alerts.
- **Protecting Two-Wheeler Riders & Pedestrians (VRU Shield)**: Real-time on-device road-corridor silhouette & obstacle detector (`vruDetector.ts`) with monochrome HUD target brackets, distance/TTC readouts, Two-Wheeler Audio-First Mode, and a **Two-Wheeler Rider** drill inside the 3D simulator.
- **Emergency Care that Saves Crash Victims (Golden-Hour Crash SOS)**: Accelerometer G-force impact monitor (`emergency.ts`), 15-second cancelable countdown, live GPS + ICE medical notes dispatch packet (`Call 112`, `SMS`, `WhatsApp`, `Copy`), and a full-screen monochrome Fog Rescue Strobe Beacon.
- **ADAS Unit Tests**: Added `tests/adas.test.ts` covering stopping-distance physics, VRU detection, and crash packet generation.

### Changed
- **License**: Replaced MIT license with a strict **Proprietary — All Rights Reserved** license granting exclusive rights solely to Kaushik S (`package.json` marked `private: true`, `license: "UNLICENSED"`).

## [1.1.0] - 2026-12-19

### Changed
- **Sidecar Layout Redesign**: Replaced the top menubar + floating dock architecture with a clean two-column **Sidecar** layout (unobstructed edge-to-edge road viewport on the left, collapsible right control sidecar with 3 plain tabs: `Enhance`, `3D Road`, `Setup`).
- **Typography & Monochrome Craft**: Switched from boxy all-caps monospace UI chrome to clean neo-grotesque sans-serif typography with tabular figures, pill toggle switches, filled monochrome sliders, and crisp 1.5px stroke SVG icons.
- **Plain Everyday Labels**: Rewrote all 42 optical controls, 9 presets, HUD options, and telemetry labels into straightforward language with 6 primary quick sliders surfaced at the top of the `Enhance` tab.

### Added
- **GPU WebGL 3D Volumetric Fog & Highway Simulator**: Replaced the 2D canvas mockup with a real-time 3D procedural WebGL roadway featuring ground-locked perspective projection, curved & hilly multi-lane asphalt, wet specular mirror reflections, aerodynamic cars and semi-trucks with wet tire-spray plumes, elevated guardrails and highway overpasses, oncoming headlight Mie glare, refractive windshield raindrops cleared by animated wipers, and hidden roadside hazard drills.
- **24 Interactive Simulator Controls & 6 Weather Scenarios**: Added full live controls for visibility/fog thickness, drifting mist patches, rain/snow, wet glare, curves, hills, lane count, speed/pause, traffic density, driver mount height, lane position, raindrops, wipers, and camera grain, plus a live launch-screen 3D highway backdrop.

## [1.0.0] - 2026-12-19

### Added
- **Multi-Stage WebGL2 / WebGL1 Optical Engine (`SightlineEngine`)**:
  - 42 declarative optical parameters across 8 processing stages.
  - Dark Channel Prior scattering removal ($\omega$, transmission floor $t_0$, multi-pass spatial patch scale).
  - Spatial ROI histogram quantile Airlight ($A$) estimator (`Full Frame`, `Upper Horizon`, `Horizon Band`, `Center Corridor`).
  - Pre-dehaze oncoming headlight glare soft-knee compressor.
  - Motion-gated temporal frame accumulation eliminating ghost trails on moving traffic.
  - Multi-operator road geometry extractor (`Scharr 3×3`, `Sobel 3×3`, `Symmetric Dual-Width Lane-Ridge`) with horizon cutoff and perspective corridor masking.
  - Half-resolution Structure-Tensor anisotropic bilateral smoothing + Edge-Tangent-Flow (ETF) Line Integral Convolution structural ink synthesizer.
  - 7 diagnostic viewport modes (`Enhanced`, `Vertical Split`, `Horizontal Split`, `Quad 2×2 Matrix`, `Transmission Map`, `Edge Radar`, `Raw Bypass`).
- **Hardware, Testbench & Capture Subsystems**:
  - Multi-lens camera enumeration, hardware LED torch toggle, hardware lens zoom slider, and Screen Wake Lock.
  - Real-time procedural Koschmieder highway fog, night glare, and mountain whiteout simulator.
  - Photo & looping dashcam video testbed with timeline scrubbing.
  - PNG snapshot export and 30 FPS WebM/MP4 viewport clip recording.
  - Dashboard-to-windshield HUD horizontal mirror mode, quadrant sensor rotation, OLED dimmer, tactical reticle, perspective lane corridor guides, and live 256-bin luminance histogram.
  - Custom preset profiles, JSON import/export, shareable `#sl=` URL state encoding, and offline PWA Service Worker.
- **Pure Monochrome Industrial Interface**:
  - Strictly black, white, and neutral grayscale UI (`#000000`–`#FFFFFF`) with full keyboard shortcut and ARIA support.
