/**
 * @fileoverview Processed frame PNG snapshot exporter and live WebM/MP4 canvas stream recorder.
 * @author Kaushik S <https://kaushikieee.dev>
 */

function timestampSlug(): string {
  const iso = new Date().toISOString().replace(/[:.]/g, '-');
  return iso.slice(0, 19);
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Captures the rendered WebGL canvas (plus optional HUD overlay canvas) into a downloadable PNG.
 *
 * @param {HTMLCanvasElement} glCanvas - Primary WebGL output canvas.
 * @param {HTMLCanvasElement} [hudCanvas] - Optional 2D HUD reticle overlay canvas.
 * @param {boolean} [includeHud=false] - Composite HUD reticle onto exported snapshot.
 */
export function exportCanvasSnapshot(
  glCanvas: HTMLCanvasElement,
  hudCanvas?: HTMLCanvasElement,
  includeHud = false
): void {
  const out = document.createElement('canvas');
  out.width = glCanvas.width;
  out.height = glCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.drawImage(glCanvas, 0, 0, out.width, out.height);
  if (includeHud && hudCanvas) {
    ctx.drawImage(hudCanvas, 0, 0, out.width, out.height);
  }

  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `sightline-${timestampSlug()}.png`);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}

/**
 * Records live processed WebGL viewport video clips via `MediaRecorder`.
 */
export class ViewportRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private active = false;

  public isRecording(): boolean {
    return this.active;
  }

  /**
   * Starts recording the canvas stream at 30 FPS.
   *
   * @param {HTMLCanvasElement} canvas - Source WebGL canvas.
   * @param {() => void} [onStop] - Callback fired when clip finishes saving.
   */
  public start(canvas: HTMLCanvasElement, onStop?: () => void): void {
    if (this.active) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      throw new Error('Video clip recording is not supported in this browser.');
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    const stream = canvas.captureStream(30);
    this.chunks = [];
    this.recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };

    this.recorder.onstop = () => {
      this.active = false;
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `sightline-clip-${timestampSlug()}.${ext}`);
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      this.chunks = [];
      onStop?.();
    };

    this.recorder.start(250);
    this.active = true;
  }

  /**
   * Stops active recording and triggers automatic clip download.
   */
  public stop(): void {
    if (this.recorder && this.active) {
      this.recorder.stop();
    }
  }
}
