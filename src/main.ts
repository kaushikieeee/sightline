/**
 * @fileoverview Sightline ADAS Cockpit controller (Center Car-Dashboard HUD, Zero Sidecar):
 * - Bottom-center car instrument cluster (speed, gear, speed limit sign, turn indicators, FSD radar)
 * - Left & right overtake controls anchored on either side of the screen
 * - 3+1 Demo Modes: Without Calamities, With Calamities, Calamities + Sightline, Compare
 * - Vision + GPS speed-limit detection, continuous 3D road traffic, and Golden-Hour Crash SOS.
 * @author Kaushik S <https://kaushikieee.dev>
 */

import './styles/main.css';
import { CarAudioSynth, type TickStyle } from './adas/carAudio';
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
import { GpsSpeedLimitService, SpeedSignReader } from './adas/speedLimit';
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
} from './types/pipeline';
import { renderTacticalHud } from './ui/hud';
import { renderTopDown } from './ui/topdown';

type CalamityMode = 'clear' | 'calamities' | 'sightline' | 'compare';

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
const topDownCanvas = $<HTMLCanvasElement>('topDownCv');
const videoEl = $<HTMLVideoElement>('vid');
const topHudBar = $('topHudBar');
const topModeDock = $('topModeDock');
const tunePopover = $('tunePopover');
const bottomCenterHud = $('bottomCenterHud');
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
const speedSignReader = new SpeedSignReader();
const gpsSpeedLimit = new GpsSpeedLimitService();

let simulator: SyntheticFogSimulator | null = null;
try {
  simulator = new SyntheticFogSimulator(1280, 720, SIMULATOR_PRESETS[0].id);
} catch {
  simulator = null;
}

let activeSourceKind: InputSourceKind = 'none';
let activeFrameSource: FrameSource | null = null;
let calamityMode: CalamityMode = 'sightline';
let holdRawPeek = false;
let loopStarted = false;

let activeVruTargets: DetectedVru[] = [];
let activeSpeedAssessment: SafeSpeedAssessment | null = null;
let lastVisibilityMeters = 62;
let lastSpeedKmh = 68;
let lastMlTick = 0;
let lastIndicatorFlip = -1;
let bannerUntilMs = 0;
let bannerIsOk = false;
let bannerTitleText = '';
let bannerSubText = '';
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

function showBanner(title: string, sub: string, ok = false, durationMs = 3200): void {
  bannerTitleText = title;
  bannerSubText = sub;
  bannerIsOk = ok;
  bannerUntilMs = performance.now() + durationMs;
}

function persist(): void {
  savePersistedState(state);
}

// --- Calamity & View Mode Controller ---
function applyCalamityMode(mode: CalamityMode): void {
  calamityMode = mode;

  if (mode === 'clear') {
    state.viewMode = 'raw';
    simulator?.updateConfig({
      fogDensity: 0,
      precipType: 0,
      precipIntensity: 0,
      windshieldDrops: 0,
      daylight: 1,
    });
    flashStatus('Without Calamities · Clear Road');
  } else {
    // Restore active scenario's atmospheric calamities
    if (simulator) {
      const currScenario = simulator.getConfig().scenario;
      const preset = SIMULATOR_PRESETS.find((p) => p.id === currScenario) ?? SIMULATOR_PRESETS[0];
      simulator.updateConfig({
        fogDensity: preset.config.fogDensity,
        precipType: preset.config.precipType,
        precipIntensity: preset.config.precipIntensity,
        windshieldDrops: preset.config.windshieldDrops,
        daylight: preset.config.daylight,
      });
    }

    if (mode === 'calamities') {
      state.viewMode = 'raw';
      flashStatus('With Calamities · Raw View');
    } else if (mode === 'compare') {
      state.viewMode = 'split-v';
      flashStatus('Compare · Calamities vs Sightline');
    } else {
      state.viewMode = 'enhanced';
      flashStatus('Calamities + Sightline Active');
    }
  }

  syncControls();
  persist();
}

// --- Condition Carousel ---
function applyDemoCondition(scenarioId: SyntheticSceneMode): void {
  if (!simulator) return;
  const cfg = simulator.applyScenario(scenarioId);

  const presetId = scenarioId === 'midnight-glare' ? 'night-glare' : 'dense-fog';
  const preset = findPresetById(presetId) ?? BUILTIN_PRESETS[0];
  state.presetId = preset.id;
  state.params = { ...preset.params };
  state.adas.roadSurface = scenarioId === 'alpine-whiteout' ? 'fog-slick' : 'wet';

  if (calamityMode === 'clear') {
    simulator.updateConfig({
      fogDensity: 0,
      precipType: 0,
      precipIntensity: 0,
      windshieldDrops: 0,
      daylight: 1,
    });
  }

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
    btn.className = 'car-pill';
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

// --- Control Sync ---
function syncControls(): void {
  document.querySelectorAll<HTMLButtonElement>('#calamityModeSeg button').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.mode === calamityMode);
  });

  const rngOmega = $<HTMLInputElement>('rngOmega');
  rngOmega.value = String(state.params.omega);
  updateSliderFill(rngOmega);
  $('valOmega').textContent = `${Math.round(state.params.omega * 100)}%`;

  $<HTMLSelectElement>('selVehicleClass').value = state.adas.vehicleClass;
  $<HTMLInputElement>('chkVruDetect').checked = state.adas.vruDetection;
  $<HTMLInputElement>('chkVoiceAlerts').checked = state.adas.voiceAlerts;
  $('bMirrorHud').classList.toggle('on', state.mount.windshieldHudMirror);
  document.body.classList.toggle('mirror-hud', state.mount.windshieldHudMirror);

  const isSim = activeSourceKind === 'synthetic';
  const inApp = startScreen.classList.contains('hidden') && activeSourceKind !== 'none';

  topHudBar.classList.toggle('hidden', !inApp);
  topModeDock.classList.toggle('hidden', !inApp);
  bottomCenterHud.classList.toggle('hidden', !inApp);
  conditionCarousel.classList.toggle('hidden', !inApp || !isSim);

  $('simSpeedWrap').classList.toggle('hidden', !isSim);
  $('bOvertakeLeft').classList.toggle('hidden', !inApp || !isSim);
  $('bOvertakeRight').classList.toggle('hidden', !inApp || !isSim);
  $('bSimPause').classList.toggle('hidden', !isSim);
  $('lblSrcToggle').textContent = activeSourceKind === 'camera' ? '3D Road' : 'Camera';

  const sourceNames: Record<InputSourceKind, string> = {
    none: 'Ready',
    camera: 'Live Camera',
    synthetic: '3D Road',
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

    document.querySelectorAll<HTMLButtonElement>('#carouselTrack button').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.scenario === cfg.scenario);
    });
  }
}

// --- Sources ---
function enterStage(kind: InputSourceKind, source: FrameSource): void {
  activeSourceKind = kind;
  activeFrameSource = source;
  activeVruTargets = [];
  engine?.resetHistory();

  startScreen.classList.add('hidden');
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
  carAudio.unlock();
  carAudio.playAutopilotEngage();
  enterStage('synthetic', simulator.canvas);
}

async function activateLiveCamera(): Promise<void> {
  if (!engine) return;
  launchErr.classList.add('hidden');
  try {
    await cameraService.startCamera(videoEl);
    carAudio.unlock();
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

  // Vision Object & Speed-Sign Detection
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
      if (glCanvas.width > 0 && glCanvas.height > 0) {
        speedSignReader.scan(glCanvas, glCanvas.width, glCanvas.height);
      }
    }
  } else {
    activeVruTargets = [];
  }

  const aiPath =
    activeSourceKind === 'synthetic' && simulator
      ? simulator.getProjectedPathPoints(state.mount.windshieldHudMirror)
      : [];
  const takeoverActive =
    activeSourceKind === 'synthetic' && simulator ? simulator.isTakeoverActive() : false;

  const hideOverlays = state.viewMode === 'raw' || holdRawPeek;
  renderTacticalHud(
    hudCanvas,
    glCanvas,
    state.hud,
    hideOverlays ? [] : activeVruTargets,
    hideOverlays ? null : activeSpeedAssessment,
    hideOverlays ? [] : aiPath,
    takeoverActive,
    state.viewMode === 'split-v' && !holdRawPeek ? state.splitPos : null
  );

  // Top-Down Radar + Turn Indicators + Events
  if (activeSourceKind === 'synthetic' && simulator) {
    renderTopDown(topDownCanvas, simulator.getTopDown());

    const ind = simulator.getIndicator();
    $('hudTurnLeft').classList.toggle('lit', ind.dir === 'left' && ind.on);
    $('hudTurnRight').classList.toggle('lit', ind.dir === 'right' && ind.on);
    if (ind.dir !== null && ind.flip !== lastIndicatorFlip) {
      lastIndicatorFlip = ind.flip;
      carAudio.playIndicator(ind.on);
    } else if (ind.dir === null) {
      lastIndicatorFlip = -1;
    }

    const events = simulator.consumeEvents();
    for (const ev of events) {
      if (ev.type === 'takeover' || ev.type === 'aeb' || ev.type === 'avoid' || ev.type === 'aborted') {
        showBanner(ev.title, ev.sub, false, 3400);
        carAudio.playTakeoverAlarm();
        if (state.adas.voiceAlerts) {
          emergencyService.speakAdvisory(`${ev.title}. ${ev.sub}`, 2500);
        }
      } else if (ev.type === 'overtake-complete') {
        showBanner(ev.title, ev.sub, true, 2400);
        carAudio.playOvertakeComplete();
      } else if (ev.type === 'overtake-start') {
        showBanner(ev.title, ev.sub, true, 1600);
      }
    }

    const banner = $('autopilotBanner');
    if (now < bannerUntilMs || takeoverActive) {
      banner.classList.remove('hidden');
      banner.classList.toggle('ap-ok', !takeoverActive && bannerIsOk);
      $('apBannerTitle').textContent = takeoverActive ? 'AUTOPILOT TAKEOVER · ACCIDENT PREVENTED' : bannerTitleText;
      $('apBannerSub').textContent = takeoverActive ? 'Unsafe maneuver blocked · Returning to lane' : bannerSubText;
    } else {
      banner.classList.add('hidden');
    }
  } else {
    $('hudTurnLeft').classList.remove('lit');
    $('hudTurnRight').classList.remove('lit');
    $('autopilotBanner').classList.add('hidden');
  }

  // Periodic UI & Telemetry Refresh (5 Hz)
  if (now - lastUiTick >= 200) {
    lastUiTick = now;
    const tele = engine.getTelemetry(state.params);
    $('fpsReadout').textContent = `${tele.fps} fps`;

    const statsBuf = engine.getStatsBuffer();
    const gps = emergencyService.getGps();
    $('gpsStatusHint').textContent =
      gps.lat !== null ? `GPS ±${Math.round(gps.accuracyMeters ?? 10)}m` : 'GPS ready';
    gpsSpeedLimit.update(gps.lat, gps.lon);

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

    $('adasCurrSpeed').textContent = String(activeSpeedAssessment.currentSpeedKmh);
    $('adasSafeSpeed').textContent = String(activeSpeedAssessment.safeMaxSpeedKmh);
    $('adasVisDist').textContent = `${activeSpeedAssessment.visibilityMeters} m`;
    $('adasStopDist').textContent = `${activeSpeedAssessment.stoppingDistanceMeters} m`;
    $('adasAdvisory').textContent = activeSpeedAssessment.advisory;

    const pill = $('adasSpeedBadge');
    const dash = $('centerDashHud');
    pill.textContent =
      activeSpeedAssessment.status === 'danger'
        ? 'SLOW DOWN'
        : activeSpeedAssessment.status === 'caution'
          ? 'CAUTION'
          : 'SAFE';
    pill.classList.toggle('danger', activeSpeedAssessment.status === 'danger');
    pill.classList.toggle('warn', activeSpeedAssessment.status === 'caution');
    dash.classList.toggle('danger', activeSpeedAssessment.status === 'danger');
    dash.classList.toggle('warn', activeSpeedAssessment.status === 'caution');

    // Speed Limit Sign
    let limitKmh = 80;
    let limitSrc = 'ROAD';
    if (activeSourceKind === 'synthetic' && simulator) {
      limitKmh = simulator.getSpeedLimitKmh();
      const sighting = simulator.getSpeedSignSighting();
      limitSrc = sighting ? `SIGN ${sighting.distance}m` : 'ROAD';
    } else {
      const visionSign = speedSignReader.getReading();
      const gpsSign = gpsSpeedLimit.getReading();
      if (visionSign) {
        limitKmh = visionSign.value;
        limitSrc = 'VISION';
      } else if (gpsSign) {
        limitKmh = gpsSign.value;
        limitSrc = 'GPS';
      } else {
        limitKmh = activeSpeedAssessment.safeMaxSpeedKmh;
        limitSrc = 'SAFE';
      }
    }
    $('speedLimitVal').textContent = String(limitKmh);
    $('speedLimitSrc').textContent = limitSrc;
    $('speedLimitSign').classList.toggle('over', lastSpeedKmh > limitKmh + 4);

    // Side Overtakers & Counters
    if (activeSourceKind === 'synthetic' && simulator) {
      const hints = simulator.getOvertakeHints();
      const stats = simulator.getStats();
      $('statOvertakes').textContent = String(stats.overtakes);
      $('statPrevented').textContent = String(stats.prevented);

      const bL = $('bOvertakeLeft');
      const bR = $('bOvertakeRight');
      bL.classList.toggle('safe', hints.left.available && hints.left.safe);
      bL.classList.toggle('unsafe', !hints.left.safe && hints.phase === 'cruising');
      bL.classList.toggle('active', hints.phase !== 'cruising' && simulator.getIndicator().dir === 'left');
      $('hintOvertakeLeft').textContent = hints.left.reason;

      bR.classList.toggle('safe', hints.right.available && hints.right.safe);
      bR.classList.toggle('unsafe', !hints.right.safe && hints.phase === 'cruising');
      bR.classList.toggle('active', hints.phase !== 'cruising' && simulator.getIndicator().dir === 'right');
      $('hintOvertakeRight').textContent = hints.right.reason;

      $('overtakeAdvice').textContent =
        hints.takeoverActive
          ? 'AUTOPILOT ACTIVE'
          : hints.phase === 'cruising'
            ? hints.left.safe || hints.right.safe
              ? 'Pass available'
              : 'Hold lane'
            : 'Passing…';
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
  for (const t of targets.slice(0, 4)) {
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

function triggerOvertake(dir?: 'left' | 'right'): void {
  if (!simulator || activeSourceKind !== 'synthetic') return;
  carAudio.unlock();
  const res = simulator.toggleOvertake(dir);
  if (res.mode === 'autopilot-takeover') {
    carAudio.playTakeoverAlarm();
    showBanner('AUTOPILOT TAKEOVER · ACCIDENT PREVENTED', res.reason, false, 3400);
    if (state.adas.voiceAlerts) {
      emergencyService.speakAdvisory(`Autopilot takeover. ${res.reason}.`, 1200);
    }
  } else if (res.mode === 'started') {
    carAudio.playAutopilotEngage();
    flashStatus(`Passing ${dir ?? 'lane'}`);
  } else if (res.mode === 'aborted') {
    carAudio.playAutopilotDisengage();
    flashStatus('Returning to lane');
  } else {
    flashStatus(res.reason);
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
    tunePopover.classList.add('hidden');
    topHudBar.classList.add('hidden');
    topModeDock.classList.add('hidden');
    bottomCenterHud.classList.add('hidden');
    $('bOvertakeLeft').classList.add('hidden');
    $('bOvertakeRight').classList.add('hidden');
  });

  $('bToggleTune').addEventListener('click', () => {
    tunePopover.classList.toggle('hidden');
    $('bToggleTune').classList.toggle('on', !tunePopover.classList.contains('hidden'));
  });
  $('bCloseTune').addEventListener('click', () => {
    tunePopover.classList.add('hidden');
    $('bToggleTune').classList.remove('on');
  });

  $('bCarPrev').addEventListener('click', () => stepCarousel(-1));
  $('bCarNext').addEventListener('click', () => stepCarousel(1));

  // 3+1 Calamity & Sightline Mode Switcher
  document.querySelectorAll<HTMLButtonElement>('#calamityModeSeg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyCalamityMode(btn.dataset.mode as CalamityMode);
    });
  });

  const rngOmega = $<HTMLInputElement>('rngOmega');
  rngOmega.addEventListener('input', () => {
    const v = parseFloat(rngOmega.value);
    updateSliderFill(rngOmega);
    state.params.omega = v;
    state.params.cgain = 1 + v * 5.2;
    $('valOmega').textContent = `${Math.round(v * 100)}%`;
    persist();
  });

  $('bOvertakeLeft').addEventListener('click', () => triggerOvertake('left'));
  $('bOvertakeRight').addEventListener('click', () => triggerOvertake('right'));

  $<HTMLSelectElement>('selIndicatorMode').addEventListener('change', (e) => {
    const mode = (e.target as HTMLSelectElement).value as 'auto' | 'off';
    simulator?.setIndicatorSettings({ mode });
  });
  $<HTMLSelectElement>('selTickStyle').addEventListener('change', (e) => {
    const style = (e.target as HTMLSelectElement).value as TickStyle;
    carAudio.unlock();
    carAudio.tickStyle = style;
    carAudio.enabled = style !== 'off';
    if (style !== 'off') carAudio.playIndicator(true);
  });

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
  $('bTuneTestCrash').addEventListener('click', () => startCrashCountdown(6.2));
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

  // Top Bar Actions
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

  // Canvas Gestures (Split Drag)
  let ptr: { id: number; draggingSplit: boolean } | null = null;
  function computeSplitFromPointer(ev: PointerEvent): number {
    const rect = glCanvas.getBoundingClientRect();
    if (!glCanvas.width || !glCanvas.height) return state.splitPos;
    const scale = Math.min(rect.width / glCanvas.width, rect.height / glCanvas.height);
    const dw = glCanvas.width * scale;
    const x0 = rect.left + (rect.width - dw) * 0.5;
    return Math.min(0.96, Math.max(0.04, (ev.clientX - x0) / dw));
  }

  glCanvas.addEventListener('pointerdown', (ev) => {
    ptr = { id: ev.pointerId, draggingSplit: false };
    if (state.viewMode === 'split-v') {
      const candidate = computeSplitFromPointer(ev);
      if (Math.abs(candidate - state.splitPos) < 0.08) {
        ptr.draggingSplit = true;
        try {
          glCanvas.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore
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
    if (ptr.draggingSplit) persist();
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
    else if (k === 'c') applyCalamityMode(calamityMode === 'compare' ? 'sightline' : 'compare');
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
