/** Modelo didáctico de eventos discretos. Una unidad es un paso virtual, no un segundo. */
export type Phase = 'compute' | 'queue' | 'service';
export type Worker = { phase: Phase; ready: number; evals: number; positions: number; version: number };
type Request = { worker: number; since: number };
type Service = { workers: number[]; started: number; finish: number };
export type State = {
  time: number; workers: Worker[]; queue: Request[]; service: Service | null; buffer: number[];
  version: number; trainSteps: number; samples: number; generated: number; episodes: number;
  completed: number; busy: number; waitingSum: number; dispatched: number;
};

export const THINK = 6;
export const DEADLINE = 3;
export const EVALS_PER_POSITION = 16;
export const POSITIONS_PER_EPISODE = 4;
export const CAPACITY = 128;

export function createState(workers: number): State {
  return {
    time: 0, workers: Array.from({ length: workers }, () => ({ phase: 'compute', ready: THINK, evals: 0, positions: 0, version: 0 })),
    queue: [], service: null, buffer: [], version: 0, trainSteps: 0, samples: 0,
    generated: 0, episodes: 0, completed: 0, busy: 0, waitingSum: 0, dispatched: 0,
  };
}

/** Orden por paso: devolver lote, poner peticiones en cola, despachar, entrenar y contar ocupación. */
export function tick(previous: State, maxBatch: number): State {
  const state: State = { ...previous, time: previous.time + 1,
    workers: previous.workers.map(w => ({ ...w })), queue: previous.queue.slice(), buffer: previous.buffer.slice(),
    service: previous.service ? { ...previous.service, workers: previous.service.workers.slice() } : null };
  const t = state.time;
  if (state.service && state.service.finish <= t) {
    for (const id of state.service.workers) {
      const worker = state.workers[id];
      state.completed++;
      worker.evals++;
      if (worker.evals === EVALS_PER_POSITION) {
        worker.evals = 0;
        worker.positions++;
        if (worker.positions === POSITIONS_PER_EPISODE) {
          for (let i = 0; i < POSITIONS_PER_EPISODE; i++) state.buffer.push(worker.version);
          state.generated += POSITIONS_PER_EPISODE;
          state.episodes++;
          if (state.buffer.length > CAPACITY) state.buffer.splice(0, state.buffer.length - CAPACITY);
          worker.positions = 0;
          worker.version = state.version;
        }
      }
      worker.phase = 'compute';
      worker.ready = t + THINK;
    }
    state.service = null;
  }
  state.workers.forEach((worker, id) => {
    if (worker.phase === 'compute' && worker.ready <= t) {
      worker.phase = 'queue';
      state.queue.push({ worker: id, since: t });
    }
  });
  if (!state.service && state.queue.length && (state.queue.length >= maxBatch || t - state.queue[0].since >= DEADLINE)) {
    const requests = state.queue.splice(0, maxBatch);
    state.waitingSum += requests.reduce((sum, request) => sum + t - request.since, 0);
    state.dispatched += requests.length;
    requests.forEach(request => { state.workers[request.worker].phase = 'service'; });
    state.service = { workers: requests.map(request => request.worker), started: t, finish: t + 2 + requests.length };
  }
  if (state.buffer.length > 0 && t % 4 === 0) {
    state.samples += 2;
    state.trainSteps++;
    if (state.trainSteps % 8 === 0) state.version++;
  }
  if (state.service) state.busy++;
  return state;
}

export function advance(state: State, maxBatch: number, steps: number): State {
  let next = state;
  for (let i = 0; i < steps; i++) next = tick(next, maxBatch);
  return next;
}
