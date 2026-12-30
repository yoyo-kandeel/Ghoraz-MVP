declare const __ASSET_SIZES__: Record<string, number>;

type Status = 'pending' | 'ready' | 'failed';
type Item = { total: number; loaded: number; status: Status };
type Report = (loaded: number, total?: number) => void;

export const INITIAL_ENVIRONMENT_FILES = [
  'qwantani_sunset_puresky.hdr',
  'aerial_sand_diff.jpg', 'aerial_sand_nor_gl.jpg', 'aerial_sand_rough.jpg',
  'asphalt_02_diff.jpg', 'asphalt_02_nor_gl.jpg', 'asphalt_02_rough.jpg',
];

export class StartupProgress {
  private items = new Map<string, Item>();
  private overlay = document.getElementById('startup')!;
  private bar = document.getElementById('startup-bar') as HTMLProgressElement;
  private percent = document.getElementById('startup-percent')!;
  private detail = document.getElementById('startup-detail')!;
  private stage = document.getElementById('startup-stage')!;
  private warning = document.getElementById('startup-warning')!;
  private retry = document.getElementById('startup-retry') as HTMLButtonElement;
  private active = true;
  private format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  constructor(files: string[]) {
    for (const key of new Set(files)) this.items.set(key, {total: __ASSET_SIZES__[key] ?? 0, loaded: 0, status: 'pending'});
    this.retry.onclick = () => location.reload();
    setTimeout(() => { if (!this.overlay.hidden) this.retry.hidden = false; }, 20000);
    this.stage.textContent = 'تحميل السيارات وخامات الطريق';
    this.refresh();
  }

  private refresh() {
    if (!this.active) return;
    const items = [...this.items.values()];
    const loaded = items.reduce((n, item) => n + item.loaded, 0);
    const total = items.reduce((n, item) => n + item.total, 0);
    const ready = items.filter(item => item.status === 'ready').length;
    const failed = items.filter(item => item.status === 'failed').length;
    const known = items.every(item => item.total > 0);
    if (known && total > 0) {
      const ratio = Math.min(1, loaded / total);
      this.bar.value = ratio * 100;
      this.percent.textContent = Math.floor(ratio * 100) + '%';
    } else {
      this.bar.removeAttribute('value');
      this.percent.textContent = '—';
    }
    const mb = (bytes: number) => this.format.format(bytes / 1048576);
    this.detail.textContent = total > 0 && known ? mb(loaded) + ' / ' + mb(total) + ' MB' : mb(loaded) + ' MB';
    document.getElementById('startup-files')!.textContent = (ready + failed) + ' / ' + items.length;
    if (failed) {
      this.warning.hidden = false;
      this.warning.textContent = 'تعذّر تحميل ' + failed + ' من الملفات؛ سيتم استخدام بدائل متاحة.';
    }
  }

  /** Observe actual bytes and only mark a file ready after download AND decoding. */
  async track<T>(key: string, task: (report: Report) => Promise<T>): Promise<T> {
    const item = this.items.get(key);
    if (!item) return task(() => {});
    try {
      const result = await task((loaded, total) => {
        if (!item.total && total && total > 0) item.total = total;
        item.loaded = Math.max(item.loaded, item.total ? Math.min(loaded, item.total) : loaded);
        this.refresh();
      });
      item.total ||= item.loaded;
      item.loaded = item.total;
      item.status = 'ready';
      return result;
    } catch (err) {
      item.status = 'failed';
      throw err;
    } finally { this.refresh(); }
  }

  preparing() {
    this.stage.textContent = 'تهيئة المشهد والإضاءة';
    this.detail.dir = 'rtl';
    this.detail.textContent = 'تجهيز أول إطار للعبة';
    this.percent.textContent = '—';
    this.bar.removeAttribute('value');
    this.active = false;
  }

  complete() {
    this.active = false;
    this.stage.textContent = 'اللعبة جاهزة';
    this.detail.dir = 'rtl';
    this.detail.textContent = 'تم تجهيز المشهد';
    this.bar.value = 100;
    this.percent.textContent = '100%';
    this.overlay.hidden = true;
  }

  fail(error: unknown) {
    this.active = false;
    console.error(error);
    this.stage.textContent = 'تعذّر تشغيل اللعبة';
    this.detail.textContent = 'جرّب إعادة التحميل، وتأكد من دعم المتصفح لتقنية WebGL.';
    this.detail.dir = 'rtl';
    this.bar.removeAttribute('value');
    this.percent.textContent = '—';
    this.warning.hidden = true;
    this.retry.hidden = false;
  }
}

/** Track image bytes before decoding the image with Three.js. */
export async function fetchImage(url: string, report: Report): Promise<Blob> {
  const response = await fetch(url, {signal: AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const total = Number(response.headers.get('content-length')) || undefined;
  if (!response.body) {
    const blob = await response.blob();
    report(blob.size, total);
    return blob;
  }
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    parts.push(new Uint8Array(value));
    loaded += value.byteLength;
    report(loaded, total);
  }
  return new Blob(parts, {type: response.headers.get('content-type') || 'image/jpeg'});
}
