import type { RunEvent, RunOutcome, RunRequest, Session, TestResult } from './types';
import { effectiveTheme, useRuntime, type LabConfig } from './store';
import styleSource from './atlas_style.py?raw';

/** Código de arranque del kernel local: estilo de figuras y utilidades de tests (mismas que en Pyodide). */
const LOCAL_BOOTSTRAP = `
%matplotlib inline
${styleSource}
try:
    atlas_apply_style("__THEME__")
except ImportError:
    pass

def _atlas_clear_tests(ns):
    for name in [k for k in ns if k.startswith("test_")]:
        del ns[name]

def _atlas_run_tests(ns):
    results = []
    for name, fn in list(ns.items()):
        if name.startswith("test_") and callable(fn):
            label = (fn.__doc__ or name).strip()
            try:
                fn()
                results.append({"name": label, "ok": True, "message": ""})
            except AssertionError as exc:
                results.append({"name": label, "ok": False, "message": str(exc) or "La comprobación no se cumple."})
            except BaseException as exc:
                results.append({"name": label, "ok": False, "message": f"{type(exc).__name__}: {exc}"})
    return results
`;

const TESTS_MARKER = '__ATLAS_TESTS__';

// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

interface Handler {
  onEvent: (e: RunEvent) => void;
  resolve: (o: RunOutcome) => void;
  gotReply: boolean;
  gotIdle: boolean;
  ok: boolean;
  captureTests?: (json: string) => void;
}

export async function probeLab(cfg: LabConfig, timeoutMs = 2500): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${cfg.url}/api/status`, {
      headers: { Authorization: `token ${cfg.token}` },
      signal: ctrl.signal,
      cache: 'no-store',
    });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Sesión en el kernel Jupyter local (PyTorch con CUDA en la GPU del usuario). */
export class JupyterSession implements Session {
  readonly runtime = 'local' as const;
  private kernelId: string | null = null;
  private ws: WebSocket | null = null;
  private readonly sessionId = crypto.randomUUID();
  private handlers = new Map<string, Handler>();
  private starting: Promise<void> | null = null;
  private theme: 'light' | 'dark' = 'light';
  private queue: Promise<void> = Promise.resolve();
  private epoch = 0;
  private disposed = false;

  get isDisposed(): boolean { return this.disposed; }

  constructor(private readonly cfg: LabConfig) {
    window.addEventListener('pagehide', () => this.shutdown());
  }

  private api(path: string, init: RequestInit = {}) {
    return fetch(`${this.cfg.url}${path}`, {
      ...init,
      headers: { Authorization: `token ${this.cfg.token}`, 'Content-Type': 'application/json' },
    });
  }

  private ensureStarted(): Promise<void> {
    this.starting ??= this.start().catch((e) => {
      this.starting = null;
      if (!this.disposed) useRuntime.getState().setLab({ kernel: 'dead', message: String(e?.message ?? e) });
      throw e;
    });
    return this.starting;
  }

  private async start() {
    useRuntime.getState().setLab({ kernel: 'starting' });
    const r = await this.api('/api/kernels', { method: 'POST', body: JSON.stringify({ name: 'python3' }) });
    if (!r.ok) throw new Error(`No se pudo iniciar el kernel local (HTTP ${r.status})`);
    const id = (await r.json()).id;
    if (this.disposed) {
      void this.api(`/api/kernels/${id}`, { method: 'DELETE' }).catch(() => undefined);
      throw new Error('La conexión con el laboratorio se ha cerrado.');
    }
    this.kernelId = id;
    await this.connect();
    if (this.disposed) return;
    this.theme = effectiveTheme();
    await this.execute(LOCAL_BOOTSTRAP.replace('__THEME__', this.theme), () => undefined, true);
    if (!this.disposed) useRuntime.getState().setLab({ kernel: 'idle' });
  }

  private connect(): Promise<void> {
    const base = this.cfg.url.replace(/^http/, 'ws');
    const url = `${base}/api/kernels/${this.kernelId}/channels?session_id=${this.sessionId}&token=${encodeURIComponent(this.cfg.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onmessage = (ev) => this.route(JSON.parse(typeof ev.data === 'string' ? ev.data : ''));
    let opened = false;
    let rejectOpening: (error: Error) => void = () => {};
    ws.onclose = () => {
      if (!opened) rejectOpening(new Error('Se cerró el canal con el kernel local antes de conectar.'));
      if (this.ws === ws) {
        this.epoch++;
        this.ws = null;
        this.starting = null;
        for (const h of this.handlers.values()) h.resolve({ ok: false, cancelled: true });
        this.handlers.clear();
        window.dispatchEvent(new CustomEvent('atlas:session-reset', { detail: 'local' }));
      }
    };
    return new Promise((resolve, reject) => {
      rejectOpening = reject;
      ws.onopen = () => { opened = true; resolve(); };
      ws.onerror = () => reject(new Error('No se pudo abrir el canal con el kernel local'));
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private route(msg: any) {
    const type: string = msg.msg_type ?? msg.header?.msg_type;
    if (type === 'status' && msg.channel === 'iopub') {
      const st = msg.content.execution_state;
      if (st === 'busy' || st === 'idle' || st === 'starting') useRuntime.getState().setLab({ kernel: st });
    }
    const h = this.handlers.get(msg.parent_header?.msg_id);
    if (!h) return;
    const c = msg.content;
    switch (type) {
      case 'stream': {
        if (h.captureTests && c.text.includes(TESTS_MARKER)) {
          h.captureTests(c.text.slice(c.text.indexOf(TESTS_MARKER) + TESTS_MARKER.length).trim());
          break;
        }
        h.onEvent({ type: 'stream', name: c.name === 'stderr' ? 'stderr' : 'stdout', text: c.text });
        break;
      }
      case 'display_data':
      case 'execute_result': {
        const d = c.data ?? {};
        if (d['image/png']) h.onEvent({ type: 'image', mime: 'image/png', data: d['image/png'] });
        else if (d['image/svg+xml']) h.onEvent({ type: 'image', mime: 'image/svg+xml', data: d['image/svg+xml'] });
        else if (d['text/html']) h.onEvent({ type: 'html', html: d['text/html'] });
        else if (d['text/plain']) h.onEvent({ type: 'text', text: stripAnsi(d['text/plain']) });
        break;
      }
      case 'error':
        h.ok = false;
        h.onEvent({ type: 'error', ename: c.ename, evalue: c.evalue, traceback: stripAnsi((c.traceback ?? []).join('\n')) });
        break;
      case 'execute_reply':
        h.gotReply = true;
        if (c.status !== 'ok') h.ok = false;
        break;
      case 'status':
        if (c.execution_state === 'idle') h.gotIdle = true;
        break;
    }
    if (h.gotReply && h.gotIdle) {
      this.handlers.delete(msg.parent_header.msg_id);
      h.resolve({ ok: h.ok });
    }
  }

  private execute(code: string, onEvent: (e: RunEvent) => void, silent = false, captureTests?: (json: string) => void) {
    if (this.disposed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return Promise.resolve<RunOutcome>({ ok: false, cancelled: true });
    const msgId = crypto.randomUUID();
    const msg = {
      header: {
        msg_id: msgId,
        username: 'atlas',
        session: this.sessionId,
        msg_type: 'execute_request',
        version: '5.3',
        date: new Date().toISOString(),
      },
      parent_header: {},
      metadata: {},
      content: { code, silent, store_history: !silent, user_expressions: {}, allow_stdin: false, stop_on_error: true },
      buffers: [],
      channel: 'shell',
    };
    return new Promise<RunOutcome>((resolve) => {
      this.handlers.set(msgId, { onEvent, resolve, gotReply: false, gotIdle: false, ok: true, captureTests });
      try {
        this.ws!.send(JSON.stringify(msg));
      } catch {
        this.handlers.delete(msgId);
        resolve({ ok: false, cancelled: true });
      }
    });
  }

  run(req: RunRequest): Promise<RunOutcome> {
    const epoch = this.epoch;
    const task = this.queue.then(() => this.runExclusive(req, epoch));
    this.queue = task.then(() => undefined, () => undefined);
    return task;
  }

  private async runExclusive(req: RunRequest, epoch: number): Promise<RunOutcome> {
    if (this.disposed || epoch !== this.epoch) return { ok: false, cancelled: true };
    await this.ensureStarted();
    if (this.disposed || epoch !== this.epoch) return { ok: false, cancelled: true };
    const theme = effectiveTheme();
    if (theme !== this.theme) {
      this.theme = theme;
      await this.execute(`try:\n    atlas_apply_style("${theme}")\nexcept ImportError:\n    pass`, () => undefined, true);
    }
    if (!req.tests) return this.execute(req.code, req.onEvent);
    try {
      const cleared = await this.execute('_atlas_clear_tests(globals())', req.onEvent, true);
      if (!cleared.ok) return cleared;
      const first = await this.execute(req.code, req.onEvent);
      if (!first.ok) return first;
      if (this.disposed || epoch !== this.epoch) return { ok: false, cancelled: true };
      const second = await this.execute(req.tests, req.onEvent);
      if (!second.ok) return second;
      if (this.disposed || epoch !== this.epoch) return { ok: false, cancelled: true };
      let tests: TestResult[] = [];
      const collected = await this.execute(
        `import json as _j\nprint("${TESTS_MARKER}" + _j.dumps(_atlas_run_tests(globals())))`,
        req.onEvent,
        false,
        (json) => {
          try { tests = JSON.parse(json); } catch { tests = []; }
        },
      );
      return { ok: collected.ok && tests.length > 0 && tests.every((t) => t.ok), tests };
    } finally {
      if (!this.disposed && epoch === this.epoch) await this.execute('_atlas_clear_tests(globals())', req.onEvent, true).catch(() => undefined);
    }
  }

  async interrupt() {
    if (this.kernelId) await this.api(`/api/kernels/${this.kernelId}/interrupt`, { method: 'POST' });
  }

  async restart() {
    if (!this.kernelId) return;
    this.epoch++;
    for (const h of this.handlers.values()) h.resolve({ ok: false, cancelled: true });
    this.handlers.clear();
    this.starting = (async () => {
      const response = await this.api(`/api/kernels/${this.kernelId}/restart`, { method: 'POST' });
      if (!response.ok) throw new Error(`No se pudo reiniciar el kernel local (HTTP ${response.status})`);
      if (this.disposed) return;
      this.theme = effectiveTheme();
      await this.execute(LOCAL_BOOTSTRAP.replace('__THEME__', this.theme), () => undefined, true);
      window.dispatchEvent(new CustomEvent('atlas:session-reset', { detail: 'local' }));
    })().catch((error) => { this.starting = null; throw error; });
    await this.starting;
  }

  shutdown() {
    if (this.disposed) return;
    this.disposed = true;
    this.epoch++;
    const id = this.kernelId;
    this.kernelId = null;
    this.starting = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    for (const h of this.handlers.values()) h.resolve({ ok: false, cancelled: true });
    this.handlers.clear();
    if (!id) return;
    fetch(`${this.cfg.url}/api/kernels/${id}`, {
      method: 'DELETE',
      keepalive: true,
      headers: { Authorization: `token ${this.cfg.token}` },
    }).catch(() => undefined);
  }
}
