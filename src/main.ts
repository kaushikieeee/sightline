/**
 * @fileoverview Streamlined Sightline Sidecar controller wiring WebGL fog clearing,
 * 3-domain ADAS Co-Pilot (Safe Speed, Dual 3D/COCO-SSD VRU Shield, Golden-Hour Crash SOS),
 * GPU 3D Fog Road simulator, camera hardware, and offline PWA support.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import './styles/main.css';
import {
  type CrashReportPacket,
  EmergencyAndAudioService,
  buildEmergencyMessage,
  buildSmsUri,
  buildWhatsAppUri,
} from './adas/emergency';
import {
  type RoadSurface,
  type SafeSpeedAssessment,
  type VehicleClass,
  estimateCameraVisibilityMeters,
  evaluateSafeSpeed,
} from './adas/speedPhysics';
import { type DetectedVru, NeuralVruDetector } from './adas/vruDetector';
import {
  PARAM_MAP,
  QUICK_PARAM_KEYS,
  formatParamValue,
} from './config/parameters';
import { BUILTIN_PRESETS, findPresetById } from './config/presets';
import {
  SIM_PARAM_DESCRIPTORS,
  type SimParamDescriptor,
  type SimParamKey,
  computeVisibilityMeters,
} from './config/simulatorParams';
import { type FrameSource, SightlineEngine } from './gl/engine';
import { CameraService } from './services/camera';
import { ViewportRecorder, exportCanvasSnapshot } from './services/capture';
import {
  createDefaultState,
  decodeParamsFromHash,
  loadPersistedState,
  savePersistedState,
} from './services/storage';
import { SIMULATOR_PRESETS, SyntheticFogSimulator } from './services/synthetic';
import type {
  InputSourceKind,
  OpticalPreset,
  ParamDescriptor,
  ParamKey,
  ResolutionTier,
  SightlineState,
  SimulatorConfig,
  SyntheticSceneMode,
  ViewMode,
} from './types/pipeline';
import { renderTacticalHud } from './ui/hud';

const VIEW_MODE_CYCLE: ReadonlyArray<ViewMode> = ['enhanced', 'split-v', 'transmission', 'raw'];
const VIEW_MODE_NAMES: Record<ViewMode, string> = {
  enhanced: 'Enhanced',
  'split-v': 'Before / After',
  'split-h': 'Top / Bottom',
  quad: '4-View',
  transmission: 'Fog Depth',
  edges: 'Edges Only',
  raw: 'Original',
};

const CORE_SIM_SCENARIOS: ReadonlyArray<SyntheticSceneMode> = [
  'interstate-fog',
  'alpine-whiteout',
  'midnight-glare',
  'valley-mist',
];

const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

function updateSliderFill(rng: HTMLInputElement): void {
  const min = parseFloat(rng.min) || 0;
  const max = parseFloat(rng.max) || 1;
  const val = parseFloat(rng.value);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  rng.style.setProperty('--pct', `${Math.min(100, Math.max(0, pct))}%`);
}

// --- State ---
let state: SightlineState = loadPersistedState();
const urlPayload = decodeParamsFromHash(window.location.hash);
if (urlPayload) {
  state.params = urlPayload.params;
  state.presetId = 'custom';
  if (urlPayload.viewMode) state.viewMode = urlPayload.viewMode;
}

// --- Core DOM ---
const glCanvas = $<HTMLCanvasElement>('cv');
const hudCanvas = $<HTMLCanvasElement>('hudCv');
const videoEl = $<HTMLVideoElement>('vid');
const sidecar = $('sidecar');
const bOpenSidecar = $('bOpenSidecar');
const startScreen = $('startScreen');
const launchErr = $('launchErr');
const statusBadge = $('statusBadge');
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
const emergencyService = new EmergencyAndAudioService();
const neuralDetector = new NeuralVruDetector();

let simulator: SyntheticFogSimulator | null = null;
try {
  simulator = new SyntheticFogSimulator(1280, 720, 'interstate-fog');
} catch {
  simulator = null;
}

let activeSourceKind: InputSourceKind = 'none';
let activeFrameSource: FrameSource | null = null;
let sidecarCollapsed = false;
let activeTab: 'enhance' | 'safety' | 'sim' | 'setup' = 'enhance';
let holdRawPeek = false;
let loopStarted = false;

let activeVruTargets: DetectedVru[] = [];
let activeSpeedAssessment: SafeSpeedAssessment | null = null;
let lastVisibilityMeters = 62;
let lastSpeedKmh = 0;
let lastMlTick = 0;
let sosCountdownTimer: number | null = null;
let sosCurrentPacket: CrashReportPacket | null = null;

const paramBindings = new Map<
  ParamKey,
  { input: HTMLInputElement; readout?: HTMLElement }
>();
const simBindings = new Map<
  SimParamKey,
  { input: HTMLInputElement | HTMLSelectElement; readout?: HTMLElement; desc: SimParamDescriptor }
>();

function showLaunchError(msg: string): void {
  launchErr.textContent = msg;
  launchErr.classList.remove('hidden');
}

function flashStatus(text: string, durationMs = 1500): void {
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

// --- Sidecar Collapse & Tabs ---
function setSidecarOpen(open: boolean): void {
  sidecarCollapsed = !open;
  const inApp = startScreen.classList.contains('hidden') && activeSourceKind !== 'none';
  sidecar.classList.toggle('collapsed', !open);
  bOpenSidecar.classList.toggle('hidden', open || !inApp);
}

function selectTab(tab: typeof activeTab): void {
  activeTab = tab;
  document.querySelectorAll<HTMLButtonElement>('.sc-tabs [role="tab"]').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('on', active);
    btn.setAttribute('aria-selected', String(active));
  });
  (['enhance', 'safety', 'sim', 'setup'] as const).forEach((id) => {
    $(`tab-${id}`).classList.toggle('hidden', id !== tab);
  });
}

// --- Presets ---
function renderPresetButtons(): void {
  const strip = $('presetStrip');
  strip.innerHTML = '';

  BUILTIN_PRESETS.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = preset.id === state.presetId ? 'on' : '';
    btn.title = `[${idx + 1}] ${preset.name} — ${preset.description}`;
    btn.textContent = preset.name;
    btn.addEventListener('click', () => applyPreset(preset));
    strip.appendChild(btn);
  });
}

function applyPreset(preset: OpticalPreset): void {
  state.presetId = preset.id;
  state.params = { ...preset.params };
  syncAllControls();
  persist();
  flashStatus(preset.name, 1000);
}

// --- Build 6 Essential Enhancement Sliders + B&W Toggle ---
function createSliderRow(desc: ParamDescriptor): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'ctrl-slider';
  wrap.title = `${desc.description} (Double-click to reset)`;

  const nameEl = document.createElement('span');
  nameEl.className = 'ctrl-label';
  nameEl.textContent = desc.label;

  const valEl = document.createElement('span');
  valEl.className = 'ctrl-val tnum';
  valEl.textContent = formatParamValue(desc, state.params[desc.key]);

  const rng = document.createElement('input');
  rng.type = 'range';
  rng.min = String(desc.min);
  rng.max = String(desc.max);
  rng.step = String(desc.step);
  rng.value = String(state.params[desc.key]);
  updateSliderFill(rng);

  rng.addEventListener('input', () => {
    const v = parseFloat(rng.value);
    updateSliderFill(rng);
    state.params[desc.key] = v;
    valEl.textContent = formatParamValue(desc, v);
    state.presetId = 'custom';
    syncChromeState();
    persist();
  });

  rng.addEventListener('dblclick', () => {
    state.params[desc.key] = desc.defaultValue;
    rng.value = String(desc.defaultValue);
    updateSliderFill(rng);
    valEl.textContent = formatParamValue(desc, desc.defaultValue);
    state.presetId = 'custom';
    syncChromeState();
    persist();
  });

  wrap.appendChild(nameEl);
  wrap.appendChild(valEl);
  wrap.appendChild(rng);
  paramBindings.set(desc.key, { input: rng, readout: valEl });
  return wrap;
}

function buildQuickControls(): void {
  const box = $('quickSlidersContainer');
  box.innerHTML = '';
  for (const key of QUICK_PARAM_KEYS) {
    box.appendChild(createSliderRow(PARAM_MAP[key]));
  }

  // Clean Black & White switch at the bottom of the 6 core sliders
  const bwRow = document.createElement('label');
  bwRow.className = 'ctrl-toggle';
  const span = document.createElement('span');
  span.textContent = 'Black & White Mode';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.className = 'switch';
  chk.checked = state.params.mono >= 0.5;
  chk.addEventListener('change', () => {
    state.params.mono = chk.checked ? 1 : 0;
    state.presetId = 'custom';
    syncChromeState();
    persist();
  });
  bwRow.appendChild(span);
  bwRow.appendChild(chk);
  box.appendChild(bwRow);
  paramBindings.set('mono', { input: chk });
}

// --- Build 4 Scenarios + 8 Clean Simulator Controls ---
function formatSimValue(desc: SimParamDescriptor, val: number): string {
  const str = val.toFixed(desc.precision ?? 2);
  return desc.unit ? `${str}${desc.unit}` : str;
}

function buildSimulatorControls(): void {
  const grid = $('simScenarioGrid');
  grid.innerHTML = '';
  const visiblePresets = SIMULATOR_PRESETS.filter((p) => CORE_SIM_SCENARIOS.includes(p.id));
  for (const preset of visiblePresets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.scenario = preset.id;
    btn.title = preset.description;
    btn.textContent = preset.name;
    btn.addEventListener('click', () => {
      if (!simulator) return;
      simulator.applyScenario(preset.id);
      if (activeSourceKind !== 'synthetic') {
        activateSyntheticSimulator(false);
      }
      syncSimulatorControls();
      flashStatus(preset.name);
    });
    grid.appendChild(btn);
  }

  const container = $('simControlsContainer');
  container.innerHTML = '';
  for (const desc of SIM_PARAM_DESCRIPTORS) {
    const cfg = simulator?.getConfig();
    const initialVal = cfg ? Number(cfg[desc.key]) : desc.min;

    if (desc.control === 'select' && desc.options) {
      const wrap = document.createElement('label');
      wrap.className = 'ctrl-row';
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
      sel.value = String(Math.round(initialVal));
      sel.addEventListener('change', () => {
        const val = Number(sel.value);
        if (desc.key === 'precipType') {
          // One-click realistic weather bundle (rain/snow + wipers + wet road + droplets)
          simulator?.updateConfig({
            precipType: val as 0 | 1 | 2,
            precipIntensity: val === 0 ? 0 : 0.72,
            wipers: val === 0 ? 0 : 1,
            wetAsphalt: val === 1 ? 0.88 : val === 2 ? 0.42 : 0.48,
            windshieldDrops: val === 1 ? 0.48 : val === 2 ? 0.22 : 0,
          });
        } else {
          simulator?.updateConfig({ [desc.key]: val } as Partial<SimulatorConfig>);
        }
      });
      wrap.appendChild(span);
      wrap.appendChild(sel);
      container.appendChild(wrap);
      simBindings.set(desc.key, { input: sel, desc });
    } else {
      const wrap = document.createElement('label');
      wrap.className = 'ctrl-slider';
      const nameEl = document.createElement('span');
      nameEl.className = 'ctrl-label';
      nameEl.textContent = desc.label;
      const valEl = document.createElement('span');
      valEl.className = 'ctrl-val tnum';
      valEl.textContent = formatSimValue(desc, initialVal);

      const rng = document.createElement('input');
      rng.type = 'range';
      rng.min = String(desc.min);
      rng.max = String(desc.max);
      rng.step = String(desc.step);
      rng.value = String(initialVal);
      updateSliderFill(rng);

      rng.addEventListener('input', () => {
        const v = parseFloat(rng.value);
        updateSliderFill(rng);
        valEl.textContent = formatSimValue(desc, v);
        if (desc.key === 'daylight') {
          // Keep fog brightness naturally coherent with Day / Night slider
          simulator?.updateConfig({
            daylight: v,
            airlightLevel: 0.18 + v * 0.72,
          });
        } else {
          simulator?.updateConfig({ [desc.key]: v } as Partial<SimulatorConfig>);
        }
        if (desc.key === 'fogDensity') {
          $('simVisibilityVal').textContent = `${computeVisibilityMeters(v)} m`;
        }
      });

      wrap.appendChild(nameEl);
      wrap.appendChild(valEl);
      wrap.appendChild(rng);
      container.appendChild(wrap);
      simBindings.set(desc.key, { input: rng, readout: valEl, desc });
    }
  }
}

function syncSimulatorControls(): void {
  if (!simulator) return;
  const cfg = simulator.getConfig();
  $('simVisibilityVal').textContent = `${computeVisibilityMeters(cfg.fogDensity)} m`;
  $('bSimPause').textContent = cfg.paused ? 'Resume' : 'Pause';
  $('bSimPause').classList.toggle('on', cfg.paused);
  $('bSimSplit').classList.toggle('on', state.viewMode === 'split-v' || state.viewMode === 'split-h');

  document.querySelectorAll<HTMLButtonElement>('#simScenarioGrid button').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.scenario === cfg.scenario);
  });

  simBindings.forEach(({ input, readout, desc }, key) => {
    const v = Number(cfg[key]);
    if (desc.control === 'select') {
      (input as HTMLSelectElement).value = String(Math.round(v));
    } else {
      const rng = input as HTMLInputElement;
      rng.value = String(v);
      updateSliderFill(rng);
      if (readout) readout.textContent = formatSimValue(desc, v);
    }
  });
}

// --- Sync UI State ---
function syncChromeState(): void {
  renderPresetButtons();

  const activePreset = findPresetById(state.presetId);
  $('inspActivePreset').textContent = activePreset ? activePreset.name : 'Custom';
  $('activeViewHint').textContent = VIEW_MODE_NAMES[state.viewMode];

  document.querySelectorAll<HTMLButtonElement>('#viewSegmented button').forEach((btn) => {
    const v = btn.dataset.view as ViewMode;
    const isMatch = v === state.viewMode || (v === 'split-v' && state.viewMode === 'split-h');
    btn.classList.toggle('on', isMatch);
  });

  $('bMirrorHud').classList.toggle('on', state.mount.windshieldHudMirror);
  $('bSimSplit').classList.toggle('on', state.viewMode === 'split-v' || state.viewMode === 'split-h');
  $('cameraHardwareCard').classList.toggle('hidden', activeSourceKind !== 'camera');

  const sourceNames: Record<InputSourceKind, string> = {
    none: 'Ready',
    camera: 'Camera',
    synthetic: '3D Road',
    photo: 'Photo',
    video: 'Video',
  };
  $('sourceLabel').textContent = sourceNames[activeSourceKind];

  const inApp = activeSourceKind !== 'none' && startScreen.classList.contains('hidden');
  bOpenSidecar.classList.toggle('hidden', !sidecarCollapsed || !inApp);
  document.documentElement.style.setProperty('--oled-dimmer', String(state.hud.oledDimmer));
}

function syncAllControls(): void {
  for (const key of QUICK_PARAM_KEYS) {
    const binding = paramBindings.get(key);
    if (!binding) continue;
    const desc = PARAM_MAP[key];
    const val = state.params[key];
    binding.input.value = String(val);
    updateSliderFill(binding.input);
    if (binding.readout) binding.readout.textContent = formatParamValue(desc, val);
  }
  const monoBind = paramBindings.get('mono');
  if (monoBind) monoBind.input.checked = state.params.mono >= 0.5;

  $<HTMLSelectElement>('selResTier').value = String(state.resolutionTier);
  $<HTMLInputElement>('chkMirrorHud').checked = state.mount.windshieldHudMirror;
  $<HTMLInputElement>('chkShowCorridor').checked = state.hud.showCorridor;

  const rDim = $<HTMLInputElement>('rngOledDim');
  rDim.value = String(state.hud.oledDimmer);
  updateSliderFill(rDim);
  $('valOledDim').textContent = `${Math.round(state.hud.oledDimmer * 100)}%`;

  $<HTMLInputElement>('chkAdasEnabled').checked = state.adas.enabled;
  $<HTMLSelectElement>('selVehicleClass').value = state.adas.vehicleClass;
  $<HTMLSelectElement>('selRoadSurface').value = state.adas.roadSurface;
  $<HTMLInputElement>('chkVoiceAlerts').checked = state.adas.voiceAlerts;
  $<HTMLInputElement>('chkVruDetect').checked = state.adas.vruDetection;
  $<HTMLInputElement>('chkRiderMode').checked = state.adas.riderMode;
  $<HTMLInputElement>('chkCrashDetect').checked = state.adas.crashDetection;
  $<HTMLInputElement>('inpEmergNum').value = state.adas.emergencyNumber;
  $<HTMLInputElement>('inpIcePhone').value = state.adas.iceContactPhone;
  $<HTMLInputElement>('inpIceNotes').value = state.adas.iceMedicalNotes;

  syncSimulatorControls();
  syncChromeState();
}

// --- Source Switching ---
function enterInstrumentStage(kind: InputSourceKind, source: FrameSource): void {
  activeSourceKind = kind;
  activeFrameSource = source;
  activeVruTargets = [];
  engine?.resetHistory();

  startScreen.classList.add('hidden');
  sidecar.classList.remove('hidden');
  setSidecarOpen(true);
  videoTransport.classList.toggle('hidden', kind !== 'video');
  syncChromeState();

  emergencyService.startGpsTracking();
  if (state.adas.crashDetection) {
    emergencyService.startCrashSensor(state.adas.crashThresholdG, (peakG) => {
      startCrashCountdown(peakG);
    });
  }

  // Preload real COCO-SSD neural model when using real camera/photo/video
  if (kind !== 'synthetic' && state.adas.enabled && state.adas.vruDetection) {
    void neuralDetector.ensureLoaded();
  }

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
    selectTab('enhance');
    flashStatus('Camera ready');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    showLaunchError(`Could not open camera: ${msg}`);
    flashStatus(msg, 3000);
  }
}

function activateSyntheticSimulator(focusSimTab = true): void {
  if (!engine || !simulator) return;
  cameraService.stopCamera(videoEl);
  simulator.step();
  enterInstrumentStage('synthetic', simulator.canvas);
  if (focusSimTab) selectTab('sim');
  syncSimulatorControls();
  flashStatus('3D Fog Road ready');
}

function loadPhotoFile(file: File): void {
  if (!engine) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    cameraService.stopCamera(videoEl);
    enterInstrumentStage('photo', img);
    selectTab('enhance');
    flashStatus(`Loaded · ${file.name}`);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showLaunchError('Could not read that image.');
  };
  img.src = url;
}

function loadVideoFile(file: File): void {
  if (!engine) return;
  cameraService.stopCamera(videoEl);

  const url = URL.createObjectURL(file);
  videoEl.srcObject = null;
  videoEl.src = url;
  videoEl.loop = true;
  videoEl.muted = true;
  videoEl.play().catch(() => {});
  $('bVidPlay').textContent = 'Pause';
  enterInstrumentStage('video', videoEl);
  selectTab('enhance');
  flashStatus(`Video · ${file.name}`);
}

// --- Main Render Loop ---
let lastUiTick = 0;

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderLoop(now: number): void {
  requestAnimationFrame(renderLoop);
  if (!engine) return;

  const onLaunchScreen = !startScreen.classList.contains('hidden');
  if (onLaunchScreen && simulator) {
    simulator.step(now);
    engine.renderFrame(
      simulator.canvas,
      state.params,
      'enhanced',
      0.5,
      960,
      false,
      { windshieldHudMirror: false, flipVertical: false, rotation: 0 },
      false
    );
    return;
  }

  if (!activeFrameSource || activeSourceKind === 'none') return;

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

  // Dual high-accuracy object tracking:
  // - 3D Road Simulator: exact 60 FPS 3D-projected ground-truth bounding boxes (zero false positives)
  // - Camera / Photo / Video: real TensorFlow.js COCO-SSD neural model on dehazed GPU output
  if (state.adas.enabled && state.adas.vruDetection) {
    if (activeSourceKind === 'synthetic' && simulator) {
      activeVruTargets = simulator.getProjectedTargets(state.mount.windshieldHudMirror);
    } else if (now - lastMlTick >= 240) {
      lastMlTick = now;
      void neuralDetector.detectFromCanvas(glCanvas, lastSpeedKmh).then((preds) => {
        if (preds !== null && activeSourceKind !== 'synthetic') {
          activeVruTargets = preds;
        }
      });
    }
  } else {
    activeVruTargets = [];
  }

  renderTacticalHud(
    hudCanvas,
    glCanvas,
    state.hud,
    activeVruTargets,
    state.adas.enabled ? activeSpeedAssessment : null
  );

  if (now - lastUiTick >= 220) {
    lastUiTick = now;
    const tele = engine.getTelemetry(state.params);
    $('fpsReadout').textContent = `${tele.fps} fps`;

    const statsBuf = engine.getStatsBuffer();
    const gps = emergencyService.getGps();
    $('gpsStatusHint').textContent =
      gps.lat !== null ? `GPS ±${Math.round(gps.accuracyMeters ?? 10)}m` : 'GPS ready';

    lastVisibilityMeters =
      activeSourceKind === 'synthetic' && simulator
        ? computeVisibilityMeters(simulator.getConfig().fogDensity)
        : estimateCameraVisibilityMeters(
            tele.airlight,
            tele.meanLuminance,
            statsBuf?.meanDarkChannel ?? tele.meanLuminance
          );

    lastSpeedKmh =
      activeSourceKind === 'synthetic' && simulator
        ? simulator.getConfig().paused
          ? 0
          : simulator.getConfig().speedKmh
        : gps.speedKmh ?? 0;

    if (state.adas.enabled) {
      activeSpeedAssessment = evaluateSafeSpeed(lastVisibilityMeters, lastSpeedKmh, state.adas);
      $('adasCurrSpeed').textContent = `${activeSpeedAssessment.currentSpeedKmh} km/h`;
      $('adasSafeSpeed').textContent = `${activeSpeedAssessment.safeMaxSpeedKmh} km/h`;
      $('adasVisDist').textContent = `${activeSpeedAssessment.visibilityMeters} m`;
      $('adasStopDist').textContent = `${activeSpeedAssessment.stoppingDistanceMeters} m`;
      $('adasAdvisory').textContent = activeSpeedAssessment.advisory;
      $('adasSpeedBadge').textContent =
        activeSpeedAssessment.status === 'danger'
          ? 'Slow down'
          : activeSpeedAssessment.status === 'caution'
            ? 'Caution'
            : 'Safe';
      $('adasSpeedCard').classList.toggle('danger', activeSpeedAssessment.status === 'danger');

      updateVruListUi(activeVruTargets);

      if (state.adas.voiceAlerts || state.adas.riderMode) {
        const urgentVru = activeVruTargets.find((t) => t.urgent);
        if (urgentVru) {
          emergencyService.playAlertChime(true);
          emergencyService.speakAdvisory(
            `Caution, ${urgentVru.kind} ahead, ${urgentVru.distanceMeters} meters`,
            4500
          );
        } else if (activeSpeedAssessment.status === 'danger') {
          emergencyService.playAlertChime(false);
          emergencyService.speakAdvisory(
            `Slow down. Safe max speed ${activeSpeedAssessment.safeMaxSpeedKmh} kilometers per hour`,
            6500
          );
        }
      }
    } else {
      activeSpeedAssessment = null;
      $('adasSpeedBadge').textContent = 'Off';
      $('adasSpeedCard').classList.remove('danger');
      updateVruListUi([]);
    }

    if (activeSourceKind === 'video' && videoEl.duration > 0) {
      const scrub = $<HTMLInputElement>('vidScrub');
      scrub.value = String(Math.round((videoEl.currentTime / videoEl.duration) * 1000));
      updateSliderFill(scrub);
      $('vidTime').textContent = `${formatClock(videoEl.currentTime)} / ${formatClock(videoEl.duration)}`;
    }
  }
}

function updateVruListUi(targets: ReadonlyArray<DetectedVru>): void {
  const list = $('vruStatusList');
  const hint = $('vruCountHint');

  if (activeSourceKind !== 'synthetic' && state.adas.vruDetection && neuralDetector.getStatus() === 'loading') {
    hint.textContent = 'Loading AI…';
    list.textContent = 'Loading on-device object detection model…';
    return;
  }

  if (targets.length === 0) {
    hint.textContent = 'Clear';
    list.textContent = 'No hazards ahead.';
    return;
  }

  hint.textContent = `${targets.length} ahead`;
  list.innerHTML = '';
  for (const t of targets) {
    const row = document.createElement('div');
    row.className = `vru-item${t.urgent ? ' urgent' : ''}`;
    const ttc = t.ttcSec !== null ? ` · ${t.ttcSec}s` : '';
    row.innerHTML = `<span>${t.kind}</span><span class="tnum">${t.distanceMeters} m${ttc}</span>`;
    list.appendChild(row);
  }
}

// --- Golden-Hour Crash SOS ---
function cancelCrashCountdown(): void {
  if (sosCountdownTimer !== null) {
    window.clearInterval(sosCountdownTimer);
    sosCountdownTimer = null;
  }
  $('sosModal').classList.add('hidden');
  $('sosCountdownView').classList.remove('hidden');
  $('sosDispatchView').classList.add('hidden');
  $('strobeOverlay').classList.add('hidden');
}

function openSosDispatch(peakG: number): void {
  if (sosCountdownTimer !== null) {
    window.clearInterval(sosCountdownTimer);
    sosCountdownTimer = null;
  }

  const packet: CrashReportPacket = {
    timestampIso: new Date().toISOString(),
    peakG,
    speedKmh: lastSpeedKmh,
    visibilityMeters: lastVisibilityMeters,
    gps: emergencyService.getGps(),
    emergencyNumber: state.adas.emergencyNumber || '112',
    iceContactPhone: state.adas.iceContactPhone,
    iceMedicalNotes: state.adas.iceMedicalNotes,
  };
  sosCurrentPacket = packet;

  $('sosPacketText').textContent = buildEmergencyMessage(packet);
  const callLink = $<HTMLAnchorElement>('aCallEmergency');
  callLink.href = `tel:${packet.emergencyNumber}`;
  callLink.textContent = `Call ${packet.emergencyNumber}`;
  $<HTMLAnchorElement>('aSendSms').href = buildSmsUri(packet);
  $<HTMLAnchorElement>('aSendWa').href = buildWhatsAppUri(packet);

  $('sosModal').classList.remove('hidden');
  $('sosCountdownView').classList.add('hidden');
  $('sosDispatchView').classList.remove('hidden');
  emergencyService.playAlertChime(true);
}

function startCrashCountdown(peakG: number): void {
  if (!$('sosModal').classList.contains('hidden')) return;
  let remaining = 15;
  $('sosCountdownNum').textContent = String(remaining);
  $('sosCountdownSub').textContent =
    `Detected ${peakG.toFixed(1)}G impact. Emergency dispatch opens in ${remaining} seconds unless canceled.`;
  $('sosModal').classList.remove('hidden');
  $('sosCountdownView').classList.remove('hidden');
  $('sosDispatchView').classList.add('hidden');

  emergencyService.playAlertChime(true);
  emergencyService.speakAdvisory('Crash impact detected. Tap cancel if you are safe.', 1000);

  sosCountdownTimer = window.setInterval(() => {
    remaining--;
    $('sosCountdownNum').textContent = String(Math.max(0, remaining));
    if (remaining <= 0) {
      openSosDispatch(peakG);
    } else {
      emergencyService.playAlertChime(true);
    }
  }, 1000);
}

// --- Actions ---
function setViewMode(mode: ViewMode): void {
  state.viewMode = mode;
  syncChromeState();
  persist();
}

function cycleViewMode(): void {
  const idx = VIEW_MODE_CYCLE.indexOf(state.viewMode);
  const next = VIEW_MODE_CYCLE[(idx + 1) % VIEW_MODE_CYCLE.length];
  setViewMode(next);
  flashStatus(VIEW_MODE_NAMES[next], 1000);
}

function takeSnapshot(): void {
  if (!engine || !activeFrameSource) return;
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
  exportCanvasSnapshot(glCanvas, hudCanvas, state.hud.showCorridor || state.adas.enabled);
  flashStatus('Saved photo');
}

function toggleRecording(): void {
  if (!activeFrameSource) return;
  if (recorder.isRecording()) {
    recorder.stop();
    $('bRec').classList.remove('on');
    $('lblRec').textContent = 'Record';
    flashStatus('Saved video clip');
  } else {
    try {
      recorder.start(glCanvas, () => {
        $('bRec').classList.remove('on');
        $('lblRec').textContent = 'Record';
      });
      $('bRec').classList.add('on');
      $('lblRec').textContent = 'Stop';
      flashStatus('Recording video…', 0);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : String(err), 2400);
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
  $('bStartCamera').addEventListener('click', () => activateLiveCamera());
  $('bStartSynth').addEventListener('click', () => activateSyntheticSimulator(true));
  $('bStartPhoto').addEventListener('click', () => $<HTMLInputElement>('photoInput').click());
  $('bStartVideo').addEventListener('click', () => $<HTMLInputElement>('videoInput').click());

  $('bHome').addEventListener('click', () => {
    startScreen.classList.remove('hidden');
    sidecar.classList.add('hidden');
    bOpenSidecar.classList.add('hidden');
    syncChromeState();
  });

  $('bCollapseSidecar').addEventListener('click', () => setSidecarOpen(false));
  bOpenSidecar.addEventListener('click', () => setSidecarOpen(true));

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

  document.querySelectorAll<HTMLButtonElement>('.sc-tabs [role="tab"]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const t = tabBtn.dataset.tab as typeof activeTab;
      if (t) selectTab(t);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#viewSegmented button').forEach((btn) => {
    btn.addEventListener('click', () => {
      setViewMode(btn.dataset.view as ViewMode);
    });
  });

  $('bResetAll').addEventListener('click', () => {
    if (activeTab === 'sim' && simulator) {
      simulator.applyScenario(simulator.getConfig().scenario);
      syncSimulatorControls();
      flashStatus('Scene reset');
      return;
    }
    const preset = findPresetById(state.presetId) ?? BUILTIN_PRESETS[0];
    applyPreset(preset);
  });

  $('bSimPause').addEventListener('click', () => {
    if (!simulator) return;
    simulator.updateConfig({ paused: !simulator.getConfig().paused });
    syncSimulatorControls();
  });

  $('bSimSplit').addEventListener('click', () => {
    setViewMode(state.viewMode === 'split-v' ? 'enhanced' : 'split-v');
    syncSimulatorControls();
  });

  $('bSnap').addEventListener('click', takeSnapshot);
  $('bRec').addEventListener('click', toggleRecording);
  $('bMirrorHud').addEventListener('click', () => {
    state.mount.windshieldHudMirror = !state.mount.windshieldHudMirror;
    syncAllControls();
    persist();
    flashStatus(state.mount.windshieldHudMirror ? 'Windshield flip on' : 'Windshield flip off');
  });
  $('bFull').addEventListener('click', toggleFullscreen);
  $('bHelp').addEventListener('click', () => helpModal.classList.remove('hidden'));
  $('bCloseHelp').addEventListener('click', () => helpModal.classList.add('hidden'));
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.classList.add('hidden');
  });

  $('bVidPlay').addEventListener('click', () => {
    if (videoEl.paused) {
      videoEl.play();
      $('bVidPlay').textContent = 'Pause';
    } else {
      videoEl.pause();
      $('bVidPlay').textContent = 'Play';
    }
  });
  const vidScrub = $<HTMLInputElement>('vidScrub');
  vidScrub.addEventListener('input', () => {
    updateSliderFill(vidScrub);
    if (videoEl.duration > 0) {
      videoEl.currentTime = (Number(vidScrub.value) / 1000) * videoEl.duration;
    }
  });

  // Setup Tab
  $('bSrcCamera').addEventListener('click', () => activateLiveCamera());
  $('bSrcSynthetic').addEventListener('click', () => activateSyntheticSimulator(true));
  $('bSrcPhoto').addEventListener('click', () => photoInput.click());
  $('bSrcVideo').addEventListener('click', () => videoInput.click());

  $('bTorch').addEventListener('click', async () => {
    const on = await cameraService.toggleTorch();
    $('bTorch').classList.toggle('on', on);
  });

  $('bLens').addEventListener('click', async () => {
    const devices = await cameraService.listVideoDevices();
    if (devices.length < 2) return;
    const currIdx = devices.findIndex((d) => d.deviceId === cameraService.getActiveDeviceId());
    await activateLiveCamera(devices[(currIdx + 1) % devices.length].deviceId);
  });

  $<HTMLSelectElement>('selCameraDevice').addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    if (id) activateLiveCamera(id);
  });

  $<HTMLInputElement>('chkMirrorHud').addEventListener('change', (e) => {
    state.mount.windshieldHudMirror = (e.target as HTMLInputElement).checked;
    syncChromeState();
    persist();
  });
  $<HTMLInputElement>('chkShowCorridor').addEventListener('change', (e) => {
    state.hud.showCorridor = (e.target as HTMLInputElement).checked;
    persist();
  });
  const rDim = $<HTMLInputElement>('rngOledDim');
  rDim.addEventListener('input', () => {
    state.hud.oledDimmer = parseFloat(rDim.value);
    updateSliderFill(rDim);
    $('valOledDim').textContent = `${Math.round(state.hud.oledDimmer * 100)}%`;
    syncChromeState();
    persist();
  });
  $<HTMLSelectElement>('selResTier').addEventListener('change', (e) => {
    state.resolutionTier = Number((e.target as HTMLSelectElement).value) as ResolutionTier;
    persist();
  });
  $('bFactoryReset').addEventListener('click', () => {
    state = createDefaultState();
    window.history.replaceState(null, '', window.location.pathname);
    syncAllControls();
    persist();
    flashStatus('All settings reset');
  });

  // Safety (ADAS) Tab
  $<HTMLInputElement>('chkAdasEnabled').addEventListener('change', (e) => {
    state.adas.enabled = (e.target as HTMLInputElement).checked;
    persist();
  });
  $<HTMLSelectElement>('selVehicleClass').addEventListener('change', (e) => {
    state.adas.vehicleClass = (e.target as HTMLSelectElement).value as VehicleClass;
    persist();
  });
  $<HTMLSelectElement>('selRoadSurface').addEventListener('change', (e) => {
    state.adas.roadSurface = (e.target as HTMLSelectElement).value as RoadSurface;
    persist();
  });
  $<HTMLInputElement>('chkVoiceAlerts').addEventListener('change', (e) => {
    state.adas.voiceAlerts = (e.target as HTMLInputElement).checked;
    persist();
    if (state.adas.voiceAlerts) emergencyService.playAlertChime(false);
  });
  $<HTMLInputElement>('chkVruDetect').addEventListener('change', (e) => {
    state.adas.vruDetection = (e.target as HTMLInputElement).checked;
    if (state.adas.vruDetection && activeSourceKind !== 'synthetic') {
      void neuralDetector.ensureLoaded();
    }
    persist();
  });
  $<HTMLInputElement>('chkRiderMode').addEventListener('change', (e) => {
    const on = (e.target as HTMLInputElement).checked;
    state.adas.riderMode = on;
    if (on) {
      state.adas.vehicleClass = 'two-wheeler';
      state.adas.voiceAlerts = true;
      syncAllControls();
      flashStatus('Two-Wheeler Audio-First Mode On');
    }
    persist();
  });
  $<HTMLInputElement>('chkCrashDetect').addEventListener('change', (e) => {
    state.adas.crashDetection = (e.target as HTMLInputElement).checked;
    if (state.adas.crashDetection) {
      emergencyService.startCrashSensor(state.adas.crashThresholdG, (g) => startCrashCountdown(g));
    } else {
      emergencyService.stopCrashSensor();
    }
    persist();
  });
  $<HTMLInputElement>('inpEmergNum').addEventListener('input', (e) => {
    state.adas.emergencyNumber = (e.target as HTMLInputElement).value.trim() || '112';
    persist();
  });
  $<HTMLInputElement>('inpIcePhone').addEventListener('input', (e) => {
    state.adas.iceContactPhone = (e.target as HTMLInputElement).value.trim();
    persist();
  });
  $<HTMLInputElement>('inpIceNotes').addEventListener('input', (e) => {
    state.adas.iceMedicalNotes = (e.target as HTMLInputElement).value;
    persist();
  });

  $('bTriggerSos').addEventListener('click', () => openSosDispatch(0));
  $('bTestCrash').addEventListener('click', () => startCrashCountdown(6.2));
  $('bSosCancel').addEventListener('click', cancelCrashCountdown);
  $('bSosNow').addEventListener('click', () => openSosDispatch(6.2));
  $('bCloseSos').addEventListener('click', cancelCrashCountdown);
  $('bCopySos').addEventListener('click', async () => {
    if (!sosCurrentPacket) return;
    try {
      await navigator.clipboard.writeText(buildEmergencyMessage(sosCurrentPacket));
      flashStatus('Copied crash details');
    } catch {
      flashStatus('Copy blocked');
    }
  });
  $('bStrobeToggle').addEventListener('click', () => {
    $('strobeOverlay').classList.remove('hidden');
  });
  $('strobeOverlay').addEventListener('click', () => {
    $('strobeOverlay').classList.add('hidden');
  });

  // Canvas Gestures
  let ptr: { id: number; x: number; y: number; draggingSplit: boolean } | null = null;
  function computeSplitFromPointer(ev: PointerEvent): number {
    const rect = glCanvas.getBoundingClientRect();
    if (!glCanvas.width || !glCanvas.height) return state.splitPos;
    const scale = Math.min(rect.width / glCanvas.width, rect.height / glCanvas.height);
    const dw = glCanvas.width * scale;
    const x0 = rect.left + (rect.width - dw) * 0.5;
    return Math.min(0.96, Math.max(0.04, (ev.clientX - x0) / dw));
  }

  glCanvas.addEventListener('pointerdown', (ev) => {
    ptr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, draggingSplit: false };
    if (state.viewMode === 'split-v') {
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
    } else if (dist < 10 && startScreen.classList.contains('hidden')) {
      setSidecarOpen(sidecarCollapsed);
    }
    ptr = null;
  });

  glCanvas.addEventListener('pointercancel', () => {
    ptr = null;
  });

  // Keyboard Shortcuts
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
        flashStatus('Showing original', 0);
      }
      return;
    }

    const k = ev.key.toLowerCase();
    if (k >= '1' && k <= '5') {
      const idx = Number(k) - 1;
      if (BUILTIN_PRESETS[idx]) applyPreset(BUILTIN_PRESETS[idx]);
    } else if (k === 'c') {
      cycleViewMode();
    } else if (k === 't') {
      setSidecarOpen(sidecarCollapsed);
    } else if (k === 'g') {
      if (activeSourceKind !== 'synthetic') {
        activateSyntheticSimulator(true);
      } else {
        setSidecarOpen(true);
        selectTab('sim');
      }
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
      } else if (!sidecarCollapsed) {
        setSidecarOpen(false);
      }
    }
  });

  window.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space' && holdRawPeek) {
      holdRawPeek = false;
      if (!recorder.isRecording()) statusBadge.classList.add('hidden');
    }
  });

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
buildQuickControls();
buildSimulatorControls();
syncAllControls();
wireEvents();

if (engine && simulator) {
  loopStarted = true;
  requestAnimationFrame(renderLoop);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
