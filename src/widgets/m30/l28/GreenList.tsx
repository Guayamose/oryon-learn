import GreenListEnglish from './GreenList.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, LineChart, rng, num } from '@/widgets/kit';
import { isGreen, normalTail, zScore } from './lib';
import data from './wm-data.json';

type Seq = { gamma: number; delta: number; ids: number[]; s: string[]; altIds: number[]; altS: string[]; nll: number; G: number; z: number };
const SEQS = data.seqs as unknown as Record<string, Seq>;
const GAMMAS = [0.1, 0.25, 0.5, 0.75];
const DELTAS = [0, 1, 2, 4];
const THRESH = 4;
const EPS_GRID = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1];
const U = (() => {
  const r = rng(3);
  return Array.from({ length: 8 * 120 }, () => r.uniform());
})();

const keyOf = (g: number, d: number) => (d === 0 ? 'plain' : `g${g}_d${d}`);

/** z y verdes de la secuencia con los tokens de `edited` sustituidos por los del reescritor. */
function evaluate(seq: Seq, gamma: number, n: number, edited: (i: number) => boolean) {
  const t = seq.ids.slice(0, n).map((id, i) => (edited(i) ? seq.altIds[i] : id));
  const status: boolean[] = [false];
  let green = 0;
  for (let i = 1; i < n; i++) {
    const g = isGreen(t[i - 1], t[i], gamma);
    status.push(g);
    if (g) green++;
  }
  const T = n - 1;
  return { tokens: t, status, green, T, z: zScore(green, T, gamma) };
}

/**
 * Texto de Pythia-70m generado con la marca de lista verde (clave y hash de la celda del laboratorio) y reescrito
 * en parte por Pythia-14m sin marca. El detector recalcula los colores y el z con el texto que ves.
 */
function GreenListSpanish() {
  const [gi, setGi] = useState(1);
  const [di, setDi] = useState(2);
  const [len, setLen] = useState(100);
  const [eps, setEps] = useState(0);
  const [manual, setManual] = useState<Set<number>>(new Set());
  const gamma = GAMMAS[gi];
  const delta = DELTAS[di];
  const seq = SEQS[keyOf(gamma, delta)];
  const n = len + 1;

  const edit = (i: number) => manual.has(i) || U[(i * 7 + 3) % U.length] < eps;
  const view = useMemo(() => evaluate(seq, gamma, n, edit), [seq, gamma, n, eps, manual]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = normalTail(view.z);

  // z medio frente a la fracción reescrita, para los tres valores de delta y el gamma elegido
  const curves = useMemo(() => {
    return [1, 2, 4].map((d) => {
      const s = SEQS[keyOf(gamma, d)];
      const pts = EPS_GRID.map((e) => {
        let acc = 0;
        const reps = 8;
        for (let r = 0; r < reps; r++) acc += evaluate(s, gamma, n, (i) => U[(r * 120 + i) % U.length] < e).z;
        return [e, acc / reps] as [number, number];
      });
      return { d, pts };
    });
  }, [gamma, n]);
  const cross = (pts: [number, number][]) => pts.find((q) => q[1] < THRESH)?.[0];
  const mine = curves.find((c) => c.d === delta);
  const erase = mine ? cross(mine.pts) : undefined;
  // posiciones sorteadas o pulsadas cuyo token cambia de verdad (a veces el reescritor elige el mismo token)
  const edits = view.tokens.filter((t, i) => t !== seq.ids[i]).length;
  const toggle = (i: number) => {
    const s = new Set(manual);
    if (s.has(i)) s.delete(i);
    else s.add(i);
    setManual(s);
  };
  const reset = () => {
    setGi(1);
    setDi(2);
    setLen(100);
    setEps(0);
    setManual(new Set());
  };

  return (
    <Widget
      layout="bottom"
      hint="Pulsa en un token para sustituirlo por el que habría puesto otro modelo sin marca, o sube la fracción reescrita. Fíjate en que cambiar un token también puede cambiar el color del siguiente, porque la lista verde depende del token anterior."
      onReset={reset}
      controls={
        <>
          <Segmented label="γ (fracción verde)" value={String(gi)} onChange={(v) => setGi(Number(v))} options={GAMMAS.map((g, i) => ({ value: String(i), label: String(g) }))} />
          <Segmented label="δ (sesgo del logit)" value={String(di)} onChange={(v) => setDi(Number(v))} options={DELTAS.map((d, i) => ({ value: String(i), label: d === 0 ? '0 (sin marca)' : String(d) }))} />
          <Slider label="Tokens evaluados T" min={20} max={119} step={1} value={len} onChange={setLen} format={(v) => String(Math.round(v))} />
          <Slider label="Fracción de posiciones reescritas" min={0} max={1} step={0.05} value={eps} onChange={setEps} format={(v) => `${Math.round(v * 100)} %`} />
          <Button onClick={() => setManual(new Set())}>Quitar mis ediciones</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Tokens verdes / evaluados" value={`${view.green} / ${view.T}`} />
          <Readout label="Fracción verde (esperada γ)" value={`${num(view.green / view.T, 2)} (${gamma})`} />
          <Readout label="z" value={num(view.z, 2)} emphasis color={view.z > THRESH ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label="p-valor unilateral" value={p < 1e-4 ? p.toExponential(1) : num(p, 4)} />
          <Readout label="Veredicto con z > 4" value={view.z > THRESH ? 'marcado' : 'no concluyente'} />
        </>
      }
    >
      <div
        role="group"
        aria-label="Texto con colores según la lista verde"
        style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9, fontFamily: 'var(--font-mono, monospace)', fontSize: '0.86em', border: '1px solid var(--rule, var(--ink-3))', borderRadius: 8, padding: '10px 12px', margin: 0 }}
      >
        <span style={{ color: 'var(--ink-3)' }}>{data.prompt}</span>
        {view.tokens.map((t, i) => {
          const edited = edit(i);
          const str = edited ? seq.altS[i] : seq.s[i];
          const bg = i === 0 ? 'transparent' : view.status[i] ? 'color-mix(in srgb, var(--viz-3) 38%, transparent)' : 'color-mix(in srgb, var(--viz-8) 26%, transparent)';
          return (
            <button
              key={i}
              type="button"
              onClick={() => toggle(i)}
              title={edited ? 'reescrito (pulsa para restaurar)' : 'pulsa para reescribir'}
              style={{ all: 'unset', cursor: 'pointer', background: bg, borderBottom: edited ? '2px dashed var(--ink-1, currentColor)' : '2px solid transparent', whiteSpace: 'pre-wrap', borderRadius: 3 }}
            >
              {str}
            </button>
          );
        })}
      </div>
      <p style={{ margin: '6px 0 10px', fontSize: '0.86em' }}>
        <span style={{ background: 'color-mix(in srgb, var(--viz-3) 38%, transparent)', padding: '0 4px', borderRadius: 3 }}>verde</span>{' '}
        <span style={{ background: 'color-mix(in srgb, var(--viz-8) 26%, transparent)', padding: '0 4px', borderRadius: 3 }}>rojo</span> según el detector. El primer token solo aporta contexto. Subrayado discontinuo: posición reescrita. Tokens que han cambiado de verdad: {edits} (a veces el reescritor elige el mismo token).
      </p>
      <LineChart
        height={230}
        series={[
          ...curves.map((c, i) => ({ name: `δ = ${c.d}`, points: c.pts, color: `var(--viz-${[1, 2, 5][i]})` })),
          { name: 'umbral z = 4', points: [[0, THRESH], [1, THRESH]] as [number, number][], color: 'var(--ink-3)', dashed: true },
        ]}
        endDots={false}
        marker={eps}
        x={{ label: 'fracción de posiciones reescritas', domain: [0, 1], format: (v) => `${Math.round(v * 100)} %` }}
        y={{ label: 'z medio de 8 reescrituras', format: (v) => num(v, 0) }}
      />
      <p style={{ margin: '6px 0 0', fontSize: '0.9em' }}>
        {delta === 0
          ? 'Sin marca (δ = 0) el z fluctúa alrededor de 0: es la hipótesis nula.'
          : erase === undefined
            ? `Con δ = ${delta} y γ = ${gamma}, ni reescribiendo todo el texto con esta rejilla el z medio baja de 4 antes de 100 %.`
            : `Con δ = ${delta} y γ = ${gamma}, el z medio cae bajo 4 al reescribir alrededor del ${Math.round(erase * 100)} % de las posiciones (T = ${view.T}).`}{' '}
        Las reescrituras son los tokens que Pythia-14m, sin marca, habría elegido en cada posición dado el texto marcado anterior.
      </p>
    </Widget>
  );
}


export default function GreenList({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <GreenListEnglish /> : <GreenListSpanish />;
}
