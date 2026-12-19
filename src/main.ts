/**
 * @fileoverview Focused Judge-Demo Sightline controller wiring the Condition Carousel,
 * single-glance Sidecar, WebGL fog clearing, interactive 3D overtaking + Safe-Overtake ADAS,
 * dual 3D/COCO-SSD object detection, and Golden-Hour Crash SOS.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import './styles/main.css';
import { CarAudioSynth } from './adas/carAudio';
import {
  type CrashReportPacket,
  EmergencyAndAudioService,
  buildEmergencyMessage,
  buildSmsUri,
  buildWhatsAppUri,
} from './adas/emergency';
import {
  type SafeSpeedAssessment,
  type VehicleClass,
  estimateCameraVisibilityMeters,
  evaluateSafeSpeed,
} from './adas/speedPhysics';
import { type DetectedVru, NeuralVruDetector } from './adas/vruDetector';
import { BUILTIN_PRESETS, findPresetById } from './config/presets';
import { computeVisibilityMeters } from './config/simulatorParams';
import { type FrameSource, SightlineEngine } from './gl/engine';
import { CameraService } from './services/camera';
import { exportCanvasSnapshot } from './services/capture';
import { loadPersistedState, savePersistedState } from './services/storage';
import { SIMULATOR_PRESETS, SyntheticFogSimulator } from './services/synthetic';
import type {
  InputSourceKind,
  SightlineState,
  SyntheticSceneMode,
  ViewMode,
} from './types/pipeline';
import { renderTacticalHud } from './ui/hud';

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
const state: SightlineState = loadPersistedState();
state.adas.enabled = true;

// --- Core DOM ---
const glCanvas = $<HTMLCanvasElement>('cv');
const hudCanvas = $<HTMLCanvasElement>('hudCv');
const videoEl = $<HTMLVideoElement>('vid');
const sidecar = $('sidecar');
const bOpenSidecar = $('bOpenSidecar');
const conditionCarousel = $('conditionCarousel');
const startScreen = $('startScreen');
const launchErr = $('launchErr');
const statusBadge = $('statusBadge');
const videoTransport = $('videoTransport');

// --- Services ---
let engine: SightlineEngine | null = null;
try {
  engine = new SightlineEngine(glCanvas);
} catch (err) {
  showLaunchError(err instanceof Error ? err.message : String(err));
}

const cameraService = new CameraService();
const emergencyService = new EmergencyAndAudioService();
const carAudio = new CarAudioSynth();
const neuralDetector = new NeuralVruDetector();

let simulator: SyntheticFogSimulator | null = null;
try {
  simulator = new SyntheticFogSimulator(1280, 720, SIMULATOR_PRESETS[0].id);
} catch {
  simulator = null;
}

let activeSourceKind: InputSourceKind = 'none';
let activeFrameSource: FrameSource | null = null;
let sidecarCollapsed = false;
let holdRawPeek = false;
let loopStarted = false;

let activeVruTargets: DetectedVru[] = [];
let activeSpeedAssessment: SafeSpeedAssessment | null = null;
let lastVisibilityMeters = 62;
let lastSpeedKmh = 68;
let lastMlTick = 0;
let wasOvertaking = false;
let sosCountdownTimer: number | null = null;
let sosCurrentPacket: CrashReportPacket | null = null;

function showLaunchError(msg: string): void {
  launchErr.textContent = msg;
  launchErr.classList.remove('hidden');
}

function flashStatus(text: string, durationMs = 1700): void {
  statusBadge.textContent = text;
  statusBadge.classList.remove('hidden');
  if (durationMs > 0) {
    window.setTimeout(() => {
      if (statusBadge.textContent === text && !holdRawPeek) {
        statusBadge.classList.add('hidden');
      }
    }, durationMs);
  }
}

function persist(): void {
  savePersistedState(state);
}

// --- Condition Carousel (5 Curated Judge Scenarios) ---
function applyDemoCondition(scenarioId: SyntheticSceneMode): void {
  if (!simulator) return;
  const cfg = simulator.applyScenario(scenarioId);

  // Pair each condition with its optimal optical preset & road surface friction
  const presetId = scenarioId === 'midnight-glare' ? 'night-glare' : 'dense-fog';
  const preset = findPresetById(presetId) ?? BUILTIN_PRESETS[0];
  state.presetId = preset.id;
  state.params = { ...preset.params };
  state.adas.roadSurface =
    scenarioId === 'alpine-whiteout'
      ? 'fog-slick'
      : scenarioId === 'midnight-glare' || scenarioId === 'hazard-drill'
        ? 'wet'
        : 'wet';

  if (activeSourceKind !== 'synthetic') {
    activateSyntheticDemo();
  }

  syncControls();
  persist();
  const match = SIMULATOR_PRESETS.find((p) => p.id === scenarioId);
  if (match) flashStatus(`${match.name} · ${cfg.speedKmh} km/h`);
}

function buildConditionCarousel(): void {
  const track = $('carouselTrack');
  track.innerHTML = '';
  for (const preset of SIMULATOR_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.scenario = preset.id;
    btn.title = preset.description;
    btn.textContent = preset.name;
    btn.addEventListener('click', () => applyDemoCondition(preset.id));
    track.appendChild(btn);
  }
}

function stepCarousel(delta: number): void {
  if (!simulator) return;
  const curr = simulator.getConfig().scenario;
  const idx = SIMULATOR_PRESETS.findIndex((p) => p.id === curr);
  const next = SIMULATOR_PRESETS[(idx + delta + SIMULATOR_PRESETS.length) % SIMULATOR_PRESETS.length];
  applyDemoCondition(next.id);
}

// --- Sidecar Collapse & Control Sync ---
function setSidecarOpen(open: boolean): void {
  sidecarCollapsed = !open;
  const inApp = startScreen.classList.contains('hidden') && activeSourceKind !== 'none';
  sidecar.classList.toggle('collapsed', !open);
  bOpenSidecar.classList.toggle('hidden', open || !inApp);
  conditionCarousel.classList.toggle('hidden', !inApp || activeSourceKind !== 'synthetic' || !open);
}

function syncControls(): void {
  document.querySelectorAll<HTMLButtonElement>('#viewSegmented button').forEach((btn) => {
    const v = btn.dataset.view as ViewMode;
    btn.classList.toggle('on', v === state.viewMode || (v === 'split-v' && state.viewMode === 'split-h'));
  });

  const rngOmega = $<HTMLInputElement>('rngOmega');
  rngOmega.value = String(state.params.omega);
  updateSliderFill(rngOmega);
  $('valOmega').textContent = `${Math.round(state.params.omega * 100)}%`;

  $<HTMLSelectElement>('selVehicleClass').value = state.adas.vehicleClass;
  $<HTMLInputElement>('chkVruDetect').checked = state.adas.vruDetection;
  $<HTMLInputElement>('chkVoiceAlerts').checked = state.adas.voiceAlerts;
  $('bMirrorHud').classList.toggle('on', state.mount.windshieldHudMirror);

  const isSim = activeSourceKind === 'synthetic';
  $('simSpeedWrap').classList.toggle('hidden', !isSim);
  $('bOvertake').classList.toggle('hidden', !isSim);
  $('bSimPause').classList.toggle('hidden', !isSim);
  $('lblSrcToggle').textContent = activeSourceKind === 'camera' ? '3D Demo' : 'Camera';

  const sourceNames: Record<InputSourceKind, string> = {
    none: 'Ready',
    camera: 'Live Camera',
    synthetic: '3D Demo',
    photo: 'Photo',
    video: 'Video',
  };
  $('sourceLabel').textContent = sourceNames[activeSourceKind];

  if (simulator) {
    const cfg = simulator.getConfig();
    const rngSpd = $<HTMLInputElement>('rngSimSpeed');
    rngSpd.value = String(cfg.speedKmh);
    updateSliderFill(rngSpd);
    $('valSimSpeed').textContent = `${cfg.speedKmh} km/h`;
    $('bSimPause').textContent = cfg.paused ? 'Resume' : 'Pause';
    $('bSimPause').classList.toggle('on', cfg.paused);
    $('bOvertake').textContent = simulator.isOvertaking() ? 'Abort' : 'Overtake';

    document.querySelectorAll<HTMLButtonElement>('#carouselTrack button').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.scenario === cfg.scenario);
    });
  }

  const inApp = startScreen.classList.contains('hidden') && activeSourceKind !== 'none';
  conditionCarousel.classList.toggle('hidden', !inApp || !isSim || sidecarCollapsed);
}

// --- Sources ---
function enterStage(kind: InputSourceKind, source: FrameSource): void {
  activeSourceKind = kind;
  activeFrameSource = source;
  activeVruTargets = [];
  engine?.resetHistory();

  startScreen.classList.add('hidden');
  sidecar.classList.remove('hidden');
  setSidecarOpen(true);
  videoTransport.classList.toggle('hidden', kind !== 'video');
  syncControls();

  emergencyService.startGpsTracking();
  if (state.adas.crashDetection) {
    emergencyService.startCrashSensor(state.adas.crashThresholdG, (peakG) => {
      startCrashCountdown(peakG);
    });
  }

  if (kind !== 'synthetic' && state.adas.vruDetection) {
    void neuralDetector.ensureLoaded();
  }

  if (!loopStarted) {
    loopStarted = true;
    requestAnimationFrame(renderLoop);
  }
}

function activateSyntheticDemo(): void {
  if (!engine || !simulator) return;
  cameraService.stopCamera(videoEl);
  simulator.step();
  carAudio.playAutopilotEngage();
  enterStage('synthetic', simulator.canvas);
}

async function activateLiveCamera(): Promise<void> {
  if (!engine) return;
  launchErr.classList.add('hidden');
  try {
    await cameraService.startCamera(videoEl);
    enterStage('camera', videoEl);
    flashStatus('Live camera active');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    showLaunchError(`Could not open camera: ${msg}`);
    flashStatus(msg, 3000);
  }
}

function loadPhotoFile(file: File): void {
  if (!engine) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    cameraService.stopCamera(videoEl);
    enterStage('photo', img);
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
  enterStage('video', videoEl);
  flashStatus(`Video · ${file.name}`);
}

// --- Render & ADAS Loop ---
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

  if (state.adas.vruDetection) {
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

  const aiPath =
    activeSourceKind === 'synthetic' && simulator
      ? simulator.getProjectedPathPoints(state.mount.windshieldHudMirror)
      : [];
  const takeoverActive = activeSourceKind === 'synthetic' && simulator ? simulator.isTakeoverActive() : false;

  renderTacticalHud(
    hudCanvas,
    glCanvas,
    state.hud,
    state.viewMode === 'raw' || holdRawPeek ? [] : activeVruTargets,
    state.viewMode === 'raw' || holdRawPeek ? null : activeSpeedAssessment,
    state.viewMode === 'raw' || holdRawPeek ? [] : aiPath,
    takeoverActive,
    state.viewMode === 'split-v' && !holdRawPeek ? state.splitPos : null
  );

  // Authentic car turn-signal tick-tock & Autopilot banner updates while overtaking / taking over
  if (activeSourceKind === 'synthetic' && simulator) {
    const ov = simulator.getOvertakeStatus();
    const banner = $('autopilotBanner');
    if (ov.takeoverActive) {
      banner.classList.remove('hidden');
      banner.classList.add('takeover');
      $('apBannerTitle').textContent = 'AUTOPILOT TAKEOVER';
      $('apBannerSub').textContent = `${ov.reason} · Steering to lane & braking`;
      carAudio.playIndicatorTick();
    } else if (simulator.isOvertaking()) {
      banner.classList.remove('hidden');
      banner.classList.remove('takeover');
      $('apBannerTitle').textContent = 'AI AUTOPILOT · OVERTAKING';
      $('apBannerSub').textContent =
        ov.phase === 'merging-back' ? 'Clear ahead · Merging safely back to lane' : 'Passing slower vehicle ahead';
      if (ov.phase === 'pulling-out' || ov.phase === 'merging-back') {
        carAudio.playIndicatorTick();
      }
      wasOvertaking = true;
    } else {
      banner.classList.add('hidden');
      banner.classList.remove('takeover');
      if (wasOvertaking) {
        wasOvertaking = false;
        carAudio.playAutopilotDisengage();
      }
    }
  } else {
    $('autopilotBanner').classList.add('hidden');
  }

  if (now - lastUiTick >= 200) {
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
        ? simulator.getEffectiveSpeedKmh()
        : gps.speedKmh ?? 0;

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

    // Overtake ADAS Advisor
    if (activeSourceKind === 'synthetic' && simulator) {
      const ov = simulator.getOvertakeStatus();
      $('overtakeRow').classList.remove('hidden');
      $('overtakeAdvice').textContent = ov.reason;
      $('bOvertake').textContent = ov.takeoverActive
        ? 'Autopilot Active'
        : simulator.isOvertaking()
          ? 'Abort'
          : 'Overtake';
    } else {
      $('overtakeRow').classList.add('hidden');
    }

    updateVruListUi(activeVruTargets);

    if (activeSpeedAssessment.status === 'danger') {
      carAudio.playCautionDing();
    }

    if (state.adas.voiceAlerts) {
      const urgentVru = activeVruTargets.find((t) => t.urgent);
      if (urgentVru) {
        carAudio.playTakeoverAlarm();
        emergencyService.speakAdvisory(
          `Caution, ${urgentVru.kind} ahead, ${urgentVru.distanceMeters} meters`,
          4500
        );
      } else if (activeSpeedAssessment.status === 'danger') {
        emergencyService.speakAdvisory(
          `Slow down. Safe max ${activeSpeedAssessment.safeMaxSpeedKmh} kilometers per hour`,
          6500
        );
      }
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

  carAudio.playSosBeep();
  emergencyService.speakAdvisory('Crash impact detected. Tap cancel if you are safe.', 1000);

  sosCountdownTimer = window.setInterval(() => {
    remaining--;
    $('sosCountdownNum').textContent = String(Math.max(0, remaining));
    if (remaining <= 0) openSosDispatch(peakG);
    else carAudio.playSosBeep();
  }, 1000);
}

function triggerOvertake(): void {
  if (!simulator || activeSourceKind !== 'synthetic') return;
  carAudio.unlock();
  const res = simulator.toggleOvertake();
  if (res.mode === 'autopilot-takeover') {
    carAudio.playTakeoverAlarm();
    emergencyService.speakAdvisory(
      `Autopilot takeover. ${res.reason}. Returning to lane and braking.`,
      1200
    );
  } else if (res.mode === 'started') {
    carAudio.playAutopilotEngage();
    flashStatus('AI Overtake engaged');
  } else {
    carAudio.playAutopilotDisengage();
    flashStatus('Returning to lane');
  }
  syncControls();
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
  exportCanvasSnapshot(glCanvas, hudCanvas, true);
  flashStatus('Saved snapshot');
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

// --- Wire Events ---
function wireEvents(): void {
  $('bStartSynth').addEventListener('click', () => activateSyntheticDemo());
  $('bStartCamera').addEventListener('click', () => activateLiveCamera());
  $('bStartPhoto').addEventListener('click', () => $<HTMLInputElement>('photoInput').click());
  $('bStartVideo').addEventListener('click', () => $<HTMLInputElement>('videoInput').click());

  $('bHome').addEventListener('click', () => {
    startScreen.classList.remove('hidden');
    sidecar.classList.add('hidden');
    bOpenSidecar.classList.add('hidden');
    conditionCarousel.classList.add('hidden');
  });

  $('bCollapseSidecar').addEventListener('click', () => setSidecarOpen(false));
  bOpenSidecar.addEventListener('click', () => setSidecarOpen(true));

  $('bCarPrev').addEventListener('click', () => stepCarousel(-1));
  $('bCarNext').addEventListener('click', () => stepCarousel(1));

  // Vision Mode Switcher
  document.querySelectorAll<HTMLButtonElement>('#viewSegmented button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view as ViewMode;
      syncControls();
      persist();
    });
  });

  // Master Fog Clearing Slider
  const rngOmega = $<HTMLInputElement>('rngOmega');
  rngOmega.addEventListener('input', () => {
    const v = parseFloat(rngOmega.value);
    updateSliderFill(rngOmega);
    state.params.omega = v;
    state.params.cgain = 1 + v * 5.2;
    $('valOmega').textContent = `${Math.round(v * 100)}%`;
    persist();
  });

  // Demo Speed & Overtake
  $('bOvertake').addEventListener('click', triggerOvertake);
  $('bSimPause').addEventListener('click', () => {
    if (!simulator) return;
    simulator.updateConfig({ paused: !simulator.getConfig().paused });
    syncControls();
  });

  const rngSimSpeed = $<HTMLInputElement>('rngSimSpeed');
  rngSimSpeed.addEventListener('input', () => {
    const v = parseFloat(rngSimSpeed.value);
    updateSliderFill(rngSimSpeed);
    $('valSimSpeed').textContent = `${v} km/h`;
    simulator?.updateConfig({ speedKmh: v });
  });

  $<HTMLSelectElement>('selVehicleClass').addEventListener('change', (e) => {
    state.adas.vehicleClass = (e.target as HTMLSelectElement).value as VehicleClass;
    persist();
  });

  $<HTMLInputElement>('chkVruDetect').addEventListener('change', (e) => {
    state.adas.vruDetection = (e.target as HTMLInputElement).checked;
    if (state.adas.vruDetection && activeSourceKind !== 'synthetic') {
      void neuralDetector.ensureLoaded();
    }
    persist();
  });

  $<HTMLInputElement>('chkVoiceAlerts').addEventListener('change', (e) => {
    state.adas.voiceAlerts = (e.target as HTMLInputElement).checked;
    if (state.adas.voiceAlerts) emergencyService.playAlertChime(false);
    persist();
  });

  // Crash SOS
  $('bTestCrash').addEventListener('click', () => startCrashCountdown(6.2));
  $('bTriggerSos').addEventListener('click', () => openSosDispatch(0));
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
  $('bStrobeToggle').addEventListener('click', () => $('strobeOverlay').classList.remove('hidden'));
  $('strobeOverlay').addEventListener('click', () => $('strobeOverlay').classList.add('hidden'));

  // Footer Actions
  $('bSrcCamera').addEventListener('click', () => {
    if (activeSourceKind === 'camera') activateSyntheticDemo();
    else void activateLiveCamera();
  });

  const photoInput = $<HTMLInputElement>('photoInput');
  $('bSrcPhoto').addEventListener('click', () => photoInput.click());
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

  $('bMirrorHud').addEventListener('click', () => {
    state.mount.windshieldHudMirror = !state.mount.windshieldHudMirror;
    syncControls();
    persist();
    flashStatus(state.mount.windshieldHudMirror ? 'Windshield flip on' : 'Windshield flip off');
  });
  $('bSnap').addEventListener('click', takeSnapshot);
  $('bFull').addEventListener('click', toggleFullscreen);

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

  // Canvas Gestures (Split Drag & Tap to Collapse)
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
    if (ptr.draggingSplit) persist();
    else if (dist < 10 && startScreen.classList.contains('hidden')) setSidecarOpen(sidecarCollapsed);
    ptr = null;
  });
  glCanvas.addEventListener('pointercancel', () => {
    ptr = null;
  });

  // Keyboard Shortcuts
  window.addEventListener('keydown', (ev) => {
    const tag = (ev.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (ev.code === 'Space' && activeSourceKind !== 'none') {
      ev.preventDefault();
      if (!holdRawPeek) {
        holdRawPeek = true;
        flashStatus('Showing original', 0);
      }
      return;
    }

    const k = ev.key.toLowerCase();
    if (ev.key === 'ArrowRight' && activeSourceKind === 'synthetic') stepCarousel(1);
    else if (ev.key === 'ArrowLeft' && activeSourceKind === 'synthetic') stepCarousel(-1);
    else if (k === 'o') triggerOvertake();
    else if (k === 'c') {
      state.viewMode = state.viewMode === 'split-v' ? 'enhanced' : 'split-v';
      syncControls();
      persist();
    } else if (k === 't') setSidecarOpen(sidecarCollapsed);
    else if (k === 'm') $('bMirrorHud').click();
    else if (k === 's') takeSnapshot();
    else if (k === 'f') toggleFullscreen();
  });

  window.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space' && holdRawPeek) {
      holdRawPeek = false;
      statusBadge.classList.add('hidden');
    }
  });

  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    setTimeout(() => window.location.reload(), 400);
  });
}

// --- Bootstrap ---
buildConditionCarousel();
syncControls();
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
