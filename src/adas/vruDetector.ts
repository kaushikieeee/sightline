/**
 * @fileoverview Real on-device Neural Vulnerable Road User (VRU) & Vehicle Detector
 * powered by TensorFlow.js + COCO-SSD (lite_mobilenet_v2), lazy-loaded on demand.
 * Runs directly on Sightline's dehazed GPU output so pedestrians, two-wheelers,
 * and vehicles veiled in fog are detected reliably with zero random heuristic noise.
 * @author Kaushik S <https://kaushikieee.dev>
 */

export type VruKind = 'Pedestrian' | 'Two-Wheeler' | 'Vehicle' | 'Road Hazard';

export interface DetectedVru {
  id: number;
  kind: VruKind;
  /** Confidence in [0..1] (1.0 for exact 3D simulator ground truth). */
  confidence: number;
  /** Normalized bounding box in viewport coordinates [0..1] (top-left origin). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Estimated forward distance in meters. */
  distanceMeters: number;
  /** Estimated Time-To-Collision in seconds (null if stationary). */
  ttcSec: number | null;
  /** Urgent collision / proximity warning flag. */
  urgent: boolean;
}

export interface RawCocoPrediction {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height] in source pixels
}

const ROAD_CLASS_MAP: Readonly<Record<string, { kind: VruKind; realHeightM: number }>> = {
  person: { kind: 'Pedestrian', realHeightM: 1.7 },
  bicycle: { kind: 'Two-Wheeler', realHeightM: 1.45 },
  motorcycle: { kind: 'Two-Wheeler', realHeightM: 1.45 },
  car: { kind: 'Vehicle', realHeightM: 1.5 },
  bus: { kind: 'Vehicle', realHeightM: 3.1 },
  truck: { kind: 'Vehicle', realHeightM: 3.2 },
};

/**
 * Filters raw COCO-SSD detections strictly to road-relevant classes above `minScore`
 * and estimates perspective distance & Time-to-Collision (TTC).
 */
export function filterRoadDetections(
  predictions: ReadonlyArray<RawCocoPrediction>,
  frameW: number,
  frameH: number,
  speedKmh: number,
  minScore = 0.52
): DetectedVru[] {
  if (frameW <= 0 || frameH <= 0) return [];
  const results: DetectedVru[] = [];
  const speedMs = Math.max(0, speedKmh) / 3.6;
  let nextId = 1;

  for (const pred of predictions) {
    if (pred.score < minScore) continue;
    const mapped = ROAD_CLASS_MAP[pred.class];
    if (!mapped) continue;

    const [bx, by, bw, bh] = pred.bbox;
    const x = Math.max(0, Math.min(1, bx / frameW));
    const y = Math.max(0, Math.min(1, by / frameH));
    const w = Math.max(0.02, Math.min(1 - x, bw / frameW));
    const h = Math.max(0.02, Math.min(1 - y, bh / frameH));

    // Pinhole focal-length distance estimate: d ≈ (H_real * f_norm) / h_norm
    const focalNorm = 0.85;
    const distanceMeters = Math.round(
      Math.min(110, Math.max(4, (mapped.realHeightM * focalNorm) / Math.max(0.03, h)))
    );
    const ttcSec = speedMs > 1.5 ? Number((distanceMeters / speedMs).toFixed(1)) : null;
    const isVru = mapped.kind === 'Pedestrian' || mapped.kind === 'Two-Wheeler';
    const urgent =
      distanceMeters <= (isVru ? 26 : 18) || (ttcSec !== null && ttcSec <= (isVru ? 2.8 : 2.0));

    results.push({
      id: nextId++,
      kind: mapped.kind,
      confidence: pred.score,
      x,
      y,
      w,
      h,
      distanceMeters,
      ttcSec,
      urgent,
    });
  }

  results.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return results.slice(0, 5);
}

type CocoModel = {
  detect: (
    img: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
    maxNumBoxes?: number,
    minScore?: number
  ) => Promise<RawCocoPrediction[]>;
};

/**
 * Lazy-loaded on-device COCO-SSD detector for live camera, photo, and dashcam video feeds.
 */
export class NeuralVruDetector {
  private model: CocoModel | null = null;
  private loadingPromise: Promise<void> | null = null;
  private busy = false;
  private status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  private scratchCanvas: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D | null;

  constructor() {
    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = 416;
    this.scratchCanvas.height = 234;
    this.scratchCtx = this.scratchCanvas.getContext('2d', { alpha: false });
  }

  public getStatus(): 'idle' | 'loading' | 'ready' | 'error' {
    return this.status;
  }

  /** Dynamically loads TensorFlow.js and COCO-SSD (`lite_mobilenet_v2`) once on demand. */
  public async ensureLoaded(): Promise<boolean> {
    if (this.model) return true;
    if (this.loadingPromise) {
      await this.loadingPromise;
      return this.model !== null;
    }

    this.status = 'loading';
    this.loadingPromise = (async () => {
      try {
        const tf = await import('@tensorflow/tfjs');
        await tf.ready();
        const cocoSsd = await import('@tensorflow-models/coco-ssd');
        this.model = (await cocoSsd.load({ base: 'lite_mobilenet_v2' })) as unknown as CocoModel;
        this.status = 'ready';
      } catch {
        this.status = 'error';
        this.model = null;
      }
    })();

    await this.loadingPromise;
    return this.model !== null;
  }

  /**
   * Runs non-blocking neural detection on the dehazed output canvas.
   * Returns `null` if model is still loading or an inference pass is already in flight.
   */
  public async detectFromCanvas(
    sourceCanvas: HTMLCanvasElement,
    speedKmh: number
  ): Promise<DetectedVru[] | null> {
    if (this.busy) return null;
    if (!this.model) {
      void this.ensureLoaded();
      return null;
    }
    if (!this.scratchCtx || !sourceCanvas.width || !sourceCanvas.height) return null;

    this.busy = true;
    try {
      const targetW = 416;
      const targetH = Math.max(160, Math.round((sourceCanvas.height / sourceCanvas.width) * targetW));
      if (this.scratchCanvas.width !== targetW || this.scratchCanvas.height !== targetH) {
        this.scratchCanvas.width = targetW;
        this.scratchCanvas.height = targetH;
      }
      this.scratchCtx.drawImage(sourceCanvas, 0, 0, targetW, targetH);
      const raw = await this.model.detect(this.scratchCanvas, 10, 0.5);
      return filterRoadDetections(raw, targetW, targetH, speedKmh, 0.52);
    } catch {
      return [];
    } finally {
      this.busy = false;
    }
  }
}
