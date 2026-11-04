import digits from './digits.json';
import { rng } from '../../kit/math';
import { batchGradients, createModel, createVelocity, forward, update } from './liveModel';

type Request = { type: 'start' | 'pause' | 'reset' | 'test' } | { type: 'rate'; value: number };
const pixels = new Float64Array(digits.images.length);
for (let i = 0; i < pixels.length; i++) pixels[i] = '0123456789ABCDEFG'.indexOf(digits.images[i]) / 16;
const images = Array.from({ length: digits.labels.length }, (_, i) => pixels.subarray(i * 64, (i + 1) * 64));
const labels = Array.from(digits.labels, Number);
let model = createModel(), velocity = createVelocity(), random = rng(16007), rate = 0.03, running = false;
let order: number[] = [], offset = 0, epoch = 0, steps = 0, loopId = 0;
let history: { epoch: number; trainLoss: number; validLoss: number; trainAccuracy: number; validAccuracy: number }[] = [];
let lastTest: { loss: number; accuracy: number } | null = null;

function metrics(ids: number[]) {
  let loss = 0, correct = 0; const confusion = Array.from({ length: 10 }, () => Array(10).fill(0) as number[]);
  for (const id of ids) {
    const result = forward(model, images[id]), target = labels[id];
    loss += result.logsumexp - result.logits[target];
    let predicted = 0;
    for (let k = 1; k < 10; k++) if (result.logits[k] > result.logits[predicted]) predicted = k;
    if (predicted === target) correct++;
    confusion[target][predicted]++;
  }
  return { loss: loss / ids.length, accuracy: correct / ids.length, confusion };
}
function shuffle() {
  order = [...digits.train];
  for (let i = order.length - 1; i > 0; i--) { const j = random.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  offset = 0;
}
function snapshot(record = false) {
  const train = metrics(digits.train), valid = metrics(digits.valid);
  if (!Number.isFinite(train.loss) || !Number.isFinite(valid.loss)) { running = false; postMessage({ type: 'error', message: 'La pérdida dejó de ser finita. Restablece y reduce la tasa.' }); return; }
  if (record) history.push({ epoch, trainLoss: train.loss, validLoss: valid.loss, trainAccuracy: train.accuracy, validAccuracy: valid.accuracy });
  postMessage({ type: 'state', running, epoch, steps, rate, filters: Array.from(model.conv), history, validAccuracy: valid.accuracy, confusion: valid.confusion, lastTest });
}
function step(id: number) {
  if (!running || id !== loopId) return;
  for (let b = 0; b < 4 && offset < order.length; b++) {
    const ids = order.slice(offset, offset + 16); offset += ids.length;
    const result = batchGradients(model, ids.map(i => images[i]), ids.map(i => labels[i]));
    update(model, result.gradients, velocity, rate); steps++; lastTest = null;
  }
  const complete = offset >= order.length;
  if (complete) { epoch++; lastTest = null; if (epoch >= 100) running = false; snapshot(true); if (running) shuffle(); }
  if (running && id === loopId) setTimeout(() => step(id), complete ? 150 : 0);
}
self.onmessage = (event: MessageEvent<Request>) => {
  const message = event.data;
  if (message.type === 'reset') {
    running = false; loopId++; model = createModel(); velocity = createVelocity(); random = rng(16007);
    offset = 0; epoch = 0; steps = 0; lastTest = null; history = []; shuffle(); snapshot(true);
  } else if (message.type === 'rate') rate = message.value;
  else if (message.type === 'start' && !running && epoch < 100) { running = true; lastTest = null; const id = ++loopId; snapshot(); setTimeout(() => step(id), 0); }
  else if (message.type === 'pause') { running = false; loopId++; snapshot(); }
  else if (message.type === 'test') { const test = metrics(digits.test); lastTest = { loss: test.loss, accuracy: test.accuracy }; snapshot(); }
};
shuffle(); snapshot(true);
