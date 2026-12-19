import { describe, expect, it } from 'vitest';
import {
  createDefaultState,
  decodeParamsFromHash,
  encodeParamsToHash,
  exportConfigJson,
  importConfigJson,
  loadPersistedState,
  savePersistedState,
} from '../src/services/storage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('State Persistence & Portability', () => {
  it('round-trips optical parameters and view mode through shareable URL hash', () => {
    const state = createDefaultState();
    state.params.omega = 0.93;
    state.params.edgeOp = 2;
    state.params.zoom = 2.25;

    const hash = encodeParamsToHash(state.params, 'quad');
    expect(hash.startsWith('#sl=')).toBe(true);

    const decoded = decodeParamsFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.viewMode).toBe('quad');
    expect(decoded!.params.omega).toBeCloseTo(0.93, 2);
    expect(decoded!.params.edgeOp).toBe(2);
    expect(decoded!.params.zoom).toBeCloseTo(2.25, 2);
  });

  it('exports and imports JSON configuration including custom presets', () => {
    const state = createDefaultState();
    state.params.sharpen = 1.44;
    state.viewMode = 'edges';
    state.customPresets.push({
      id: 'c1',
      name: 'Expressway Fog',
      shortCode: 'EXP',
      description: 'Test profile',
      builtIn: false,
      params: { ...state.params },
    });

    const json = exportConfigJson(state);
    const fresh = createDefaultState();
    const imported = importConfigJson(json, fresh);

    expect(imported.viewMode).toBe('edges');
    expect(imported.params.sharpen).toBeCloseTo(1.44, 2);
    expect(imported.customPresets.length).toBe(1);
    expect(imported.customPresets[0].name).toBe('Expressway Fog');
  });

  it('persists to storage and recovers gracefully from corrupted entries', () => {
    const mem = new MemoryStorage();
    const state = createDefaultState();
    state.mount.windshieldHudMirror = true;
    state.hud.oledDimmer = 0.65;

    savePersistedState(state, mem);
    const loaded = loadPersistedState(mem);
    expect(loaded.mount.windshieldHudMirror).toBe(true);
    expect(loaded.hud.oledDimmer).toBeCloseTo(0.65, 2);

    mem.setItem('sightline.state.v1', '{broken-json');
    const fallback = loadPersistedState(mem);
    expect(fallback.presetId).toBe(createDefaultState().presetId);
  });
});
