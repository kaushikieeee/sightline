# Contributing to Sightline

Thank you for your interest in contributing to **Sightline**. This guide outlines architectural conventions, local verification commands, and pull request requirements.

---

## Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/kaushikieeee/sightline.git
   cd sightline
   npm install
   ```
2. Start the Vite development server:
   ```bash
   npm run dev
   ```

---

## Engineering & Design Standards

1. **Zero Chromatic / AI UI Colors** — Sightline's interface is strictly achromatic (`#000000`, `#FFFFFF`, and neutral grayscale `R = G = B`). Do not introduce chromatic accents, gradients, or saturated badges into CSS or HUD overlays.
2. **WebGL2 + WebGL1 Compatibility** — All shaders in `src/gl/shaders.ts` must conform to GLSL ES 1.00 rules (constant loop bounds, explicit float literals, no dynamic array indexing) so both WebGL2 and WebGL1 mobile GPUs compile cleanly.
3. **Zero Runtime Bloat** — Do not add runtime UI framework dependencies. Keep all runtime code in lean, strictly typed TypeScript (`strict: true`).
4. **Declarative Parameters** — When adding a new optical parameter:
   - Declare its key in `src/types/pipeline.ts` (`ParamKey`).
   - Add its descriptor with bounds, precision, and tooltip to `src/config/parameters.ts`.
   - Bind its uniform in `src/gl/engine.ts` and `src/gl/shaders.ts`.
   - Document it in `docs/OPTIONS_REFERENCE.md` and update `tests/parameters.test.ts`.

---

## Pre-Submission Verification

Every pull request must pass all three checks locally before opening:

```bash
npm run typecheck
npm test
npm run build
```

Use clear, imperative commit messages (`feat(gl): add symmetric lane-ridge operator`, `docs: document ETF line integral pass`).
