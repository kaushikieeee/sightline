# Security & Privacy Policy

## Privacy Architecture

Sightline is architected as a **100% client-side, zero-upload optical instrument**:

- **Zero Media Transmission** — Camera streams (`MediaStream`), uploaded test photos, uploaded dashcam videos, snapshots, and recorded clips are processed exclusively in local WebGL/Canvas memory on your device. No pixel, telemetry metric, or metadata ever leaves the browser.
- **Zero Analytics or Trackers** — Sightline embeds no third-party scripts, fonts, beacons, or telemetry endpoints.
- **Local-Only Persistence** — User presets and parameter states are stored exclusively in browser `localStorage` (`sightline.state.v1`) or explicitly exported by the user via JSON / URL hash fragments.

## Supported Versions

| Version | Supported |
| :------ | :-------: |
| `1.0.x` | Yes |

## Reporting a Vulnerability

If you discover a security issue (e.g., DOM XSS via imported JSON profile or URL hash parsing), please **do not** open a public GitHub issue. Report it privately to **Kaushik S** at `kaushiknm1@gmail.com` with reproduction steps. You will receive an initial response within 72 hours.
