# Changelog

All notable changes to **Sightline** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
