import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JupyterSession } from '@/lib/runtime/jupyter-session';
import { getSession, LabUnavailableError } from '@/lib/runtime/sessions';
import { useRuntime, writeLabConfig } from '@/lib/runtime/store';
import type { RunEvent, RunOutcome } from '@/lib/runtime/types';

type Internals = {
  ensureStarted: () => Promise<void>;
  execute: (code: string, onEvent: (event: RunEvent) => void, silent?: boolean, capture?: (json: string) => void) => Promise<RunOutcome>;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  connect: () => Promise<void>;
  kernelId: string | null;
};
const cfg = { url: 'http://local.invalid', token: 'FAKE_TEST_TOKEN' };
const request = (name: string) => ({ code: `code-${name}`, tests: `tests-${name}`, onEvent: () => {} });
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(r => { resolve = r; });
  return { promise, resolve };
};
const storage = new Map<string, string>();

beforeEach(() => {
  vi.stubGlobal('window', { addEventListener: vi.fn(), dispatchEvent: vi.fn() });
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  storage.clear();
  expect(() => getSession('local')).toThrow(LabUnavailableError);
  useRuntime.getState().setLab({ config: null, state: 'disconnected' });
});
afterEach(() => {
  writeLabConfig(null);
  expect(() => getSession('local')).toThrow(LabUnavailableError);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function harness() {
  const session = new JupyterSession(cfg), internal = session as unknown as Internals;
  internal.ensureStarted = vi.fn(async () => {});
  const calls: string[] = [];
  internal.execute = vi.fn(async (code, _onEvent, _silent, capture) => {
    calls.push(capture ? 'collect' : code);
    capture?.('[{"name":"test","ok":true}]');
    return { ok: true };
  });
  return { session, internal, calls };
}

describe('transacciones de ejecución local', () => {
  it('mantiene código, definición, evaluación y limpieza juntos ante dos ejecuciones simultáneas', async () => {
    const { session, internal, calls } = harness(), pause = deferred(), execute = internal.execute;
    internal.execute = vi.fn(async (...args: Parameters<Internals['execute']>) => {
      const result = await execute(...args);
      if (args[0] === 'code-A') await pause.promise;
      return result;
    });
    const a = session.run(request('A')), b = session.run(request('B'));
    await vi.waitFor(() => expect(calls).toContain('code-A'));
    expect(calls).not.toContain('code-B');
    pause.resolve();
    expect((await Promise.all([a, b])).every(r => r.ok)).toBe(true);
    const clear = '_atlas_clear_tests(globals())';
    expect(calls).toEqual([clear, 'code-A', 'tests-A', 'collect', clear, clear, 'code-B', 'tests-B', 'collect', clear]);
  });

  it.each(['code-A', 'tests-A'])('limpia después de un fallo en %s y permite el siguiente ejercicio', async (failure) => {
    const { session, internal, calls } = harness(), execute = internal.execute;
    internal.execute = vi.fn(async (...args: Parameters<Internals['execute']>) => {
      const result = await execute(...args);
      return args[0] === failure ? { ok: false } : result;
    });
    expect((await session.run(request('A'))).ok).toBe(false);
    expect(calls.at(-1)).toBe('_atlas_clear_tests(globals())');
    expect((await session.run(request('B'))).ok).toBe(true);
  });

  it('no envenena la cola si una ejecución rechaza la promesa', async () => {
    const { session, internal } = harness();
    vi.mocked(internal.ensureStarted).mockRejectedValueOnce(new Error('offline'));
    const a = session.run(request('A')), b = session.run(request('B'));
    await expect(a).rejects.toThrow('offline');
    expect((await b).ok).toBe(true);
  });

  it('no aprueba una ejecución sin resultados de tests', async () => {
    const { session, internal } = harness();
    internal.execute = vi.fn(async (_code, _onEvent, _silent, capture) => { capture?.('[]'); return { ok: true }; });
    expect(await session.run(request('A'))).toEqual({ ok: false, tests: [] });
  });

  it('cancelar la conexión impide ejecutar tests o trabajos que esperaban en la cola', async () => {
    const { session, internal, calls } = harness(), pause = deferred(), execute = internal.execute;
    internal.execute = vi.fn(async (...args: Parameters<Internals['execute']>) => {
      const result = await execute(...args);
      if (args[0] === 'code-A') await pause.promise;
      return result;
    });
    const a = session.run(request('A')), b = session.run(request('B'));
    await vi.waitFor(() => expect(calls).toContain('code-A'));
    session.shutdown();pause.resolve();
    expect(await a).toEqual({ ok: false, cancelled: true });
    expect(await b).toEqual({ ok: false, cancelled: true });
    expect(calls).not.toContain('tests-A');
    expect(calls).not.toContain('code-B');
  });

  it('elimina un kernel creado después de haber olvidado la conexión', async () => {
    const session = new JupyterSession(cfg), internal = session as unknown as Internals, pause = deferred();
    internal.api = vi.fn(async (path) => {
      if (path === '/api/kernels') { await pause.promise; return new Response('{"id":"late-kernel"}'); }
      return new Response('{}');
    });
    const run = session.run(request('A'));
    await vi.waitFor(() => expect(internal.api).toHaveBeenCalledWith('/api/kernels', expect.any(Object)));
    session.shutdown();pause.resolve();
    await expect(run).rejects.toThrow('se ha cerrado');
    expect(internal.api).toHaveBeenCalledWith('/api/kernels/late-kernel', { method: 'DELETE' });
  });

  it('perder el canal invalida prerequisitos y cancela trabajos anteriores a la reconexión', async () => {
    const sockets: { onopen?: () => void; onclose?: () => void }[] = [];
    vi.stubGlobal('WebSocket', class {
      onopen?: () => void;
      onclose?: () => void;
      constructor() { sockets.push(this); }
    });
    const { session, internal, calls } = harness(), pause = deferred(), execute = internal.execute;
    internal.kernelId = 'kernel';
    const connected = internal.connect();
    sockets[0].onopen?.();
    await connected;
    internal.execute = vi.fn(async (...args: Parameters<Internals['execute']>) => {
      const result = await execute(...args);
      if (args[0] === 'code-A') await pause.promise;
      return result;
    });
    const a = session.run(request('A')), b = session.run(request('B'));
    await vi.waitFor(() => expect(calls).toContain('code-A'));
    sockets[0].onclose?.();
    pause.resolve();
    expect(await a).toEqual({ ok: false, cancelled: true });
    expect(await b).toEqual({ ok: false, cancelled: true });
    expect(calls).not.toContain('tests-A');
    expect(calls).not.toContain('code-B');
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'atlas:session-reset', detail: 'local' }));
    expect((await session.run(request('C'))).ok).toBe(true);
    expect(internal.ensureStarted).toHaveBeenCalledTimes(2);
  });
});

describe('configuración del laboratorio', () => {
  it('reutiliza la sesión solo mientras URL y token coinciden', () => {
    writeLabConfig(cfg);
    const first = getSession('local');
    expect(getSession('local')).toBe(first);
    writeLabConfig({ ...cfg, token: 'FAKE_NEW_TOKEN' });
    const changedToken = getSession('local');
    expect(changedToken).not.toBe(first);
    expect((first as JupyterSession).isDisposed).toBe(true);
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'atlas:session-reset', detail: 'local' }));
    writeLabConfig({ ...cfg, url: 'http://second.invalid' });
    expect(getSession('local')).not.toBe(changedToken);
  });

  it('olvidar la conexión cierra la sesión al actualizar el estado de la UI', () => {
    writeLabConfig(cfg);useRuntime.getState().setLab({ config: cfg });
    const session = getSession('local') as JupyterSession;
    writeLabConfig(null);useRuntime.getState().setLab({ config: null, state: 'disconnected' });
    expect(session.isDisposed).toBe(true);
    expect(() => getSession('local')).toThrow(LabUnavailableError);
  });

  it('recrea una sesión cerrada aunque la configuración siga igual', () => {
    writeLabConfig(cfg);
    const session = getSession('local') as JupyterSession;
    session.shutdown();
    expect(getSession('local')).not.toBe(session);
  });
});
