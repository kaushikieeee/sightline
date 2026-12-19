# Complete Options & Parameter Reference

Sightline exposes **42 GPU optical parameters**, **7 diagnostic viewport modes**, **9 built-in calibrated presets**, **physical mount / windshield projection transforms**, and **tactical HUD telemetry options**.

> **Tip:** Double-clicking any slider inside the **OPTICS (42)** inspector resets that individual parameter to its factory default. Use the search box at the top of the inspector to filter parameters by name, symbol, or behavior.

---

## 1. Optical Pipeline Parameters (42)

### Group 01 — Atmospheric Dehazing
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `omega` | Slider | `0.00 – 1.00` | `0.86` | Haze removal factor ($\omega$) in Dark Channel Prior transmission recovery. |
| `tFloor` | Slider | `0.05 – 0.60` | `0.14` | Lower transmission clamp ($t_0$) preventing noise blow-up in deep fog. |
| `patchPasses` | Slider | `1 – 5` | `2` | Separable Gaussian blur passes applied to $1/8$-scale dark channel & mean maps. |
| `autoAirlight` | Toggle | `OFF / ON` | `ON` | Dynamically estimates atmospheric veil luminance $A$ every 5 frames. |
| `manualAirlight` | Slider | `0.15 – 1.00` | `0.78` | Fixed atmospheric airlight $A$ used when `autoAirlight` is `OFF`. |
| `airlightPct` | Slider | `0.900 – 0.999` | `0.992` | Histogram quantile sampled within the active ROI to estimate veil brightness. |
| `airlightRoi` | Select | `0 – 3` | `Upper Horizon` | Spatial sampling mask (`Full Frame`, `Upper Horizon Top 50%`, `Horizon Band 30–70%`, `Center Corridor`). |

### Group 02 — Local Contrast & Clarity
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `cgain` | Slider | `1.0x – 12.0x` | `5.2x` | Peak local adaptive contrast amplification inversely proportional to local deviation. |
| `flat` | Slider | `0.00 – 1.00` | `0.55` | Equalizes local mean brightness toward `midtone`. |
| `midtone` | Slider | `0.20 – 0.70` | `0.44` | Target luminance anchor for local brightness equalization. |
| `sharpen` | Slider | `0.00 – 2.00` | `0.36` | High-frequency unsharp mask clarity gain for distant road signs and curbs. |
| `sharpenRadius` | Slider | `0.50 – 3.00 px` | `1.25 px` | Spatial texel offset of the unsharp mask detail kernel. |

### Group 03 — Radiometry & Tone Curve
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `expo` | Slider | `0.30x – 3.50x` | `1.20x` | Linear radiometric exposure multiplier. |
| `gam` | Slider | `0.35 – 2.20` | `0.86` | Power-law gamma exponent ($< 1$ lifts dark road shadows). |
| `scurve` | Slider | `0.00 – 1.00` | `0.22` | Smooth Hermite S-curve contrast shaping ($3Y^2 - 2Y^3$). |
| `shadows` | Slider | `-1.00 – 1.00` | `0.14` | Targeted lift (`+`) or crush (`-`) of low-luminance shadow zones. |
| `highlights` | Slider | `-1.00 – 1.00` | `-0.16` | Targeted compression (`-`) or boost (`+`) of upper highlights. |
| `blackPoint` | Slider | `0.000 – 0.300` | `0.020` | Anchors residual gray haze floor below this value to true `#000000`. |
| `whitePoint` | Slider | `0.700 – 1.000` | `0.980` | Peak output white-point ceiling normalization. |

### Group 04 — Glare & Lens Control
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `glareSuppress` | Slider | `0.00 – 1.00` | `0.35` | Pre-dehaze soft-knee compression on oncoming headlights and specular streetlamps. |
| `glareThreshold` | Slider | `0.50 – 0.98` | `0.82` | Luminance knee threshold above which specular blooms roll off. |
| `vignette` | Slider | `-1.00 – 1.00` | `0.12` | Negative values lift dark wide-angle lens corners; positive darkens frame periphery. |

### Group 05 — Temporal & Spatial Noise Reduction
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `nr` | Slider | `0.00 – 0.95` | `0.42` | Frame-to-frame exponential accumulation weight. |
| `motionGate` | Slider | `0.00 – 1.00` | `0.65` | Rejects temporal history on moving pixels to prevent motion ghosting. |
| `dn` | Slider | `0.00 – 1.00` | `0.45` | Edge-aware 9-tap spatial bilateral smoothing. |
| `dither` | Slider | `0.00 – 1.00` | `0.40` | Sub-LSB Interleaved Gradient Noise dithering to prevent 8-bit fog banding. |

### Group 06 — Road Geometry & Edges
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `edge` | Slider | `0.00 – 1.00` | `0.50` | Blend weight of detected road markings and obstacle contours. |
| `edgeOp` | Select | `0 – 2` | `Scharr` | Gradient kernel: `Scharr (Rotational)`, `Sobel (3×3 Classic)`, or `Symmetric Lane-Ridge`. |
| `edgeThresh` | Slider | `0.02 – 0.50` | `0.16` | Gradient magnitude noise gate floor. |
| `edgeRadius` | Slider | `0.75 – 3.00 px` | `1.40 px` | Kernel sampling stride in texels. |
| `edgeStyle` | Select | `0 – 2` | `Pure White` | Monochrome edge polarity: `Pure White (#FFFFFF)`, `Auto-Invert Contrast`, or `Dark Ink (#000000)`. |
| `horizonCut` | Slider | `0.00 – 0.85` | `0.28` | Masks out upper-frame sky/tree clutter above the horizon line. |
| `corridorFocus` | Slider | `0.00 – 1.00` | `0.30` | Concentrates edge reinforcement inside the forward perspective driving cone. |

### Group 07 — Structural Abstraction
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `toon` | Toggle | `OFF / ON` | `OFF` | Enables half-res structure-tensor bilateral flow + ETF contour integration + stepped tones. |
| `levels` | Slider | `2 – 16` | `6` | Number of quantized monochrome/tonal luminance bands. |
| `ink` | Slider | `0.00 – 1.00` | `0.88` | Weight of Edge-Tangent-Flow connected structural ink contours. |
| `abst` | Slider | `0.00 – 1.00` | `0.55` | Anisotropic smoothing range parameter along edge eigenvectors. |

### Group 08 — Optics & Output Matrix
| Key | Control | Range | Default | Description |
| :-- | :-----: | :---: | :-----: | :---------- |
| `mono` | Slider | `0.00 – 1.00` | `1.00` | `1.00` enforces pure monochrome B&W output; `0.00` retains scene chroma. |
| `invert` | Toggle | `OFF / ON` | `OFF` | Photometric negative inversion (dark features on white background). |
| `zoom` | Slider | `1.00x – 4.00x` | `1.00x` | Digital optical zoom into distant road horizon. |
| `panX` | Slider | `-1.00 – 1.00` | `0.00` | Horizontal ROI shift when zoomed. |
| `panY` | Slider | `-1.00 – 1.00` | `0.00` | Vertical ROI shift when zoomed. |

---

## 2. Diagnostic Viewport Modes (`VIEW` / `C`)

1. **`enhanced` (`ENH`)** — Full processed Sightline optical output.
2. **`split-v` (`SPL-V`)** — Draggable vertical split (`Left: Raw Sensor` | `Right: Enhanced`).
3. **`split-h` (`SPL-H`)** — Draggable horizontal split (`Top: Raw Sensor` / `Bottom: Enhanced`).
4. **`quad` (`QUAD`)** — Simultaneous $2 \times 2$ telemetry matrix:
   - Top-Left: Aligned Raw Input
   - Top-Right: Atmospheric Transmission Depth Map $t(x)$
   - Bottom-Left: Pure Structural Edge / Lane Radar
   - Bottom-Right: Enhanced Sightline Output
5. **`transmission` (`DEPTH`)** — Fullscreen grayscale visualization of medium transmission $t(x)$ (darker = denser fog / greater optical depth).
6. **`edges` (`RADAR`)** — Fullscreen high-contrast structural radar isolating road markings and vehicle silhouettes on pure `#000000`.
7. **`raw` (`RAW`)** — Unprocessed aligned sensor feed.

---

## 3. Physical Mount, Windshield HUD & Telemetry Options

- **Windshield HUD Horizontal Mirror (`M`)** — Mirrors the rendered frame horizontally so placing a phone or tablet flat on a dashboard reflects a right-side-up heads-up image onto the lower windshield glass.
- **Inverted Mount Vertical Flip** — Flips Y axis for overhead sun-visor or inverted suction mounts.
- **Sensor Quadrant Rotation (`0° / 90° / 180° / 270°`)** — Aligns arbitrarily oriented cradle mounts.
- **Internal Resolution Ceiling (`640px / 960px / 1280px / 1920px`) + Auto FPS Governor** — Balances optical sharpness against battery draw and thermal throttling.
## 4. Interactive 3D Road Simulator Controls (24)

Accessible directly inside the Sidecar's **3D Road** tab (or press `G`), with 6 one-tap scenes (`Interstate Fog`, `Alpine Whiteout`, `Midnight Glare`, `Valley Mist`, `Storm Expressway`, `Hazard Obstacle`), live road visibility distance in meters, Pause/Resume, and Before/After comparison:

- **Weather & Fog (7):** `Fog Thickness`, `Drifting Mist Patches`, `Fog Brightness`, `Daylight`, `Rain or Snow` (`None` / `Rain` / `Snow`), `Rain / Snow Strength`, `Wet Road Reflections`.
- **Road & Speed (6):** `Driving Speed` (`0 – 160 km/h`), `Road Curves`, `Hills`, `Road Size` (`2-Lane` / `4-Lane` / `6-Lane`), `Guardrails & Reflectors`, `Highway Overpasses`.
- **Traffic, Lights & Hazards (5):** `Cars Ahead` (`0 – 4`), `Oncoming Headlights` (`0 – 3`), `Streetlights`, `Your Headlight Glow`, `Hidden Road Hazard` (`None` / `Stalled Car` / `Person Crossing` / `Traffic Cones`).
- **Car View & Windshield (6):** `Driver Height` (`0.95 – 2.40 m`), `Lane Position`, `Camera Lens View`, `Raindrops on Glass`, `Windshield Wipers` (`Off` / `Slow` / `Fast`), `Camera Grain`.
