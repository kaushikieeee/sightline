# Optical & Mathematical Algorithms

Sightline implements a real-time, single-frame + temporal-history inversion of atmospheric scattering combined with local contrast normalization and orientation-aligned road feature extraction.

---

## 1. Atmospheric Scattering & Dark Channel Prior Inversion

Under the Koschmieder atmospheric dichromatic model, observed sensor irradiance $I(x)$ at pixel $x$ through homogeneous fog is a convex combination of intrinsic scene radiance $J(x)$ attenuated by medium transmission $t(x) = e^{-\beta d(x)}$ and global atmospheric airlight $A$:

$$I(x) = J(x)\,t(x) + A\bigl(1 - t(x)\bigr)$$

### 1.1 Multi-Scale Local Dark Channel
In Pass 1 (`FS_DOWN_STATS`), an $8 \times 8$ neighborhood is downsampled using 16 hardware-bilinear taps at offsets $(\pm 1, \pm 3)$ texels to compute the patchwise minimum channel and mean luminance:

$$D(x) = \frac{1}{|\Omega(x)|} \sum_{y \in \Omega(x)} \min_{c \in \{R,G,B\}} I_c(y), \qquad \mu_Y(x) = \frac{1}{|\Omega(x)|} \sum_{y \in \Omega(x)} Y(y)$$

Followed by $N \in [1, 5]$ separable 9-tap Gaussian smoothing passes (`patchPasses`), yielding a halo-resistant transmission estimate without expensive per-frame soft matting:

$$t(x) = \operatorname{clamp}\!\left(1 - \omega\,\frac{\tilde{D}(x)}{\max(A, 0.15)},\; t_0,\; 1.0\right)$$

where $\omega \in [0, 1]$ controls haze removal strength and $t_0 \in [0.05, 0.60]$ (`tFloor`) bounds maximum noise amplification at distant optical infinity.

### 1.2 ROI Histogram Quantile Airlight Estimator
Naive brightest-pixel airlight estimation fails on roadways when oncoming headlights or reflective hood paint occupy the top $0.1\%$ of pixels. Sightline partitions the $1/8$-scale luminance map by spatial ROI (`airlightRoi` — e.g., `Upper Horizon Top 50%` or `Horizon Band 35–75%`) and selects the $q$-th luminance quantile ($q \in [0.90, 0.999]$), smoothed temporally via an exponential moving average:

$$A_k = 0.8\,A_{k-1} + 0.2\,\max\!\bigl(0.20,\; Q_q(\mu_Y \mid \text{ROI})\bigr)$$

---

## 2. Pre-Dehaze Headlight Glare Soft-Knee Compression

Before temporal accumulation and local contrast gain, localized specular blooms above `glareThreshold` ($\tau_g$) undergo rational soft-knee compression controlled by `glareSuppress` ($\alpha_g$):

$$Y_{\text{comp}} = \tau_g + (1 - \tau_g)\,\frac{e}{1 + e\,(1 + 3\alpha_g)}, \qquad e = \frac{Y - \tau_g}{1 - \tau_g}$$

scaling RGB channels proportionally by $\operatorname{mix}(Y, Y_{\text{comp}}, \alpha_g) / Y$.

---

## 3. Motion-Gated Temporal Denoising

Standard exponential frame averaging $A_t = (1 - \eta) A_{t-1} + \eta I_t$ causes severe ghost trails on moving vehicles and dashed lane markings. Sightline gates history retention per pixel using temporal luminance discrepancy $\Delta Y = |Y(I_t) - Y(A_{t-1})|$:

$$m(x) = \operatorname{smoothstep}\!\bigl(0.008,\; \operatorname{mix}(0.36, 0.035, g_m),\; \Delta Y(x)\bigr)\cdot g_m$$

$$k(x) = \operatorname{clamp}\!\bigl((1 - \eta) + \eta\,m(x),\; 0.02,\; 1.0\bigr), \qquad A_t(x) = \operatorname{mix}\bigl(A_{t-1}(x),\, I_t(x),\, k(x)\bigr)$$

Static asphalt ($\Delta Y \approx \text{shot noise}$) receives full temporal noise suppression, while moving edges ($\Delta Y \gg 0$) snap immediately to live sensor input.

---

## 4. Deviation-Normalized Local Contrast & Unsharp Clarity

Given recovered scene luminance $J(x) = (Y(x) - A)/t(x) + A$, dehazed local mean $\mu_J = (\tilde{\mu}_Y - A)/t + A$, and dehazed local mean absolute deviation $\sigma_J = \tilde{\sigma}_Y / t$, adaptive local contrast gain $G(x)$ boosts low-contrast fog-veiled detail up to `cgain` ($G_{\max}$):

$$G(x) = \operatorname{mix}\!\left(1.0,\; \operatorname{clamp}\!\left(\frac{0.075}{\sigma_J(x) + 0.004},\; 1.0,\; G_{\max}\right),\; w_{\text{lit}}(x)\right)$$

$$Y_{\text{out}}(x) = \operatorname{mix}\bigl(\mu_J(x),\, M_{\text{target}},\, f_{\text{flat}}\cdot w_{\text{lit}}(x)\bigr) + \bigl(J(x) - \mu_J(x)\bigr)\,G(x)$$

where $w_{\text{lit}}(x) = \operatorname{smoothstep}(0.02, 0.11, \tilde{\mu}_Y)$ prevents noise explosion in pitch-black unlit borders.

---

## 5. Multi-Operator Road Geometry & Horizon Corridor Masking

Sightline provides three selectable structural feature operators scaled by local gain $G(x)$:

1. **Scharr $3\times 3$ Rotational Operator (`edgeOp = 0`)**: Minimizes angular gradient error on diagonal perspective lane lines using weights $[3, 10, 3]$.
2. **Sobel $3\times 3$ Classic Operator (`edgeOp = 1`)**: Standard $[1, 2, 1]$ first-derivative gradient magnitude.
3. **Symmetric Dual-Width Bright-Ridge Detector (`edgeOp = 2`)**: Specifically isolates narrow bright features flanked by darker pavement on both sides ($\max_\theta \min(Y_0 - Y_{+\theta}, Y_0 - Y_{-\theta})$ across 4 orientations and 2 spatial widths), rejecting broad shadow boundaries.

Detected gradients are multiplied by a vertical **Sky/Horizon Cutoff** (`horizonCut`) and a **Perspective Road Trapezoid** (`corridorFocus`) so overhead tree branches and sky clouds do not trigger false edge overlays.

---

## 6. Structure Tensor Anisotropic Flow & ETF Contours

When Structural Abstraction (`toon = 1`) is enabled:

1. **Smoothed Structure Tensor (`FS_STRUCTURE_TENSOR`)**: Computes outer product $J_0 = \nabla Y \otimes \nabla Y = \begin{pmatrix} E & F \\ F & G \end{pmatrix}$ and smooths components via Gaussian blur.
2. **Eigenvector Orientation Extraction**: Closed-form major eigenvector $g = (\lambda_1 - G, F) / \|(\lambda_1 - G, F)\|$ yields edge normal direction, and $t = (-g_y, g_x)$ yields local **Edge-Tangent Flow (ETF)**.
3. **Orientation-Aligned Bilateral Filter (`FS_FLOW_BILATERAL`)**: 3 separable passes smooth across $g$ ($\sigma = 2.0$) and along tangent $t$ ($\sigma = 4.0$), homogenizing road asphalt while keeping lane edges razor-sharp.
4. **DoG + ETF Line Integral Convolution (`FS_DOG_RIDGE`, `FS_ETF_FLOW`)**: Integrates 1D Difference-of-Gaussians and dual-width lane ridges forward and backward 8 steps along the curved ETF vector field, joining fragmented dashed lane markings into continuous crisp strokes.
