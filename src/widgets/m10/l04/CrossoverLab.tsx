import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, Callout, RichText, useNarrow, r2, pct, rng, VIZ } from '@/widgets/kit';
import { shuffled, edgeKey } from './lib';

/*
  Interactivo 4 de m10-l04: cruzar dos recorridos.
  Pregunta: ¿qué le pasa a un recorrido (una permutación) cuando lo cruzas como si fuera una cadena de bits?
  El lector elige el operador (un punto o cruce por orden, OX) y los puntos de corte. Ve los dos padres, el hijo
  como secuencia (ciudades repetidas y ciudades que faltan resaltadas) y el hijo dibujado como recorrido. Las lecturas
  dan, sobre 2000 pares de padres aleatorios, la fracción de hijos que son recorridos válidos y la fracción de aristas
  del hijo heredadas de algún padre: un buen cruce produce hijos válidos que conservan lo que tenían los padres.
*/

const N = 12;
const POS = Array.from({ length: N }, (_, k) => {
  const a = (2 * Math.PI * k) / N - Math.PI / 2;
  return [0.5 + 0.42 * Math.cos(a), 0.5 + 0.42 * Math.sin(a)] as [number, number];
});

type Op = 'one' | 'ox';

function cross(op: Op, p1: number[], p2: number[], i: number, j: number): number[] {
  if (op === 'one') return [...p1.slice(0, i), ...p2.slice(i)];
  const n = p1.length;
  const child: number[] = new Array(n).fill(-1);
  for (let k = i; k <= j; k++) child[k] = p1[k];
  const used = new Set(p1.slice(i, j + 1));
  let k = (j + 1) % n;
  for (let s = 0; s < n; s++) {
    const c = p2[(j + 1 + s) % n];
    if (!used.has(c)) {
      child[k] = c;
      k = (k + 1) % n;
    }
  }
  return child;
}

function inheritedFrac(child: number[], p1: number[], p2: number[]) {
  const edges = (t: number[]) => new Set(t.map((c, k) => edgeKey(c, t[(k + 1) % t.length])));
  const e1 = edges(p1);
  const e2 = edges(p2);
  const ec = child.map((c, k) => edgeKey(c, child[(k + 1) % child.length]));
  return ec.filter((e) => e1.has(e) || e2.has(e)).length / ec.length;
}

function stats(op: Op) {
  const r = rng(5);
  let valid = 0;
  let inh = 0;
  const T = 2000;
  for (let s = 0; s < T; s++) {
    const p1 = shuffled(N, r);
    const p2 = shuffled(N, r);
    let i: number;
    let j: number;
    if (op === 'one') {
      // corte uniforme en 1..N − 1: prefijo de P1 de longitud i y sufijo de P2
      i = 1 + Math.floor(r.uniform() * (N - 1));
      j = N - 1;
    } else {
      i = Math.floor(r.uniform() * N);
      j = Math.floor(r.uniform() * N);
      if (i > j) [i, j] = [j, i];
    }
    const c = cross(op, p1, p2, i, j);
    const ok = new Set(c).size === N;
    if (ok) {
      valid++;
      inh += inheritedFrac(c, p1, p2);
    }
  }
  return { valid: valid / T, inherit: valid ? inh / valid : NaN };
}

/** Línea base: fracción de aristas de un recorrido al azar que ya están en alguno de dos padres al azar. */
function chanceInherit() {
  const r = rng(9);
  let inh = 0;
  const T = 2000;
  for (let s = 0; s < T; s++) inh += inheritedFrac(shuffled(N, r), shuffled(N, r), shuffled(N, r));
  return inh / T;
}

function TourSvg({ t, color, bad, locale = 'es' }: { t: number[]; color: string; bad?: Set<number>; locale?: 'es' | 'en' }) {
  const S = 150;
  return (
    <svg width="100%" viewBox={`0 0 ${S} ${S}`} style={{ display: 'block', maxWidth: 170, margin: '0 auto' }} role="img" aria-label={locale === 'en' ? 'tour' : 'recorrido'}>
      {t.map((c, k) => {
        const a = POS[c];
        const b = POS[t[(k + 1) % t.length]];
        return <line key={k} x1={r2(a[0] * S)} y1={r2(a[1] * S)} x2={r2(b[0] * S)} y2={r2(b[1] * S)} stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.85} />;
      })}
      {POS.map((p, k) => (
        <g key={k}>
          <circle cx={r2(p[0] * S)} cy={r2(p[1] * S)} r={8} fill={bad?.has(k) ? VIZ(8) : 'var(--viz-surface)'} stroke="var(--ink-2)" strokeWidth={1.2} />
          <text x={r2(p[0] * S)} y={r2(p[1] * S + 3.5)} textAnchor="middle" style={{ font: '600 9.5px var(--font-sans)', fill: bad?.has(k) ? 'var(--viz-surface)' : 'var(--ink)' }}>
            {k}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Seq({ t, hl, color, label }: { t: number[]; hl: (k: number) => string | null; color: string; label: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>{label}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${t.length}, minmax(0, 1fr))`, gap: 2 }}>
        {t.map((c, k) => {
          const bg = hl(k);
          return (
            <div key={k} style={{ textAlign: 'center', font: '600 0.78rem var(--font-mono, monospace)', padding: '3px 0', borderRadius: 3, background: bg ?? 'var(--viz-surface)', color: bg ? 'var(--viz-surface)' : 'var(--ink)', outline: `1px solid ${color}`, minWidth: 0 }}>
              {c}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CrossoverLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [op, setOp] = useState<Op>('one');
  const [seed, setSeed] = useState(2);
  const [i, setI] = useState(4);
  const [j, setJ] = useState(8);
  const narrow = useNarrow();

  const [p1, p2] = useMemo(() => {
    const r = rng(seed);
    return [shuffled(N, r), shuffled(N, r)];
  }, [seed]);
  const lo = op === 'one' ? Math.max(1, i) : Math.min(i, j);
  const hi = op === 'one' ? N - 1 : Math.max(i, j);
  const child = cross(op, p1, p2, lo, hi);
  const counts = new Map<number, number>();
  child.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1));
  const dup = new Set([...counts.entries()].filter(([, v]) => v > 1).map(([c]) => c));
  const missing = new Set(Array.from({ length: N }, (_, k) => k).filter((c) => !counts.has(c)));
  const valid = dup.size === 0;
  const st = useMemo(() => ({ one: stats('one'), ox: stats('ox'), chance: chanceInherit() }), []);
  const fromP1 = (k: number) => (op === 'one' ? k < lo : k >= lo && k <= hi);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setOp('one');
        setSeed(2);
        setI(4);
        setJ(8);
      }}
      hint={en ? 'Change the operator and cuts. Red cells in the child are repeated cities; red cities on the wheel are missing.' : 'Cambia el operador y los cortes. Las casillas rojas del hijo son ciudades repetidas; las de la rueda, ciudades que faltan.'}
      controls={
        <>
          <Segmented label={en ? 'Crossover' : 'Cruce'} value={op} onChange={setOp} options={[{ value: 'one', label: en ? 'One point' : 'Un punto' }, { value: 'ox', label: en ? 'Order (OX)' : 'Por orden (OX)' }]} />
          <Slider label={op === 'one' ? (en ? 'Cut point' : 'Punto de corte') : (en ? 'Start of P1 segment' : 'Inicio del tramo de P1')} value={i} min={op === 'one' ? 1 : 0} max={N - 1} step={1} onChange={setI} format={(v) => String(v)} />
          {op === 'ox' && <Slider label={en ? 'End of P1 segment' : 'Fin del tramo de P1'} value={j} min={0} max={N - 1} step={1} onChange={setJ} format={(v) => String(v)} />}
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other parents' : 'Otros padres'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'This child' : 'Este hijo'} value={valid ? (en ? 'valid' : 'válido') : (en ? 'not a tour' : 'no es recorrido')} emphasis />
          <Readout label={en ? 'Repeated / missing cities' : 'Ciudades repetidas / ausentes'} value={`${dup.size} / ${missing.size}`} />
          <Readout label={en ? 'Valid children in 2000 crossovers: one point' : 'Hijos válidos en 2000 cruces: un punto'} value={pct(st.one.valid, 1)} />
          <Readout label={en ? 'Valid children in 2000 crossovers: OX' : 'Hijos válidos en 2000 cruces: OX'} value={pct(st.ox.valid, 1)} />
          <Readout label={en ? 'Child edges present in a parent: OX' : 'Aristas del hijo presentes en algún padre: OX'} value={pct(st.ox.inherit, 0)} />
          <Readout label={en ? 'Same for a random tour' : 'Lo mismo para un recorrido al azar'} value={pct(st.chance, 0)} />
          <Callout tone={valid ? 'good' : 'warn'}>
            <RichText
              text={
                op === 'one'
                  ? (en ? 'One-point crossover joins the beginning of P1 to the end of P2: the result is rarely a permutation. Repairing it afterward destroys precisely what was meant to be inherited.' : 'Un punto pega el principio de P1 con el final de P2: casi nunca sale una permutación. Repararlo a posteriori destruye justo lo que se quería heredar.')
                  : (en ? 'OX copies a P1 segment and fills in missing cities in P2 order: the child is always valid and keeps the segment and many adjacencies.' : 'OX copia un tramo de P1 tal cual y rellena con las ciudades que faltan en el orden en que aparecen en P2: el hijo siempre es válido y conserva el tramo y buena parte de las adyacencias.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 8 }}>
        <Seq t={p1} label={en ? 'Parent P1' : 'Padre P1'} color={VIZ(1)} hl={(k) => (fromP1(k) ? VIZ(1) : null)} />
        <Seq t={p2} label={en ? 'Parent P2' : 'Padre P2'} color={VIZ(2)} hl={() => null} />
        <Seq t={child} label={en ? 'Child' : 'Hijo'} color="var(--ink-3)" hl={(k) => (dup.has(child[k]) ? VIZ(8) : fromP1(k) ? VIZ(1) : null)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: narrow ? 4 : 12, marginTop: 10 }}>
        <div style={{ minWidth: 0, textAlign: 'center', font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>
          P1
          <TourSvg locale={locale} t={p1} color={VIZ(1)} />
        </div>
        <div style={{ minWidth: 0, textAlign: 'center', font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>
          P2
          <TourSvg locale={locale} t={p2} color={VIZ(2)} />
        </div>
        <div style={{ minWidth: 0, textAlign: 'center', font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>
          {en ? 'Child' : 'Hijo'}
          <TourSvg locale={locale} t={child} color="var(--ink-2)" bad={missing} />
        </div>
      </div>
      <div style={{ marginTop: 6 }}>
        <Legend
          items={[
            { label: en ? 'positions copied from P1' : 'posiciones copiadas de P1', color: VIZ(1), kind: 'area' },
            { label: en ? 'repeated city in child / missing on wheel' : 'ciudad repetida en el hijo / ausente en la rueda', color: VIZ(8), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
