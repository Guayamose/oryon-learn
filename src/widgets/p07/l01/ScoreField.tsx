import { useMemo, useState, type MouseEvent } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { alpha, centers, exactScore, learnedScore, type Point } from './model';

type Mode = 'both' | 'exact' | 'learned';
type Background = 'error' | 'density';

const S = 64;                       // píxeles por unidad; el plano visible es [-3, 3]²
const sx = (x: number) => 240 + S * x;
const sy = (y: number) => 240 - S * y;
const arrowCoords = Array.from({ length: 11 }, (_, i) => -3 + i * .6);
const CELL = 1 / 6;                 // celdas del fondo: 36 × 36
const cellCoords = Array.from({ length: 36 }, (_, i) => -3 + CELL / 2 + i * CELL);
// 2 × 2 submuestras por celda: la discrepancia forma crestas finas sobre las fronteras entre modos,
// y muestrear solo el centro de cada celda las convierte en un damero (aliasing).
const SUB: Point[] = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([u, v]) => [u * CELL / 4, v * CELL / 4]);
const quad = Array.from({ length: 81 }, (_, i) => -4 + i * .1);

function density([x, y]: Point, t: number) {
  const a = alpha(t), v = 1 - a + .09 * a, root = Math.sqrt(a);
  let total = 0;
  for (const [u, z] of centers) total += Math.exp(-((x - root * u) ** 2 + (y - root * z) ** 2) / (2 * v));
  return total / (4 * 2 * Math.PI * v);
}
const gap = (p: Point, t: number) => {
  const e = exactScore(p, t), l = learnedScore(p, t);
  return Math.hypot(l[0] - e[0], l[1] - e[1]);
};

/**
 * Error RMS relativo del score aprendido, ponderado por p_t (cuadratura en [-4,4]²) y uniforme en [-3,3]²,
 * y RMS del score exacto bajo p_t, que sirve de escala común para flechas y fondo.
 */
function errors(t: number) {
  let num2 = 0, den2 = 0, mass = 0, unum = 0, uden = 0;
  for (const x of quad) for (const y of quad) {
    const p: Point = [x, y], e = exactScore(p, t), l = learnedScore(p, t), w = density(p, t);
    const d2 = (l[0] - e[0]) ** 2 + (l[1] - e[1]) ** 2, s2 = e[0] ** 2 + e[1] ** 2;
    num2 += w * d2; den2 += w * s2; mass += w;
    if (Math.abs(x) <= 3 + 1e-9 && Math.abs(y) <= 3 + 1e-9) { unum += d2; uden += s2; }
  }
  return { weighted: Math.sqrt(num2 / den2), uniform: Math.sqrt(unum / uden), scale: Math.sqrt(den2 / mass) };
}

export default function ScoreField({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [t, setT] = useState(.02);
  const [mode, setMode] = useState<Mode>('both');
  const [background, setBackground] = useState<Background>('error');
  const [probe, setProbe] = useState<Point>([1.2, .8]);

  const err = useMemo(() => errors(t), [t]);
  const scale = err.scale;
  const cells = useMemo(() => {
    const values = cellCoords.flatMap(x => cellCoords.map(y => {
      // RMS de la discrepancia (o media de la densidad) sobre las cuatro submuestras de la celda
      let acc = 0;
      for (const [u, v] of SUB) {
        const p: Point = [x + u, y + v];
        acc += background === 'error' ? gap(p, t) ** 2 : density(p, t);
      }
      return { x, y, v: background === 'error' ? Math.sqrt(acc / SUB.length) / scale : acc / SUB.length };
    }));
    const top = background === 'error' ? 1 : Math.max(...values.map(c => c.v));
    return values.map(c => ({ ...c, o: Math.min(1, c.v / top) }));
  }, [t, background, scale]);

  const a = alpha(t), root = Math.sqrt(a), sd = Math.sqrt(1 - a + .09 * a);
  const oracle = exactScore(probe, t), learned = learnedScore(probe, t);
  const local = Math.hypot(learned[0] - oracle[0], learned[1] - oracle[1]) / scale;

  function arrows(fn: (p: Point, t: number) => Point, color: string) {
    return arrowCoords.flatMap(x => arrowCoords.map(y => {
      const [dx, dy] = fn([x, y], t), norm = Math.hypot(dx, dy);
      // longitud monótona y saturada: igual criterio para los dos campos
      const length = .5 * norm / (norm + scale / 2);
      const ux = dx / Math.max(norm, 1e-12), uy = dy / Math.max(norm, 1e-12);
      const x1 = sx(x), y1 = sy(y), x2 = sx(x + ux * length), y2 = sy(y + uy * length);
      const hx = -ux, hy = uy, px = -hy, py = hx;   // dirección en pantalla (y invertida)
      const head = `${r2(x2)},${r2(y2)} ${r2(x2 + 6 * hx + 3.2 * px)},${r2(y2 + 6 * hy + 3.2 * py)} ${r2(x2 + 6 * hx - 3.2 * px)},${r2(y2 + 6 * hy - 3.2 * py)}`;
      return <g key={x + ':' + y}>
        <line x1={r2(x1)} y1={r2(y1)} x2={r2(x2)} y2={r2(y2)} stroke={color} strokeWidth="1.8" />
        <polygon points={head} fill={color} />
      </g>;
    }));
  }

  function pick(event: MouseEvent<SVGSVGElement>) {
    const svg = event.currentTarget, matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    const x = Math.max(-3, Math.min(3, (local.x - 240) / S)), y = Math.max(-3, Math.min(3, (240 - local.y) / S));
    setProbe([Math.round(x * 20) / 20, Math.round(y * 20) / 20]);
  }

  const fillColor = background === 'error' ? 'var(--viz-2)' : 'var(--ink-3)';
  return <Widget locale={locale} hint={en ? 'Click the plane to move the marked point. At low noise, the error is concentrated between modes, where there is almost no probability mass.' : 'Pulsa en el plano para mover el punto marcado. A ruido bajo, el error se concentra entre los modos, donde casi no hay masa.'}
    onReset={() => { setT(.02); setMode('both'); setBackground('error'); setProbe([1.2, .8]); }}
    controls={<>
      <Segmented label={en ? 'Field' : 'Campo'} value={mode} onChange={setMode} options={[
        { value: 'both', label: en ? 'Both' : 'Ambos' }, { value: 'exact', label: en ? 'Exact' : 'Exacto' }, { value: 'learned', label: en ? 'Learned' : 'Aprendido' }]} />
      <Segmented label={en ? 'Background' : 'Fondo'} value={background} onChange={setBackground} options={[
        { value: 'error', label: en ? 'Discrepancy' : 'Discrepancia' }, { value: 'density', label: en ? 'Density' : 'Densidad' }]} />
      <Slider label={en ? 'Time t' : 'Tiempo t'} min={.01} max={1} step={.01} value={t} onChange={setT} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label="a(t)" value={num(a, 3)} />
      <Readout label={en ? 'Relative error weighted by p_t' : 'Error relativo ponderado por p_t'} value={num(err.weighted, 3)} emphasis />
      <Readout label={en ? 'Uniform relative error on [−3, 3]²' : 'Error relativo uniforme en [−3, 3]²'} value={num(err.uniform, 3)} />
      <Readout label={(en ? 'Exact at (' : 'Exacto en (') + num(probe[0], 2) + ', ' + num(probe[1], 2) + ')'} value={'(' + num(oracle[0], 2) + ', ' + num(oracle[1], 2) + ')'} color="var(--viz-1)" />
      <Readout label={en ? 'Network at the same point' : 'Red en el mismo punto'} value={'(' + num(learned[0], 2) + ', ' + num(learned[1], 2) + ')'} color="var(--viz-5)" />
      <Readout label={en ? 'Local discrepancy / RMS' : 'Discrepancia local / RMS'} value={num(local, 2)} />
    </>}>
    <svg viewBox="0 0 480 480" role="img" aria-label={en ? 'Exact and learned score fields on the plane, with the background colored by discrepancy or density' : 'Campos de score exacto y aprendido sobre el plano, con el fondo coloreado por la discrepancia o por la densidad'}
      style={{ width: '100%', maxHeight: 480, cursor: 'crosshair', touchAction: 'manipulation' }} onClick={pick}>
      <g>
        {cells.map(c => <rect key={c.x + ':' + c.y} x={r2(sx(c.x - CELL / 2))} y={r2(sy(c.y + CELL / 2))} width={r2(S * CELL + .3)} height={r2(S * CELL + .3)}
          fill={fillColor} opacity={r2(.8 * c.o)} />)}
      </g>
      <rect x="48" y="48" width="384" height="384" fill="none" stroke="var(--line)" />
      <line x1="48" y1="240" x2="432" y2="240" stroke="var(--axis)" />
      <line x1="240" y1="48" x2="240" y2="432" stroke="var(--axis)" />
      {centers.map(([u, z], k) => <g key={k} fill="none" stroke="var(--ink-2)" strokeDasharray="4 4">
        <circle cx={r2(sx(root * u))} cy={r2(sy(root * z))} r={r2(Math.min(S * sd, 400))} />
      </g>)}
      {mode !== 'learned' && arrows(exactScore, 'var(--viz-1)')}
      {mode !== 'exact' && arrows(learnedScore, 'var(--viz-5)')}
      <circle cx={r2(sx(probe[0]))} cy={r2(sy(probe[1]))} r="6" fill="none" stroke="var(--ink)" strokeWidth="2" />
      <text x="48" y="452" fill="var(--ink-2)" fontSize="14" textAnchor="middle">−3</text>
      <text x="432" y="452" fill="var(--ink-2)" fontSize="14" textAnchor="middle">3</text>
      <text x="30" y="436" fill="var(--ink-2)" fontSize="14" textAnchor="middle">−3</text>
      <text x="30" y="54" fill="var(--ink-2)" fontSize="14" textAnchor="middle">3</text>
      <text x="446" y="236" fill="var(--ink-2)" fontSize="14">x₁</text>
      <text x="246" y="40" fill="var(--ink-2)" fontSize="14">x₂</text>
    </svg>
    <Legend items={[
      { label: en ? 'Exact score' : 'Score exacto', color: 'var(--viz-1)', kind: 'arrow' },
      { label: en ? 'Network score' : 'Score de la red', color: 'var(--viz-5)', kind: 'arrow' },
      { label: background === 'error' ? (en ? 'Discrepancy |s_θ − s| (clipped at the RMS of s)' : 'Discrepancia |s_θ − s| (saturada en el RMS de s)') : (en ? 'Density p_t' : 'Densidad p_t'), color: fillColor, kind: 'area' },
      { label: en ? 'Components: one-standard-deviation circle' : 'Componentes: círculo de una desviación', color: 'var(--ink-2)', kind: 'dash' },
    ]} />
  </Widget>;
}
