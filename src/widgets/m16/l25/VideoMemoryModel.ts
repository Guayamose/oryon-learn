export type Point = { x: number; y: number };
export type Observation = Point & { frame: number };
export type Status = 'prompt' | 'observada' | 'oculta' | 'sin-asociar' | 'caducada';
export type Snapshot = {
  frame: number;
  truth: Point;
  hidden: boolean;
  prediction: Point | null;
  distance: number | null;
  status: Status;
  memory: Observation[];
};

export const FINAL_FRAME = 15;
export const OBJECT_HALF = 4;
export const OCCLUDER = { x1: 42, x2: 58, y1: 10, y2: 58 };

function position(frame: number, jump: number): Point {
  return { x: 12 + 5 * frame, y: 32 + (frame >= 10 ? jump : 0) };
}

function intersects(point: Point): boolean {
  return point.x + OBJECT_HALF > OCCLUDER.x1 && point.x - OBJECT_HALF < OCCLUDER.x2 &&
    point.y + OBJECT_HALF > OCCLUDER.y1 && point.y - OBJECT_HALF < OCCLUDER.y2;
}

// Juguete causal: observaciones perfectas cuando la asociación tiene éxito.
export function simulateVideoMemory(useMemory: boolean, useOccluder: boolean, jump: number, gate: number, horizon: number): Snapshot[] {
  let observations: Observation[] = [{ ...position(0, jump), frame: 0 }];
  const result: Snapshot[] = [{ frame: 0, truth: position(0, jump), hidden: false, prediction: null, distance: null, status: 'prompt', memory: observations.slice() }];
  for (let frame = 1; frame <= FINAL_FRAME; frame++) {
    const truth = position(frame, jump), hidden = useOccluder && intersects(truth);
    const last = observations[observations.length - 1];
    const previous = observations[observations.length - 2];
    const elapsed = frame - last.frame;
    const valid = !useMemory || elapsed <= horizon;
    let prediction: Point | null = null;
    if (valid) {
      const vx = useMemory && previous ? (last.x - previous.x) / (last.frame - previous.frame) : 0;
      const vy = useMemory && previous ? (last.y - previous.y) / (last.frame - previous.frame) : 0;
      prediction = { x: last.x + elapsed * vx, y: last.y + elapsed * vy };
    }
    const distance = prediction && !hidden ? Math.hypot(prediction.x - truth.x, prediction.y - truth.y) : null;
    let status: Status = !valid ? 'caducada' : hidden ? 'oculta' : distance !== null && distance <= gate ? 'observada' : 'sin-asociar';
    if (status === 'observada') observations = [...observations, { ...truth, frame }].slice(-2);
    if (!useMemory) observations = observations.slice(-1);
    result.push({ frame, truth, hidden, prediction, distance, status, memory: observations.map(item => ({ ...item })) });
  }
  return result;
}
