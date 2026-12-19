/**
 * @fileoverview State persistence, JSON profile import/export, and compact URL hash encoding
 * for Sightline optical configurations.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import { PARAM_DESCRIPTORS, createDefaultParams, sanitizeParams } from '../config/parameters';
import { BUILTIN_PRESETS } from '../config/presets';
import type {
  HudOptions,
  MountTransform,
  OpticalParams,
  OpticalPreset,
  ResolutionTier,
  SightlineState,
  ViewMode,
} from '../types/pipeline';

export const STORAGE_KEY = 'sightline.state.v1';

const VALID_VIEW_MODES: ReadonlyArray<ViewMode> = [
  'enhanced',
  'split-v',
  'split-h',
  'quad',
  'transmission',
  'edges',
  'raw',
];

const VALID_TIERS: ReadonlyArray<ResolutionTier> = [640, 960, 1280, 1920];

/**
 * Creates a clean factory-default `SightlineState`.
 *
 * @returns {SightlineState} Initial application state.
 */
export function createDefaultState(): SightlineState {
  const defaultPreset = BUILTIN_PRESETS[0];
  return {
    presetId: defaultPreset.id,
    params: { ...defaultPreset.params },
    viewMode: 'enhanced',
    splitPos: 0.5,
    resolutionTier: 1280,
    autoFpsGovernor: true,
    hud: {
      showTelemetry: true,
      showReticle: false,
      showCorridor: false,
      showGrid: false,
      horizonY: 0.46,
      laneSpread: 0.68,
      oledDimmer: 1.0,
    },
    mount: {
      windshieldHudMirror: false,
      flipVertical: false,
      rotation: 0,
    },
    customPresets: [],
  };
}

function sanitizeHud(raw: Partial<HudOptions> | undefined, fallback: HudOptions): HudOptions {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  return {
    showTelemetry: typeof raw.showTelemetry === 'boolean' ? raw.showTelemetry : fallback.showTelemetry,
    showReticle: typeof raw.showReticle === 'boolean' ? raw.showReticle : fallback.showReticle,
    showCorridor: typeof raw.showCorridor === 'boolean' ? raw.showCorridor : fallback.showCorridor,
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : fallback.showGrid,
    horizonY:
      typeof raw.horizonY === 'number' && Number.isFinite(raw.horizonY)
        ? Math.min(0.85, Math.max(0.15, raw.horizonY))
        : fallback.horizonY,
    laneSpread:
      typeof raw.laneSpread === 'number' && Number.isFinite(raw.laneSpread)
        ? Math.min(1.0, Math.max(0.25, raw.laneSpread))
        : fallback.laneSpread,
    oledDimmer:
      typeof raw.oledDimmer === 'number' && Number.isFinite(raw.oledDimmer)
        ? Math.min(1.0, Math.max(0.25, raw.oledDimmer))
        : fallback.oledDimmer,
  };
}

function sanitizeMount(
  raw: Partial<MountTransform> | undefined,
  fallback: MountTransform
): MountTransform {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const rot = raw.rotation;
  const validRot: 0 | 90 | 180 | 270 =
    rot === 90 || rot === 180 || rot === 270 || rot === 0 ? rot : fallback.rotation;
  return {
    windshieldHudMirror:
      typeof raw.windshieldHudMirror === 'boolean'
        ? raw.windshieldHudMirror
        : fallback.windshieldHudMirror,
    flipVertical:
      typeof raw.flipVertical === 'boolean' ? raw.flipVertical : fallback.flipVertical,
    rotation: validRot,
  };
}

function sanitizeCustomPresets(raw: unknown): OpticalPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: OpticalPreset[] = [];
  for (const item of raw) {
    if (item && typeof item === 'object' && typeof (item as OpticalPreset).name === 'string') {
      const p = item as Partial<OpticalPreset>;
      const cleanName = p.name!.trim().slice(0, 32);
      if (!cleanName) continue;
      out.push({
        id: typeof p.id === 'string' && p.id ? p.id : `custom-${Date.now()}-${out.length}`,
        name: cleanName,
        shortCode: cleanName.slice(0, 3).toUpperCase(),
        description: typeof p.description === 'string' ? p.description : 'Custom user profile',
        builtIn: false,
        params: sanitizeParams((p.params ?? {}) as Record<string, unknown>, createDefaultParams()),
      });
    }
  }
  return out;
}

/**
 * Loads and validates persisted `SightlineState` from `localStorage`.
 *
 * @param {Storage} [storage] - Storage provider (defaults to `window.localStorage`).
 * @returns {SightlineState} Hydrated state.
 */
export function loadPersistedState(storage?: Storage): SightlineState {
  const base = createDefaultState();
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return base;
    const rawStr = store.getItem(STORAGE_KEY);
    if (!rawStr) return base;
    const parsed = JSON.parse(rawStr) as Partial<SightlineState>;
    if (!parsed || typeof parsed !== 'object') return base;

    return {
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : base.presetId,
      params: sanitizeParams((parsed.params ?? {}) as Record<string, unknown>, base.params),
      viewMode: VALID_VIEW_MODES.includes(parsed.viewMode as ViewMode)
        ? (parsed.viewMode as ViewMode)
        : base.viewMode,
      splitPos:
        typeof parsed.splitPos === 'number' && Number.isFinite(parsed.splitPos)
          ? Math.min(0.95, Math.max(0.05, parsed.splitPos))
          : base.splitPos,
      resolutionTier: VALID_TIERS.includes(parsed.resolutionTier as ResolutionTier)
        ? (parsed.resolutionTier as ResolutionTier)
        : base.resolutionTier,
      autoFpsGovernor:
        typeof parsed.autoFpsGovernor === 'boolean' ? parsed.autoFpsGovernor : base.autoFpsGovernor,
      hud: sanitizeHud(parsed.hud, base.hud),
      mount: sanitizeMount(parsed.mount, base.mount),
      customPresets: sanitizeCustomPresets(parsed.customPresets),
    };
  } catch {
    return base;
  }
}

/**
 * Saves `SightlineState` to `localStorage`.
 *
 * @param {SightlineState} state - State to persist.
 * @param {Storage} [storage] - Optional storage override.
 */
export function savePersistedState(state: SightlineState, storage?: Storage): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    store?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

/**
 * Encodes non-default optical parameters into a compact URL query/hash string (`#sl=...`).
 *
 * @param {OpticalParams} params - Parameter set to serialize.
 * @param {ViewMode} [viewMode='enhanced'] - Active view mode.
 * @returns {string} Hash fragment beginning with `#sl=`.
 */
export function encodeParamsToHash(params: OpticalParams, viewMode: ViewMode = 'enhanced'): string {
  const defaults = createDefaultParams();
  const delta: Record<string, number | string> = {};
  for (const desc of PARAM_DESCRIPTORS) {
    const val = params[desc.key];
    if (Math.abs(val - defaults[desc.key]) > 1e-5) {
      delta[desc.key] = Number(val.toFixed(desc.precision ?? 3));
    }
  }
  if (viewMode !== 'enhanced') {
    delta._vm = viewMode;
  }
  const encoded = encodeURIComponent(btoa(JSON.stringify(delta)));
  return `#sl=${encoded}`;
}

/**
 * Decodes a `#sl=...` URL hash fragment back into validated parameters.
 *
 * @param {string} hash - Location hash string.
 * @returns {{ params: OpticalParams; viewMode?: ViewMode } | null} Decoded payload or null if absent/invalid.
 */
export function decodeParamsFromHash(
  hash: string
): { params: OpticalParams; viewMode?: ViewMode } | null {
  if (!hash || !hash.includes('sl=')) return null;
  try {
    const match = /sl=([^&]+)/.exec(hash);
    if (!match?.[1]) return null;
    const json = atob(decodeURIComponent(match[1]));
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const vm = parsed._vm;
    const viewMode = VALID_VIEW_MODES.includes(vm as ViewMode) ? (vm as ViewMode) : undefined;
    const params = sanitizeParams(parsed, createDefaultParams());
    return { params, viewMode };
  } catch {
    return null;
  }
}

/**
 * Exports full optical configuration & custom presets as formatted JSON text.
 *
 * @param {SightlineState} state - Current application state.
 * @returns {string} Pretty-printed JSON configuration document.
 */
export function exportConfigJson(state: SightlineState): string {
  return JSON.stringify(
    {
      schema: 'sightline.config.v1',
      exportedAt: new Date().toISOString(),
      presetId: state.presetId,
      viewMode: state.viewMode,
      params: state.params,
      hud: state.hud,
      mount: state.mount,
      customPresets: state.customPresets,
    },
    null,
    2
  );
}

/**
 * Parses and validates an imported JSON configuration payload.
 *
 * @param {string} jsonText - Raw JSON file contents.
 * @param {SightlineState} currentState - Current state used as fallback base.
 * @returns {SightlineState} Sanitized merged state.
 * @throws {Error} When JSON is malformed or missing parameter objects.
 */
export function importConfigJson(jsonText: string, currentState: SightlineState): SightlineState {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid Sightline JSON configuration.');
  }
  const paramsObj = (raw.params ?? raw) as Record<string, unknown>;
  const importedCustom = sanitizeCustomPresets(raw.customPresets);
  const existingIds = new Set(currentState.customPresets.map((p) => p.id));
  const mergedCustom = [
    ...currentState.customPresets,
    ...importedCustom.filter((p) => !existingIds.has(p.id)),
  ];

  return {
    ...currentState,
    presetId: typeof raw.presetId === 'string' ? raw.presetId : 'custom',
    viewMode: VALID_VIEW_MODES.includes(raw.viewMode as ViewMode)
      ? (raw.viewMode as ViewMode)
      : currentState.viewMode,
    params: sanitizeParams(paramsObj, currentState.params),
    hud: sanitizeHud(raw.hud as Partial<HudOptions> | undefined, currentState.hud),
    mount: sanitizeMount(raw.mount as Partial<MountTransform> | undefined, currentState.mount),
    customPresets: mergedCustom,
  };
}
