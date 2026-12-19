/**
 * @fileoverview Main Sightline application entrypoint wiring the WebGL optical pipeline,
 * 42-parameter inspector, preset management, camera/video/photo/synthetic inputs,
 * diagnostic viewport modes, keyboard shortcuts, and PWA offline service worker.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import './styles/main.css';
import {
  PARAM_DESCRIPTORS,
  PARAM_GROUPS,
  formatParamValue,
  getParamsByGroup,
} from './config/parameters';
import { BUILTIN_PRESETS, findPresetById } from './config/presets';
import { type FrameSource, SightlineEngine } from './gl/engine';
import { CameraService } from './services/camera';
import { ViewportRecorder, exportCanvasSnapshot } from './services/capture';
import {
  createDefaultState,
  decodeParamsFromHash,
  encodeParamsToHash,
  exportConfigJson,
  importConfigJson,
  loadPersistedState,
  savePersistedState,
} from './services/storage';
import { SyntheticFogSimulator } from './services/synthetic';
import type {
  InputSourceKind,
  OpticalPreset,
  ParamDescriptor,
  ParamKey,
  ResolutionTier,
  SightlineState,
  SyntheticSceneMode,
  ViewMode,
} from './types/pipeline';
import { renderMonochromeHistogram, renderTacticalHud } from './ui/hud';

const VIEW_MODE_ORDER: ReadonlyArray<{ mode: ViewMode; short: string }> = [
  { mode: 'enhanced', short: 'ENH' },
  { mode: 'split-v', short: 'SPL-V' },
  { mode: 'split-h', short: 'SPL-H' },
  { mode: 'quad', short: 'QUAD' },
  { mode: 'transmission', short: 'DEPTH' },
  { mode: 'edges', short: 'RADAR' },
  { mode: 'raw', short: 'RAW' },
];

const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

// --- State Initialization ---
let state: SightlineState = loadPersistedState();
const urlPayload = decodeParamsFromHash(window.location.hash);
if (urlPayload) {
  state.params = urlPayload.params;
  state.presetId = 'custom';
  if (urlPayload.viewMode) state.viewMode = urlPayload.viewMode;
}

// --- Core DOM Elements ---
const glCanvas = $<HTMLCanvasElement>('cv');
const hudCanvas = $<HTMLCanvasElement>('hudCv');
const histCanvas = $<HTMLCanvasElement>('histCv');
const videoEl = $<HTMLVideoElement>('vid');
const topBar = $('bar');
const inspector = $('inspector');
const telemetryCard = $('telemetryCard');
const startScreen = $('startScreen');
const launchErr = $('launchErr');
const statusBadge = $('statusBadge');
const quadLabels = $('quadLabels');
const videoTransport = $('videoTransport');
const helpModal = $('helpModal');

// --- Services ---
let engine: SightlineEngine | null = null;
try {
  engine = new SightlineEngine(glCanvas);
} catch (err) {
  showLaunchError(err instanceof Error ? err.message : String(err));
}

const cameraService = new CameraService();
const recorder = new ViewportRecorder();
let simulator: SyntheticFogSimulator | null = null;

let activeSourceKind: InputSourceKind = 'none';
let activeFrameSource: FrameSource | null = null;
let uiVisible = true;
let inspectorOpen = false;
let holdRawPeek = false;
let loopStarted = false;

// Control DOM bindings for fast sync
const paramControlRefs = new Map<
  ParamKey,
  { input: HTMLInputElement | HTMLSelectElement; readout?: HTMLElement; wrapper: HTMLElement }
>();

function showLaunchError(msg: string): void {
  launchErr.textContent = `ERR // ${msg}`;
  launchErr.classList.remove('hidden');
}

function flashStatus(text: string, durationMs = 1800): void {
  statusBadge.textContent = text;
  statusBadge.classList.remove('hidden');
  if (durationMs > 0) {
    window.setTimeout(() => {
      if (statusBadge.textContent === text && !recorder.isRecording() && !holdRawPeek) {
        statusBadge.classList.add('hidden');
      }
    }, durationMs);
  }
}

function persist(): void {
  savePersistedState(state);
}

// --- Build Preset Top Strip ---
function renderPresetButtons(): void {
  const strip = $('presetStrip');
  strip.innerHTML = '';

  const allPresets: ReadonlyArray<OpticalPreset> = [...BUILTIN_PRESETS, ...state.customPresets];
  allPresets.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = preset.id === state.presetId ? 'on' : '';
    const keyHint = idx < 9 ? `[${idx + 1}] ` : '';
    btn.title = `${keyHint}${preset.name} — ${preset.description}`;
    btn.textContent = preset.name.toUpperCase();
    btn.addEventListener('click', () => applyPreset(preset));
    strip.appendChild(btn);
  });
}

function applyPreset(preset: OpticalPreset): void {
  state.presetId = preset.id;
  state.params = { ...preset.params };
  syncAllControls();
  persist();
  flashStatus(`PRESET // ${preset.name.toUpperCase()}`, 1200);
}

// --- Build 42-Parameter Inspector ---
function buildParameterInspector(): void {
  const container = $('paramGroupsContainer');
  container.innerHTML = '';

  PARAM_GROUPS.forEach((group, groupIdx) => {
    const section = document.createElement('div');
    section.className = `p-group${groupIdx < 2 ? ' open' : ''}`;
    section.dataset.group = group.key;

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = 'p-group-head';
    headerBtn.innerHTML = `
      <span class="p-group-title"><span class="p-group-code">${group.code}</span>${group.title.toUpperCase()}</span>
      <span class="mono p-group-chevron">${groupIdx < 2 ? '−' : '+'}</span>
    `;
    headerBtn.addEventListener('click', () => {
      const isOpen = section.classList.toggle('open');
      const chev = headerBtn.querySelector('.p-group-chevron');
      if (chev) chev.textContent = isOpen ? '−' : '+';
    });

    const body = document.createElement('div');
    body.className = 'p-group-body';

    const sub = document.createElement('p');
    sub.className = 'p-group-sub';
    sub.textContent = group.subtitle;
    body.appendChild(sub);

    const groupParams = getParamsByGroup(group.key);
    for (const desc of groupParams) {
      const ctrl = createParamControl(desc);
      body.appendChild(ctrl);
    }

    section.appendChild(headerBtn);
    section.appendChild(body);
    container.appendChild(section);
  });
}

function createParamControl(desc: ParamDescriptor): HTMLElement {
  if (desc.control === 'toggle') {
    const label = document.createElement('label');
    label.className = 'ctrl-toggle';
    label.title = desc.description;
    label.dataset.search = `${desc.label} ${desc.description} ${desc.key}`.toLowerCase();

    const span = document.createElement('span');
    span.className = 'ctrl-label';
    span.textContent = desc.label;

    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = state.params[desc.key] >= 0.5;
    chk.addEventListener('change', () => {
      state.params[desc.key] = chk.checked ? 1 : 0;
      state.presetId = 'custom';
      syncHeaderState();
      persist();
    });

    label.appendChild(span);
    label.appendChild(chk);
    paramControlRefs.set(desc.key, { input: chk, wrapper: label });
    return label;
  }

  if (desc.control === 'select' && desc.options) {
    const wrap = document.createElement('label');
    wrap.className = 'ctrl-row';
    wrap.title = desc.description;
    wrap.dataset.search = `${desc.label} ${desc.description} ${desc.key}`.toLowerCase();

    const span = document.createElement('span');
    span.className = 'ctrl-label';
    span.textContent = desc.label;

    const sel = document.createElement('select');
    for (const opt of desc.options) {
      const o = document.createElement('option');
      o.value = String(opt.value);
      o.textContent = opt.label;
      sel.appendChild(o);
    }
    sel.value = String(Math.round(state.params[desc.key]));
    sel.addEventListener('change', () => {
      state.params[desc.key] = Number(sel.value);
      state.presetId = 'custom';
      syncHeaderState();
      persist();
    });

    wrap.appendChild(span);
    wrap.appendChild(sel);
    paramControlRefs.set(desc.key, { input: sel, wrapper: wrap });
    return wrap;
  }

  // Default range slider control (double-click resets individual parameter to factory default)
  const wrap = document.createElement('label');
  wrap.className = 'ctrl-slider';
  wrap.title = `${desc.description} (Double-click slider to reset default: ${desc.defaultValue})`;
  wrap.dataset.search = `${desc.label} ${desc.description} ${desc.key}`.toLowerCase();

  const nameEl = document.createElement('span');
  nameEl.className = 'ctrl-label';
  nameEl.textContent = desc.label;

  const valEl = document.createElement('span');
  valEl.className = 'ctrl-val';
  valEl.textContent = formatParamValue(desc, state.params[desc.key]);

  const rng = document.createElement('input');
  rng.type = 'range';
  rng.min = String(desc.min);
  rng.max = String(desc.max);
  rng.step = String(desc.step);
  rng.value = String(state.params[desc.key]);

  rng.addEventListener('input', () => {
    const v = parseFloat(rng.value);
    state.params[desc.key] = v;
    valEl.textContent = formatParamValue(desc, v);
    state.presetId = 'custom';
    syncHeaderState();
    persist();
  });

  rng.addEventListener('dblclick', () => {
    state.params[desc.key] = desc.defaultValue;
    rng.value = String(desc.defaultValue);
    valEl.textContent = formatParamValue(desc, desc.defaultValue);
    state.presetId = 'custom';
    syncHeaderState();
    persist();
  });

  wrap.appendChild(nameEl);
  wrap.appendChild(valEl);
  wrap.appendChild(rng);
  paramControlRefs.set(desc.key, { input: rng, readout: valEl, wrapper: wrap });
  return wrap;
}

// --- Synchronize UI State ---
function syncHeaderState(): void {
  renderPresetButtons();

  const activePreset = findPresetById(state.presetId, state.customPresets);
  $('inspActivePreset').textContent = activePreset ? activePreset.name.toUpperCase() : 'CUSTOM PROFILE';

  const vmEntry = VIEW_MODE_ORDER.find((m) => m.mode === state.viewMode) ?? VIEW_MODE_ORDER[0];
  $('lblViewMode').textContent = vmEntry.short;
  $('bViewMode').classList.toggle('on', state.viewMode !== 'enhanced');
  $('bHudToggle').classList.toggle('on', state.hud.showTelemetry || state.hud.showReticle || state.hud.showCorridor);
  $('bMirrorHud').classList.toggle('on', state.mount.windshieldHudMirror);
  $('bTune').classList.toggle('on', inspectorOpen);

  quadLabels.classList.toggle('hidden', state.viewMode !== 'quad' || !uiVisible || activeSourceKind === 'none');
  telemetryCard.classList.toggle('hidden', !state.hud.showTelemetry || activeSourceKind === 'none');
  document.documentElement.style.setProperty('--oled-dimmer', String(state.hud.oledDimmer));
}

function syncAllControls(): void {
  for (const desc of PARAM_DESCRIPTORS) {
    const ref = paramControlRefs.get(desc.key);
    if (!ref) continue;
    const val = state.params[desc.key];
    if (desc.control === 'toggle') {
      (ref.input as HTMLInputElement).checked = val >= 0.5;
    } else if (desc.control === 'select') {
      (ref.input as HTMLSelectElement).value = String(Math.round(val));
    } else {
      (ref.input as HTMLInputElement).value = String(val);
      if (ref.readout) ref.readout.textContent = formatParamValue(desc, val);
    }
  }

  $<HTMLSelectElement>('selViewMode').value = state.viewMode;
  $<HTMLSelectElement>('selResTier').value = String(state.resolutionTier);
  $<HTMLInputElement>('chkAutoGov').checked = state.autoFpsGovernor;

  $<HTMLInputElement>('chkMirrorHud').checked = state.mount.windshieldHudMirror;
  $<HTMLInputElement>('chkFlipV').checked = state.mount.flipVertical;
  $<HTMLSelectElement>('selRotation').value = String(state.mount.rotation);

  $<HTMLInputElement>('chkShowTele').checked = state.hud.showTelemetry;
  $<HTMLInputElement>('chkShowReticle').checked = state.hud.showReticle;
  $<HTMLInputElement>('chkShowCorridor').checked = state.hud.showCorridor;
  $<HTMLInputElement>('chkShowGrid').checked = state.hud.showGrid;

  $<HTMLInputElement>('rngHorizonY').value = String(state.hud.horizonY);
  $('valHorizonY').textContent = state.hud.horizonY.toFixed(2);

  $<HTMLInputElement>('rngLaneSpread').value = String(state.hud.laneSpread);
  $('valLaneSpread').textContent = state.hud.laneSpread.toFixed(2);

  $<HTMLInputElement>('rngOledDim').value = String(state.hud.oledDimmer);
  $('valOledDim').textContent = `${Math.round(state.hud.oledDimmer * 100)}%`;

  renderCustomPresetList();
  syncHeaderState();
}

function renderCustomPresetList(): void {
  const list = $('customPresetList');
  list.innerHTML = '';
  if (state.customPresets.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'preset-empty';
    empty.textContent = 'No custom profiles saved yet.';
    list.appendChild(empty);
    return;
  }

  for (const preset of state.customPresets) {
    const row = document.createElement('div');
    row.className = 'preset-item';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'preset-item-name';
    nameSpan.textContent = preset.name;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '4px';

    const bLoad = document.createElement('button');
    bLoad.type = 'button';
    bLoad.textContent = 'LOAD';
    bLoad.addEventListener('click', () => applyPreset(preset));

    const bDel = document.createElement('button');
    bDel.type = 'button';
    bDel.textContent = 'DEL';
    bDel.addEventListener('click', () => {
      state.customPresets = state.customPresets.filter((p) => p.id !== preset.id);
      if (state.presetId === preset.id) state.presetId = 'custom';
      renderCustomPresetList();
      syncHeaderState();
      persist();
    });

    actions.appendChild(bLoad);
    actions.appendChild(bDel);
    row.appendChild(nameSpan);
    row.appendChild(actions);
    list.appendChild(row);
  }
}

// --- Input Source Acquisition ---
function enterInstrumentStage(kind: InputSourceKind, source: FrameSource): void {
  activeSourceKind = kind;
  activeFrameSource = source;
  engine?.resetHistory();

  startScreen.classList.add('hidden');
  topBar.classList.remove('hidden');
  videoTransport.classList.toggle('hidden', kind !== 'video');
  setUiVisibility(true);
  syncHeaderState();

  if (!loopStarted) {
    loopStarted = true;
    requestAnimationFrame(renderLoop);
  }
}

async function activateLiveCamera(deviceId?: string): Promise<void> {
  if (!engine) return;
  launchErr.classList.add('hidden');
  try {
    const caps = await cameraService.startCamera(videoEl, deviceId);
    $('bTorch').classList.toggle('hidden', !caps.torchSupported);
    $('bTorch').classList.remove('on');

    const hwZoomWrap = $('hwZoomWrap');
    hwZoomWrap.classList.toggle('hidden', !caps.zoomSupported);
    if (caps.zoomSupported) {
      const rng = $<HTMLInputElement>('rngHwZoom');
      rng.min = String(caps.zoomMin);
      rng.max = String(caps.zoomMax);
      rng.step = String(caps.zoomStep);
      rng.value = String(caps.zoomCurrent);
      $('valHwZoom').textContent = `${caps.zoomCurrent.toFixed(1)}x`;
    }

    const devices = await cameraService.listVideoDevices();
    $('bLens').classList.toggle('hidden', devices.length < 2);
    const sel = $<HTMLSelectElement>('selCameraDevice');
    sel.innerHTML = '';
    devices.forEach((d) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label;
      sel.appendChild(opt);
    });
    if (cameraService.getActiveDeviceId()) {
      sel.value = cameraService.getActiveDeviceId();
    }

    enterInstrumentStage('camera', videoEl);
    flashStatus('SOURCE // LIVE OPTICAL SENSOR');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    showLaunchError(`Camera initialization failed: ${msg}`);
    flashStatus(`ERR // ${msg}`, 3200);
  }
}

function activateSyntheticSimulator(): void {
  if (!engine) return;
  cameraService.stopCamera(videoEl);
  $('bTorch').classList.add('hidden');
  $('bLens').classList.add('hidden');
  if (!simulator) {
    simulator = new SyntheticFogSimulator(960, 540);
  }
  simulator.step();
  enterInstrumentStage('synthetic', simulator.canvas);
  flashStatus('SOURCE // KOSCHMIEDER FOG SIMULATOR');
}

function loadPhotoFile(file: File): void {
  if (!engine) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    cameraService.stopCamera(videoEl);
    $('bTorch').classList.add('hidden');
    $('bLens').classList.add('hidden');
    enterInstrumentStage('photo', img);
    flashStatus(`PHOTO // ${file.name.toUpperCase()}`);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showLaunchError('Unable to decode selected image file.');
  };
  img.src = url;
}

function loadVideoFile(file: File): void {
  if (!engine) return;
  cameraService.stopCamera(videoEl);
  $('bTorch').classList.add('hidden');
  $('bLens').classList.add('hidden');

  const url = URL.createObjectURL(file);
  videoEl.srcObject = null;
  videoEl.src = url;
  videoEl.loop = true;
  videoEl.muted = true;
  videoEl.play().catch(() => {});
  $('bVidPlay').textContent = 'PAUSE';
  enterInstrumentStage('video', videoEl);
  flashStatus(`VIDEO // ${file.name.toUpperCase()}`);
}

// --- Main Render & Telemetry Loop ---
let lastTeleUpdate = 0;

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderLoop(now: number): void {
  requestAnimationFrame(renderLoop);
  if (!engine || !activeFrameSource || activeSourceKind === 'none') return;

  if (activeSourceKind === 'synthetic' && simulator) {
    simulator.step(now);
  }

  engine.renderFrame(
    activeFrameSource,
    state.params,
    state.viewMode,
    state.splitPos,
    state.resolutionTier,
    state.autoFpsGovernor,
    state.mount,
    holdRawPeek
  );

  renderTacticalHud(hudCanvas, glCanvas, state.hud);

  if (now - lastTeleUpdate >= 200) {
    lastTeleUpdate = now;
    const tele = engine.getTelemetry(state.params);
    $('fpsReadout').textContent = `${tele.fps} FPS`;

    if (state.hud.showTelemetry) {
      $('teleGlVer').textContent = `WEBGL${tele.webglVersion}`;
      $('teleRes').textContent = `${tele.width}×${tele.height}`;
      $('teleMs').textContent = `${tele.frameTimeMs.toFixed(1)} ms`;
      $('teleAir').textContent = tele.airlight.toFixed(2);
      $('teleLum').textContent = tele.meanLuminance.toFixed(2);
      $('teleShd').textContent = `${tele.shadowClipPct.toFixed(1)}%`;
      $('teleHlt').textContent = `${tele.highlightClipPct.toFixed(1)}%`;
      renderMonochromeHistogram(histCanvas, tele);
    }

    if (activeSourceKind === 'video' && videoEl.duration > 0) {
      const scrub = $<HTMLInputElement>('vidScrub');
      scrub.value = String(Math.round((videoEl.currentTime / videoEl.duration) * 1000));
      $('vidTime').textContent = `${formatClock(videoEl.currentTime)} / ${formatClock(videoEl.duration)}`;
    }
  }
}

// --- UI Visibility & Inspector Toggles ---
function setUiVisibility(visible: boolean): void {
  uiVisible = visible;
  topBar.classList.toggle('ui-cloaked', !visible);
  inspector.classList.toggle('ui-cloaked', !visible);
  telemetryCard.classList.toggle('ui-cloaked', !visible);
  videoTransport.classList.toggle('ui-cloaked', !visible);
  quadLabels.classList.toggle('hidden', state.viewMode !== 'quad' || !visible || activeSourceKind === 'none');
}

function toggleInspector(force?: boolean): void {
  inspectorOpen = typeof force === 'boolean' ? force : !inspectorOpen;
  inspector.classList.toggle('hidden', !inspectorOpen);
  syncHeaderState();
}

function cycleViewMode(): void {
  const idx = VIEW_MODE_ORDER.findIndex((m) => m.mode === state.viewMode);
  const next = VIEW_MODE_ORDER[(idx + 1) % VIEW_MODE_ORDER.length];
  state.viewMode = next.mode;
  $<HTMLSelectElement>('selViewMode').value = state.viewMode;
  syncHeaderState();
  persist();
  flashStatus(`VIEW // ${next.mode.toUpperCase()}`, 1200);
}

function takeSnapshot(): void {
  if (!engine || !activeFrameSource) return;
  // Render synchronously right before blob capture so non-preserved WebGL buffer is populated
  engine.renderFrame(
    activeFrameSource,
    state.params,
    state.viewMode,
    state.splitPos,
    state.resolutionTier,
    state.autoFpsGovernor,
    state.mount,
    holdRawPeek
  );
  exportCanvasSnapshot(glCanvas, hudCanvas, state.hud.showReticle || state.hud.showCorridor);
  flashStatus('CAPTURED // PNG SNAPSHOT');
}

function toggleRecording(): void {
  if (!activeFrameSource) return;
  if (recorder.isRecording()) {
    recorder.stop();
    $('bRec').classList.remove('on');
    $('lblRec').textContent = 'REC';
    flashStatus('SAVED // VIDEO CLIP');
  } else {
    try {
      recorder.start(glCanvas, () => {
        $('bRec').classList.remove('on');
        $('lblRec').textContent = 'REC';
      });
      $('bRec').classList.add('on');
      $('lblRec').textContent = 'STOP';
      flashStatus('RECORDING // LIVE VIEWPORT', 0);
    } catch (err) {
      flashStatus(`ERR // ${err instanceof Error ? err.message : String(err)}`, 2500);
    }
  }
}

function toggleFullscreen(): void {
  const doc = document as Document & {
    webkitFullscreenElement?: Element;
    webkitExitFullscreen?: () => Promise<void>;
  };
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  if (doc.fullscreenElement || doc.webkitFullscreenElement) {
    (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
  } else {
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  }
}

// --- Event Wiring ---
function wireEvents(): void {
  // Launch Console Actions
  $('bStartCamera').addEventListener('click', () => activateLiveCamera());
  $('bStartSynth').addEventListener('click', () => activateSyntheticSimulator());
  $('bStartPhoto').addEventListener('click', () => $<HTMLInputElement>('photoInput').click());
  $('bStartVideo').addEventListener('click', () => $<HTMLInputElement>('videoInput').click());

  $('bHome').addEventListener('click', () => {
    startScreen.classList.remove('hidden');
  });

  // File Inputs
  const photoInput = $<HTMLInputElement>('photoInput');
  photoInput.addEventListener('change', () => {
    const f = photoInput.files?.[0];
    if (f) loadPhotoFile(f);
    photoInput.value = '';
  });

  const videoInput = $<HTMLInputElement>('videoInput');
  videoInput.addEventListener('change', () => {
    const f = videoInput.files?.[0];
    if (f) loadVideoFile(f);
    videoInput.value = '';
  });

  // Top Command Rail
  $('bViewMode').addEventListener('click', cycleViewMode);
  $('bHudToggle').addEventListener('click', () => {
    const anyOn = state.hud.showTelemetry || state.hud.showReticle || state.hud.showCorridor;
    state.hud.showTelemetry = !anyOn;
    state.hud.showReticle = !anyOn;
    state.hud.showCorridor = !anyOn;
    syncAllControls();
    persist();
  });
  $('bMirrorHud').addEventListener('click', () => {
    state.mount.windshieldHudMirror = !state.mount.windshieldHudMirror;
    syncAllControls();
    persist();
    flashStatus(
      state.mount.windshieldHudMirror ? 'WINDSHIELD HUD MIRROR // ON' : 'WINDSHIELD HUD MIRROR // OFF'
    );
  });
  $('bTorch').addEventListener('click', async () => {
    const on = await cameraService.toggleTorch();
    $('bTorch').classList.toggle('on', on);
  });
  $('bLens').addEventListener('click', async () => {
    const devices = await cameraService.listVideoDevices();
    if (devices.length < 2) return;
    const currIdx = devices.findIndex((d) => d.deviceId === cameraService.getActiveDeviceId());
    const next = devices[(currIdx + 1) % devices.length];
    await activateLiveCamera(next.deviceId);
  });
  $('bSnap').addEventListener('click', takeSnapshot);
  $('bRec').addEventListener('click', toggleRecording);
  $('bTune').addEventListener('click', () => toggleInspector());
  $('bFull').addEventListener('click', toggleFullscreen);
  $('bHelp').addEventListener('click', () => helpModal.classList.remove('hidden'));
  $('bCloseHelp').addEventListener('click', () => helpModal.classList.add('hidden'));
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.classList.add('hidden');
  });

  // Video Transport
  $('bVidPlay').addEventListener('click', () => {
    if (videoEl.paused) {
      videoEl.play();
      $('bVidPlay').textContent = 'PAUSE';
    } else {
      videoEl.pause();
      $('bVidPlay').textContent = 'PLAY';
    }
  });
  const vidScrub = $<HTMLInputElement>('vidScrub');
  vidScrub.addEventListener('input', () => {
    if (videoEl.duration > 0) {
      videoEl.currentTime = (Number(vidScrub.value) / 1000) * videoEl.duration;
    }
  });

  // Inspector Header & Tabs
  $('bCloseInsp').addEventListener('click', () => toggleInspector(false));
  $('bResetAll').addEventListener('click', () => {
    const preset = findPresetById(state.presetId, state.customPresets) ?? BUILTIN_PRESETS[0];
    applyPreset(preset);
  });

  document.querySelectorAll<HTMLButtonElement>('.insp-tabs [role="tab"]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      document.querySelectorAll<HTMLButtonElement>('.insp-tabs [role="tab"]').forEach((b) => {
        const active = b === tabBtn;
        b.classList.toggle('on', active);
        b.setAttribute('aria-selected', String(active));
      });
      ['params', 'system', 'presets', 'source'].forEach((id) => {
        $(`tab-${id}`).classList.toggle('hidden', id !== target);
      });
    });
  });

  // Parameter Search Filter
  const searchInput = $<HTMLInputElement>('paramSearch');
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    document.querySelectorAll<HTMLElement>('.p-group').forEach((grp) => {
      let matchesInGroup = 0;
      grp.querySelectorAll<HTMLElement>('[data-search]').forEach((item) => {
        const hit = !q || (item.dataset.search ?? '').includes(q);
        item.classList.toggle('hidden', !hit);
        if (hit) matchesInGroup++;
      });
      grp.classList.toggle('hidden', matchesInGroup === 0);
      if (q && matchesInGroup > 0) grp.classList.add('open');
    });
  });

  // Tab 2: System, Mount & HUD Controls
  $<HTMLSelectElement>('selViewMode').addEventListener('change', (e) => {
    state.viewMode = (e.target as HTMLSelectElement).value as ViewMode;
    syncHeaderState();
    persist();
  });
  $<HTMLSelectElement>('selResTier').addEventListener('change', (e) => {
    state.resolutionTier = Number((e.target as HTMLSelectElement).value) as ResolutionTier;
    persist();
  });
  $<HTMLInputElement>('chkAutoGov').addEventListener('change', (e) => {
    state.autoFpsGovernor = (e.target as HTMLInputElement).checked;
    persist();
  });
  $<HTMLInputElement>('chkMirrorHud').addEventListener('change', (e) => {
    state.mount.windshieldHudMirror = (e.target as HTMLInputElement).checked;
    syncHeaderState();
    persist();
  });
  $<HTMLInputElement>('chkFlipV').addEventListener('change', (e) => {
    state.mount.flipVertical = (e.target as HTMLInputElement).checked;
    persist();
  });
  $<HTMLSelectElement>('selRotation').addEventListener('change', (e) => {
    state.mount.rotation = Number((e.target as HTMLSelectElement).value) as 0 | 90 | 180 | 270;
    persist();
  });

  $<HTMLInputElement>('chkShowTele').addEventListener('change', (e) => {
    state.hud.showTelemetry = (e.target as HTMLInputElement).checked;
    syncHeaderState();
    persist();
  });
  $<HTMLInputElement>('chkShowReticle').addEventListener('change', (e) => {
    state.hud.showReticle = (e.target as HTMLInputElement).checked;
    syncHeaderState();
    persist();
  });
  $<HTMLInputElement>('chkShowCorridor').addEventListener('change', (e) => {
    state.hud.showCorridor = (e.target as HTMLInputElement).checked;
    syncHeaderState();
    persist();
  });
  $<HTMLInputElement>('chkShowGrid').addEventListener('change', (e) => {
    state.hud.showGrid = (e.target as HTMLInputElement).checked;
    persist();
  });

  $<HTMLInputElement>('rngHorizonY').addEventListener('input', (e) => {
    state.hud.horizonY = parseFloat((e.target as HTMLInputElement).value);
    $('valHorizonY').textContent = state.hud.horizonY.toFixed(2);
    persist();
  });
  $<HTMLInputElement>('rngLaneSpread').addEventListener('input', (e) => {
    state.hud.laneSpread = parseFloat((e.target as HTMLInputElement).value);
    $('valLaneSpread').textContent = state.hud.laneSpread.toFixed(2);
    persist();
  });
  $<HTMLInputElement>('rngOledDim').addEventListener('input', (e) => {
    state.hud.oledDimmer = parseFloat((e.target as HTMLInputElement).value);
    $('valOledDim').textContent = `${Math.round(state.hud.oledDimmer * 100)}%`;
    syncHeaderState();
    persist();
  });

  // Tab 3: Custom Presets & Portability
  $('bSavePreset').addEventListener('click', () => {
    const inp = $<HTMLInputElement>('inpPresetName');
    const name = inp.value.trim();
    if (!name) return;
    const preset: OpticalPreset = {
      id: `custom-${Date.now()}`,
      name,
      shortCode: name.slice(0, 3).toUpperCase(),
      description: 'User-calibrated optical preset',
      builtIn: false,
      params: { ...state.params },
    };
    state.customPresets.push(preset);
    state.presetId = preset.id;
    inp.value = '';
    syncAllControls();
    persist();
    flashStatus(`SAVED // ${name.toUpperCase()}`);
  });

  $('bExportJson').addEventListener('click', () => {
    const blob = new Blob([exportConfigJson(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sightline-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    flashStatus('EXPORTED // SIGHTLINE-CONFIG.JSON');
  });

  const presetImportInput = $<HTMLInputElement>('presetImportInput');
  $('bImportJson').addEventListener('click', () => presetImportInput.click());
  presetImportInput.addEventListener('change', async () => {
    const f = presetImportInput.files?.[0];
    if (!f) return;
    try {
      const txt = await f.text();
      state = importConfigJson(txt, state);
      syncAllControls();
      persist();
      flashStatus('IMPORTED // JSON CONFIGURATION');
    } catch (err) {
      flashStatus(`ERR // ${err instanceof Error ? err.message : 'Invalid JSON'}`, 2500);
    }
    presetImportInput.value = '';
  });

  $('bCopyUrl').addEventListener('click', async () => {
    const hash = encodeParamsToHash(state.params, state.viewMode);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(url);
      flashStatus('COPIED // SHAREABLE OPTICAL URL');
    } catch {
      flashStatus('UPDATED // URL BAR HASH');
    }
  });

  $('bFactoryReset').addEventListener('click', () => {
    state = createDefaultState();
    window.history.replaceState(null, '', window.location.pathname);
    syncAllControls();
    persist();
    flashStatus('FACTORY DEFAULTS RESTORED');
  });

  // Tab 4: Source & Hardware
  $('bSrcCamera').addEventListener('click', () => activateLiveCamera());
  $('bSrcSynthetic').addEventListener('click', () => activateSyntheticSimulator());
  $('bSrcPhoto').addEventListener('click', () => photoInput.click());
  $('bSrcVideo').addEventListener('click', () => videoInput.click());

  $<HTMLSelectElement>('selCameraDevice').addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    if (id) activateLiveCamera(id);
  });

  $<HTMLInputElement>('rngHwZoom').addEventListener('input', (e) => {
    const z = parseFloat((e.target as HTMLInputElement).value);
    $('valHwZoom').textContent = `${z.toFixed(1)}x`;
    cameraService.setHardwareZoom(z);
  });

  $<HTMLSelectElement>('selSynthMode').addEventListener('change', (e) => {
    const mode = (e.target as HTMLSelectElement).value as SyntheticSceneMode;
    if (!simulator) simulator = new SyntheticFogSimulator(960, 540);
    simulator.setMode(mode);
    if (activeSourceKind !== 'synthetic') {
      activateSyntheticSimulator();
    }
  });

  // Viewport Canvas Pointer Gestures (Split Dragging & Tap-to-Cloak UI)
  let ptr: { id: number; x: number; y: number; draggingSplit: boolean } | null = null;

  function computeSplitFromPointer(ev: PointerEvent): number {
    const rect = glCanvas.getBoundingClientRect();
    if (!glCanvas.width || !glCanvas.height) return state.splitPos;
    const scale = Math.min(rect.width / glCanvas.width, rect.height / glCanvas.height);
    const dw = glCanvas.width * scale;
    const dh = glCanvas.height * scale;
    if (state.viewMode === 'split-h') {
      const y0 = rect.top + (rect.height - dh) * 0.5;
      return Math.min(0.96, Math.max(0.04, (ev.clientY - y0) / dh));
    }
    const x0 = rect.left + (rect.width - dw) * 0.5;
    return Math.min(0.96, Math.max(0.04, (ev.clientX - x0) / dw));
  }

  glCanvas.addEventListener('pointerdown', (ev) => {
    ptr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, draggingSplit: false };
    if (state.viewMode === 'split-v' || state.viewMode === 'split-h') {
      const candidate = computeSplitFromPointer(ev);
      if (Math.abs(candidate - state.splitPos) < 0.08) {
        ptr.draggingSplit = true;
        try {
          glCanvas.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
      }
    }
  });

  glCanvas.addEventListener('pointermove', (ev) => {
    if (!ptr || ptr.id !== ev.pointerId || !ptr.draggingSplit) return;
    state.splitPos = computeSplitFromPointer(ev);
  });

  glCanvas.addEventListener('pointerup', (ev) => {
    if (!ptr || ptr.id !== ev.pointerId) return;
    const dist = Math.hypot(ev.clientX - ptr.x, ev.clientY - ptr.y);
    if (ptr.draggingSplit) {
      persist();
    } else if (dist < 10) {
      setUiVisibility(!uiVisible);
    }
    ptr = null;
  });

  glCanvas.addEventListener('pointercancel', () => {
    ptr = null;
  });

  // Global Keyboard Shortcuts
  window.addEventListener('keydown', (ev) => {
    const tag = (ev.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      if (ev.key === 'Escape') (ev.target as HTMLElement).blur();
      return;
    }

    if (ev.code === 'Space' && activeSourceKind !== 'none') {
      ev.preventDefault();
      if (!holdRawPeek) {
        holdRawPeek = true;
        flashStatus('HOLD // RAW SENSOR PEEK', 0);
      }
      return;
    }

    const k = ev.key.toLowerCase();
    if (k >= '1' && k <= '9') {
      const idx = Number(k) - 1;
      if (BUILTIN_PRESETS[idx]) applyPreset(BUILTIN_PRESETS[idx]);
    } else if (k === 'c') {
      cycleViewMode();
    } else if (k === 't') {
      toggleInspector();
    } else if (k === 'h') {
      $('bHudToggle').click();
    } else if (k === 'm') {
      $('bMirrorHud').click();
    } else if (k === 's') {
      takeSnapshot();
    } else if (k === 'r') {
      toggleRecording();
    } else if (k === 'f') {
      toggleFullscreen();
    } else if (ev.key === '?') {
      helpModal.classList.toggle('hidden');
    } else if (ev.key === 'Escape') {
      if (!helpModal.classList.contains('hidden')) {
        helpModal.classList.add('hidden');
      } else if (inspectorOpen) {
        toggleInspector(false);
      }
    }
  });

  window.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space' && holdRawPeek) {
      holdRawPeek = false;
      if (!recorder.isRecording()) statusBadge.classList.add('hidden');
    }
  });

  // Wake Lock recovery & WebGL Context Loss
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeSourceKind === 'camera') {
      cameraService.requestWakeLock();
      videoEl.play().catch(() => {});
    }
  });

  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    setTimeout(() => window.location.reload(), 400);
  });
}

// --- Bootstrap ---
buildParameterInspector();
syncAllControls();
wireEvents();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
