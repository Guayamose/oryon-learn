import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Callout, Legend, RichText, rng, num, r2, useWidth } from '@/widgets/kit';

/*
  Interactivo 1 de m04-l03: la paradoja de Bertrand.
  Pregunta: ¿cuál es la probabilidad de que una cuerda «al azar» de un círculo sea más larga que el lado del triángulo
  equilátero inscrito? Tres recetas razonables para «elegir al azar» dan 1/3, 1/2 y 1/4. El usuario ve las cuerdas, sus
  puntos medios (donde cada receta pone su masa) y la frecuencia acumulada de cada método frente a su valor exacto.
  Una cuerda es larga si y solo si su punto medio está a distancia d < 1/2 del centro (longitud 2·sqrt(1 − d²) > sqrt 3).
*/

type Method = 'endpoints' | 'radius' | 'midpoint';

const METHODS: { id: Method; name: string; short: string; exact: number; exactTex: string; color: string; recipe: string }[] = [
  { id: 'endpoints', name: 'Dos puntos de la circunferencia', short: 'extremos', exact: 1 / 3, exactTex: '1/3', color: 'var(--viz-1)', recipe: 'Elige dos puntos uniformes en la circunferencia y únelos.' },
  { id: 'radius', name: 'Un punto de un radio', short: 'radio', exact: 1 / 2, exactTex: '1/2', color: 'var(--viz-2)', recipe: 'Elige un radio al azar y un punto uniforme sobre él; traza la cuerda perpendicular por ese punto.' },
  { id: 'midpoint', name: 'Punto medio en el disco', short: 'punto medio', exact: 1 / 4, exactTex: '1/4', color: 'var(--viz-7)', recipe: 'Elige un punto uniforme del disco y traza la cuerda que lo tiene por punto medio.' },
];

const NMAX = 3000;
const SHOWN = 160;

interface Chord {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
  d: number;
}

function fromMidpoint(phi: number, d: number): Chord {
  const mx = d * Math.cos(phi);
  const my = d * Math.sin(phi);
  const h = Math.sqrt(Math.max(0, 1 - d * d));
  return { x1: mx - h * Math.sin(phi), y1: my + h * Math.cos(phi), x2: mx + h * Math.sin(phi), y2: my - h * Math.cos(phi), mx, my, d };
}

function generate(method: Method, seed: number): Chord[] {
  const R = rng(seed * 7 + (method === 'endpoints' ? 1 : method === 'radius' ? 2 : 3));
  const out: Chord[] = [];
  for (let i = 0; i < NMAX; i++) {
    if (method === 'endpoints') {
      const a = 2 * Math.PI * R.uniform();
      const b = 2 * Math.PI * R.uniform();
      const x1 = Math.cos(a);
      const y1 = Math.sin(a);
      const x2 = Math.cos(b);
      const y2 = Math.sin(b);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      out.push({ x1, y1, x2, y2, mx, my, d: Math.hypot(mx, my) });
    } else if (method === 'radius') {
      out.push(fromMidpoint(2 * Math.PI * R.uniform(), R.uniform()));
    } else {
      out.push(fromMidpoint(2 * Math.PI * R.uniform(), Math.sqrt(R.uniform())));
    }
  }
  return out;
}

/** frecuencia acumulada de cuerdas largas (d < 1/2) tras 1, 2, ..., NMAX cuerdas */
function running(chords: Chord[]): Float64Array {
  const f = new Float64Array(NMAX);
  let c = 0;
  for (let i = 0; i < NMAX; i++) {
    if (chords[i].d < 0.5) c++;
    f[i] = c / (i + 1);
  }
  return f;
}

const LOG_NS: number[] = (() => {
  const s = new Set<number>();
  for (let e = 0; e <= Math.log10(NMAX) + 1e-9; e += 0.04) s.add(Math.min(NMAX, Math.round(10 ** e)));
  return [...s].sort((a, b) => a - b);
})();

export default function BertrandChords({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const labels: Record<Method, {name:string;short:string;recipe:string}> = {endpoints:{name:'Two circumference points',short:'endpoints',recipe:'Choose two uniform points on the circumference and join them.'},radius:{name:'A point on a radius',short:'radius',recipe:'Choose a random radius and a uniform point on it; draw the perpendicular chord through that point.'},midpoint:{name:'Midpoint in the disk',short:'midpoint',recipe:'Choose a uniform point in the disk and draw its chord.'}};
  const [method, setMethod] = useState<Method>('endpoints');
  const [view, setView] = useState<'chords' | 'mid'>('chords');
  const [logN, setLogN] = useState(2.5);
  const [critical, setCritical] = useState(true);
  const [seed, setSeed] = useState(1);
  const [ref, W] = useWidth<HTMLDivElement>(640, 280);

  const data = useMemo(() => {
    const all = METHODS.map((m) => generate(m.id, seed));
    return { chords: all, runs: all.map(running) };
  }, [seed]);

  const n = Math.min(NMAX, Math.max(1, Math.round(10 ** logN)));
  const mi = METHODS.findIndex((m) => m.id === method);
  const M = METHODS[mi];
  const chords = data.chords[mi];
  const narrow = W < 520;

  /* ----------------------------- círculo ----------------------------- */
  const S = 300;
  const C = S / 2;
  const Rad = 138;
  const P = (x: number, y: number): [number, number] => [r2(C + Rad * x), r2(C - Rad * y)];
  const first = Math.max(0, n - SHOWN);
  const shown = chords.slice(first, n);
  const tri = [90, 210, 330].map((deg) => P(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)));

  /* ----------------------------- gráfica ----------------------------- */
  const CW = Math.max(240, narrow ? W : Math.round(W * 0.5));
  const CH = narrow ? 210 : 250;
  const ML = 36;
  const MR = 40;
  const MT = 12;
  const MB = 34;
  const iw = CW - ML - MR;
  const ih = CH - MT - MB;
  const X = (k: number) => ML + (Math.log10(k) / Math.log10(NMAX)) * iw;
  const Y = (f: number) => MT + (1 - f) * ih;
  const line = (run: Float64Array) => LOG_NS.map((k, i) => `${i ? 'L' : 'M'}${r2(X(k))},${r2(Y(run[k - 1]))}`).join(' ');

  const fracs = METHODS.map((_, i) => data.runs[i][n - 1]);
  const nowLong = Math.round(fracs[mi] * n);

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Change method and view: the same question has three answers. Midpoint view shows where each recipe places mass.':'Cambia de método y de vista: la misma pregunta tiene tres respuestas. En la vista de puntos medios se ve dónde pone su masa cada receta.'}
      onReset={() => {
        setMethod('endpoints');
        setView('chords');
        setLogN(2.5);
        setCritical(true);
        setSeed(1);
      }}
      controls={
        <>
          <Segmented
            label={en?'Chord selection recipe':'Receta para elegir la cuerda'}
            value={method}
            onChange={setMethod}
            options={METHODS.map((m) => ({ value: m.id, label: en?labels[m.id].short:m.short }))}
          />
          <Segmented
            label={en?'View':'Vista'}
            value={view}
            onChange={setView}
            options={[
              { value: 'chords', label: en?'chords':'cuerdas' },
              { value: 'mid', label: en?'midpoints':'puntos medios' },
            ]}
          />
          <Slider label={en?'Number of chords $n$':'Número de cuerdas $n$'} value={logN} min={0} max={Math.log10(NMAX)} step={0.02} onChange={setLogN} format={() => String(n)} color={M.color} />
          <Toggle label={en?'Critical circle $d = 1/2$':'Círculo crítico $d = 1/2$'} checked={critical} onChange={setCritical} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en?'New sample':'Nueva muestra'}</Button>
        </>
      }
      readouts={
        <>
          {METHODS.map((m, i) => (
            <Readout
              key={m.id}
              label={`${en?labels[m.id].short:m.short}: ${en?'long-chord frequency':'frecuencia de cuerdas largas'}`}
              value={`${num(fracs[i], 3)}  (${en?'exact':'exacto'} ${m.exactTex})`}
              color={m.color}
              emphasis={m.id === method}
            />
          ))}
          <Callout tone="warn">
            <RichText text={en?'Same question, three answers: $1/3$, $1/2$ and $1/4$. “At random” has no meaning until a probability measure on chords is fixed.':'Misma pregunta, tres respuestas: $1/3$, $1/2$ y $1/4$. «Al azar» no significa nada hasta fijar la medida de probabilidad sobre las cuerdas.'} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.3rem 0.4rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>
          <strong style={{ color: M.color }}>{en?labels[M.id].name:M.name}.</strong> <RichText text={en?labels[M.id].recipe:M.recipe} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <svg viewBox={`0 0 ${S} ${S}`} style={{ width: '100%', maxWidth: 330, height: 'auto', display: 'block' }} role="img" aria-label={en?'Circle with chords or midpoints generated by the chosen method':'Círculo con las cuerdas o los puntos medios generados por el método elegido'}>
              <circle cx={C} cy={C} r={Rad} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.5} />
              <polygon points={tri.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
              {critical && <circle cx={C} cy={C} r={Rad / 2} fill={M.color} fillOpacity={0.07} stroke={M.color} strokeWidth={1.4} strokeDasharray="5 4" />}
              {view === 'chords'
                ? shown.map((c, i) => {
                    const long = c.d < 0.5;
                    const a = P(c.x1, c.y1);
                    const b = P(c.x2, c.y2);
                    return <line key={first + i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={long ? M.color : 'var(--ink-3)'} strokeWidth={long ? 1.3 : 1} strokeOpacity={long ? 0.5 : 0.32} />;
                  })
                : chords.slice(0, n).map((c, i) => {
                    const p = P(c.mx, c.my);
                    return <circle key={i} cx={p[0]} cy={p[1]} r={n > 800 ? 1.3 : 2} fill={c.d < 0.5 ? M.color : 'var(--ink-3)'} fillOpacity={n > 800 ? 0.45 : 0.7} />;
                  })}
              <circle cx={C} cy={C} r={2.2} fill="var(--ink)" />
              {critical && (
                <text x={C + 4} y={C - Rad / 2 + 15} fontSize={11} fill="var(--ink-2)" style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                  d = 1/2
                </text>
              )}
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <svg width={CW} height={CH} viewBox={`0 0 ${CW} ${CH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en?'Cumulative long-chord frequency against number of chords for the three methods':'Frecuencia acumulada de cuerdas largas frente al número de cuerdas, para los tres métodos'}>
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <g key={v}>
                  <line x1={ML} x2={ML + iw} y1={r2(Y(v))} y2={r2(Y(v))} stroke="var(--line)" />
                  <text x={ML - 6} y={r2(Y(v) + 3.5)} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
                    {num(v, 2)}
                  </text>
                </g>
              ))}
              {[1, 10, 100, 1000].map((k) => (
                <g key={k}>
                  <line x1={r2(X(k))} x2={r2(X(k))} y1={MT + ih} y2={MT + ih + 4} stroke="var(--ink-3)" />
                  <text x={r2(X(k))} y={MT + ih + 16} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)">
                    {k}
                  </text>
                </g>
              ))}
              <text x={ML + iw} y={CH - 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
                {en?'number of chords n (log scale)':'número de cuerdas n (escala log)'}
              </text>
              {METHODS.map((m, i) => (
                <g key={m.id} opacity={m.id === method ? 1 : 0.55}>
                  <line x1={ML} x2={ML + iw} y1={r2(Y(m.exact))} y2={r2(Y(m.exact))} stroke={m.color} strokeWidth={1.2} strokeDasharray="5 4" />
                  <text x={ML + iw + 4} y={r2(Y(m.exact) + 4)} fontSize={11} fontWeight={600} fill={m.color}>
                    {m.exactTex}
                  </text>
                  <path d={line(data.runs[i])} fill="none" stroke={m.color} strokeWidth={m.id === method ? 2.4 : 1.6} strokeLinejoin="round" />
                </g>
              ))}
              <line x1={r2(X(n))} x2={r2(X(n))} y1={MT} y2={MT + ih} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="2 3" />
              {METHODS.map((m, i) => (
                <circle key={m.id} cx={r2(X(n))} cy={r2(Y(fracs[i]))} r={m.id === method ? 4.5 : 3.2} fill={m.color} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
            </svg>
          </div>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: `${en?'long chord':'cuerda larga'} ($d < 1/2$): ${nowLong} ${en?'of':'de'} ${n}`, color: M.color, kind: 'line' },
              { label: en?'short chord':'cuerda corta', color: 'var(--ink-3)', kind: 'line' },
              { label: en?'inscribed triangle':'triángulo inscrito', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
