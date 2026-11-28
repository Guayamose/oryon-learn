import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, useWidth, r2, num } from '@/widgets/kit';
import { makeKeys, buildRMI, rmiLookup, lowerBound, type KeyDist } from './lib';

/*
  Interactivo 3 de m08-l33: un índice aprendido.
  Pregunta: ¿se puede sustituir la búsqueda binaria por una predicción de la posición?
  Las claves ordenadas, dibujadas como (clave, posición), son la función de distribución empírica escalada por n.
  Un índice de dos niveles (RMI) la aproxima: un modelo lineal raíz elige una de S hojas y cada hoja es una recta con
  su error máximo registrado al construirla. Buscar una clave es predecir su posición y corregir con una búsqueda
  binaria dentro de la ventana [pred − errLo, pred + errHi], que siempre contiene la respuesta. Las dos tiras inferiores
  comparan las posiciones sondeadas con la búsqueda binaria sobre todo el array. Todo se calcula en vivo.
*/

const N_KEYS = 400;
const C_KEY = 'var(--ink-3)';
const C_LEAF = ['var(--viz-2)', 'var(--viz-3)'];
const C_Q = 'var(--viz-5)';
const C_BIN = 'var(--viz-8)';
const C_LRN = 'var(--viz-1)';
const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' as const };

export default function LearnedIndexCdf({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dist, setDist] = useState<KeyDist>('grupos');
  const [S, setS] = useState(8);
  const [qi, setQi] = useState(250);
  const [ref, W] = useWidth<HTMLDivElement>(600, 280);

  const keys = useMemo(() => makeKeys(dist, N_KEYS), [dist]);
  const n = keys.length;
  const rmi = useMemo(() => buildRMI(keys, S), [keys, S]);
  const q = Math.min(qi, n - 1);
  const key = keys[q];
  const look = rmiLookup(rmi, keys, key);
  const bin = lowerBound(keys, key, 0, n);

  const stats = useMemo(() => {
    let sl = 0;
    let sb = 0;
    let maxW = 0;
    for (const k of keys) {
      const l = rmiLookup(rmi, keys, k);
      sl += l.probes.length;
      sb += lowerBound(keys, k, 0, keys.length).probes.length;
      maxW = Math.max(maxW, l.hi - l.lo);
    }
    const empty = rmi.leaves.filter((L) => L.count === 0).length;
    const biggest = Math.max(...rmi.leaves.map((L) => L.count));
    return { learned: sl / keys.length, binary: sb / keys.length, maxW, empty, biggest };
  }, [keys, rmi]);

  // ---------- geometría ----------
  const mL = 40;
  const mR = 12;
  const iw = W - mL - mR;
  const h1 = W < 420 ? 220 : 280;
  const top1 = 18;
  const xs = (k: number) => mL + (k / 1e6) * iw;
  const ys = (p: number) => top1 + h1 - (p / n) * h1;
  const stripTop = top1 + h1 + 44;
  const stripH = 16;
  const strip2 = stripTop + 50;
  const H = strip2 + stripH + 30;
  const xp = (p: number) => mL + (p / n) * iw;

  const leafColor = (j: number) => C_LEAF[j % 2];

  const status = (() => {
    if (stats.maxW > n / 4)
      return { tone: 'warn' as const, text: en ? `One leaf receives ${stats.biggest} of the ${n} keys and its window reaches ${stats.maxW} positions: the linear root distributes keys poorly when the distribution is highly concentrated. Searches remain correct, but lose speed.` : `Alguna hoja recibe ${stats.biggest} de las ${n} claves y su ventana llega a ${stats.maxW} posiciones: la raíz lineal reparte mal cuando la distribución está muy concentrada. Las búsquedas siguen siendo correctas; lo que se pierde es velocidad.` };
    if (stats.learned < stats.binary / 2)
      return { tone: 'good' as const, text: en ? `With ${S} leaves, bounded search averages ${num(stats.learned, 2)} comparisons versus ${num(stats.binary, 2)} for binary search: the model has learned the shape of the distribution.` : `Con ${S} hojas, la búsqueda acotada hace ${num(stats.learned, 2)} comparaciones de media frente a ${num(stats.binary, 2)} de la binaria: el modelo ha aprendido la forma de la distribución.` };
    return { tone: 'info' as const, text: en ? `An average of ${num(stats.learned, 2)} comparisons versus ${num(stats.binary, 2)}. Increase the number of leaves so each line approximates a shorter segment of the curve.` : `Media de ${num(stats.learned, 2)} comparaciones frente a ${num(stats.binary, 2)}. Sube el número de hojas para que cada recta aproxime un trozo más corto de la curva.` };
  })();

  const strip = (top: number, probes: number[], color: string, lo: number, hi: number, label: string) => (
    <g>
      <text x={mL} y={r2(top - 7)} style={{ ...txt, fontWeight: 600, fill: color }}>
        {label}
      </text>
      <rect x={mL} y={top} width={r2(iw)} height={stripH} fill="var(--viz-grid)" opacity={0.6} rx={2} />
      <rect x={r2(xp(lo))} y={top} width={r2(Math.max(2, xp(hi) - xp(lo)))} height={stripH} fill={color} opacity={0.22} rx={2} />
      {probes.map((p, i) => (
        <line key={i} x1={r2(xp(p + 0.5))} x2={r2(xp(p + 0.5))} y1={top - 2} y2={top + stripH + 2} stroke={color} strokeWidth={1.6} />
      ))}
      <line x1={r2(xp(q + 0.5))} x2={r2(xp(q + 0.5))} y1={top - 4} y2={top + stripH + 4} stroke={C_Q} strokeWidth={2.4} />
      <text x={r2(W - mR)} y={r2(top + stripH + 13)} textAnchor="end" style={{ ...txt, fill: color }}>
        {probes.length} {en ? 'comparisons' : 'comparaciones'}
      </text>
    </g>
  );

  return (
    <Widget
      onReset={() => {
        setDist('grupos');
        setS(8);
        setQi(250);
      }}
      hint={en ? "Move the search key and watch the two strips: the learned index window is much narrower than the array. Then change the distribution and number of leaves." : "Mueve la clave buscada y mira las dos tiras: la ventana del índice aprendido es mucho más estrecha que el array. Después cambia la distribución y el número de hojas."}
      controls={
        <>
          <Segmented label={en ? "Key distribution" : "Distribución de las claves"} value={dist} options={[{ value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' }, { value: 'grupos', label: en ? 'Clusters' : 'Grupos' }, { value: 'lognormal', label: 'Lognormal' }]} onChange={setDist} />
          <Slider label={en ? "Model leaves $S$" : "Hojas del modelo $S$"} value={S} min={1} max={32} step={1} onChange={setS} format={(v) => String(v)} color={C_LRN} />
          <Slider label={en ? "Search key (position)" : "Clave buscada (posición)"} value={q} min={0} max={n - 1} step={1} onChange={setQi} format={(v) => String(v)} color={C_Q} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Predicted / actual position" : "Posición predicha / real"} value={`${look.pred} / ${q}`} color={C_Q} />
          <Readout label={en ? "Search window" : "Ventana de búsqueda"} value={`[${look.lo}, ${look.hi})`} />
          <Readout label={en ? "Mean comparisons, learned" : "Comparaciones medias, aprendido"} value={num(stats.learned, 2)} color={C_LRN} emphasis />
          <Readout label={en ? "Mean comparisons, binary" : "Comparaciones medias, binaria"} value={num(stats.binary, 2)} color={C_BIN} />
          <Readout label={en ? "Maximum window" : "Ventana máxima"} value={String(stats.maxW)} />
          <Readout label={en ? "Model parameters" : "Parámetros del modelo"} value={`${2 + 4 * S} ${en ? 'numbers' : 'números'}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Sorted keys versus position, leaf linear models with error bands, and probed positions for each search" : "Claves ordenadas frente a su posición, modelos lineales por hoja con su banda de error y posiciones sondeadas por cada búsqueda"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mL} y={10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'position = n · F(key)' : 'posición = n · F(clave)'}
          </text>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={mL} x2={W - mR} y1={r2(ys(f * n))} y2={r2(ys(f * n))} stroke="var(--viz-grid)" />
              <text x={mL - 5} y={r2(ys(f * n) + 3.5)} textAnchor="end" style={txt}>
                {Math.round(f * n)}
              </text>
            </g>
          ))}
          <text x={r2(W - mR)} y={r2(top1 + h1 + 14)} textAnchor="end" style={txt}>
            {en ? 'key →' : 'clave →'}
          </text>
          {/* bandas de error y rectas de cada hoja */}
          {rmi.leaves.map((L, j) => {
            if (!L.count) return null;
            const a = L.kmin;
            const b = L.kmax === L.kmin ? L.kmin + 1 : L.kmax;
            const f = (k: number) => L.a * k + L.b;
            const band = `M ${r2(xs(a))} ${r2(ys(f(a) + L.errHi))} L ${r2(xs(b))} ${r2(ys(f(b) + L.errHi))} L ${r2(xs(b))} ${r2(ys(f(b) - L.errLo))} L ${r2(xs(a))} ${r2(ys(f(a) - L.errLo))} Z`;
            return (
              <g key={j}>
                <path d={band} fill={leafColor(j)} opacity={j === look.leaf ? 0.28 : 0.13} />
                <line x1={r2(xs(a))} y1={r2(ys(f(a)))} x2={r2(xs(b))} y2={r2(ys(f(b)))} stroke={leafColor(j)} strokeWidth={j === look.leaf ? 2.6 : 1.8} />
              </g>
            );
          })}
          {keys.map((k, i) => (
            <circle key={i} cx={r2(xs(k))} cy={r2(ys(i))} r={1.6} fill={C_KEY} />
          ))}
          {/* consulta */}
          <line x1={r2(xs(key))} x2={r2(xs(key))} y1={top1} y2={top1 + h1} stroke={C_Q} strokeDasharray="3 3" />
          <line x1={r2(xs(key) - 7)} x2={r2(xs(key) + 7)} y1={r2(ys(look.lo))} y2={r2(ys(look.lo))} stroke={C_LRN} strokeWidth={2} />
          <line x1={r2(xs(key) - 7)} x2={r2(xs(key) + 7)} y1={r2(ys(look.hi))} y2={r2(ys(look.hi))} stroke={C_LRN} strokeWidth={2} />
          <circle cx={r2(xs(key))} cy={r2(ys(look.pred))} r={4.5} fill="var(--viz-surface)" stroke={C_LRN} strokeWidth={2} />
          <circle cx={r2(xs(key))} cy={r2(ys(q))} r={4} fill={C_Q} />

          {strip(stripTop, bin.probes, C_BIN, 0, n, en ? 'Binary search over the entire array' : 'Búsqueda binaria en todo el array')}
          {strip(strip2, look.probes, C_LRN, look.lo, look.hi, en ? 'Search inside the model window' : 'Búsqueda dentro de la ventana del modelo')}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'keys (position versus value)' : 'claves (posición frente a valor)', color: C_KEY, kind: 'dot' },
              { label: en ? 'leaf lines and their error bands' : 'rectas de las hojas y su banda de error', color: C_LEAF[0], kind: 'area' },
              { label: en ? 'search key' : 'clave buscada', color: C_Q, kind: 'dot' },
              { label: en ? 'predicted position and window' : 'posición predicha y ventana', color: C_LRN, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
