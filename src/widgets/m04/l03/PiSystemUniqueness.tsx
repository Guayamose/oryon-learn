import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, num, r2, useNarrow } from '@/widgets/kit';
import { N_PTS, PROPER, setLabel, setTex, massOf, isPiSystem, closeUnderIntersection, atomMasks, sigmaSets, vertices } from './lib';

/*
  Interactivo 3 de m04-l03: ¿cuándo una familia de conjuntos determina una medida?
  Ω = {1, 2, 3, 4} y una probabilidad de referencia p*. El usuario elige una familia 𝒫 de sucesos. El widget calcula,
  por enumeración de vértices, el politopo de las probabilidades q que coinciden con p* en 𝒫 y dice, para cada suceso,
  si su probabilidad queda determinada o puede variar (con el intervalo). Descubre que un π-sistema determina la medida
  en toda σ(𝒫), y que sin cerrar por intersecciones puede haber dos medidas distintas que coinciden en 𝒫.
*/

const P_REF = [0.4, 0.1, 0.3, 0.2];
const m = (...pts: number[]) => pts.reduce((s, i) => s | (1 << (i - 1)), 0);

const PRESETS: { id: string; label: string; fam: number[] }[] = [
  { id: 'overlap', label: '{1,2} y {2,3}', fam: [m(1, 2), m(2, 3)] },
  { id: 'closed', label: '… y su intersección {2}', fam: [m(1, 2), m(2, 3), m(2)] },
  { id: 'pairs', label: 'tres pares', fam: [m(1, 2), m(2, 3), m(1, 3)] },
  { id: 'single', label: 'solo {1,2}', fam: [m(1, 2)] },
  { id: 'points', label: 'puntos {1}, {2}, {3}', fam: [m(1), m(2), m(3)] },
];

const MINI_W = 118;
const MINI_H = 82;

function MiniBars({ p, ref0, color, title }: { p: number[]; ref0: number[]; color: string; title: string }) {
  const bw = 18;
  const gap = 8;
  const x0 = (MINI_W - (N_PTS * bw + (N_PTS - 1) * gap)) / 2;
  const base = MINI_H - 16;
  const H = base - 12;
  return (
    <div style={{ minWidth: 0, textAlign: 'center' }}>
      <svg width="100%" viewBox={`0 0 ${MINI_W} ${MINI_H}`} style={{ maxWidth: 150, display: 'block', margin: '0 auto' }} role="img" aria-label={title}>
        <line x1={4} x2={MINI_W - 4} y1={base} y2={base} stroke="var(--ink-3)" />
        {p.map((v, i) => {
          const x = x0 + i * (bw + gap);
          const h = Math.max(0, v) * H;
          return (
            <g key={i}>
              <rect x={r2(x)} y={r2(base - h)} width={bw} height={r2(h)} fill={color} fillOpacity={0.78} rx={2} />
              <line x1={r2(x - 2)} x2={r2(x + bw + 2)} y1={r2(base - ref0[i] * H)} y2={r2(base - ref0[i] * H)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2 2" />
              <text x={r2(x + bw / 2)} y={r2(Math.min(base - h, base - Math.max(0, ref0[i]) * H) - 4)} textAnchor="middle" fontSize={9} fill="var(--ink-2)">
                {num(v, 2)}
              </text>
              <text x={r2(x + bw / 2)} y={base + 11} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ fontSize: '0.7rem', color: 'var(--ink-2)', lineHeight: 1.25 }}>
        <RichText text={title} />
      </div>
    </div>
  );
}

export default function PiSystemUniqueness({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const labelsEn: Record<string,string> = {overlap:'{1,2} and {2,3}',closed:'… and their intersection {2}',pairs:'three pairs',single:'only {1,2}',points:'points {1}, {2}, {3}'};
  const [fam, setFam] = useState<number[]>(PRESETS[0].fam);
  const narrow = useNarrow();

  const info = useMemo(() => {
    const verts = vertices(fam, P_REF);
    const range = new Map<number, [number, number]>();
    for (const s of PROPER) {
      const vals = verts.map((v) => massOf(v, s));
      range.set(s, [Math.min(...vals), Math.max(...vals)]);
    }
    const isDet = (s: number) => {
      const [lo, hi] = range.get(s)!;
      return hi - lo < 1e-7;
    };
    const sig = sigmaSets(fam);
    const free = PROPER.filter((s) => !isDet(s));
    const freeInSigma = free.filter((s) => sig.has(s));
    // suceso libre con mayor rango, preferentemente dentro de σ(𝒫)
    const pool = freeInSigma.length ? freeInSigma : free;
    const target = pool.length ? pool.reduce((a, b) => (range.get(b)![1] - range.get(b)![0] > range.get(a)![1] - range.get(a)![0] + 1e-9 ? b : a)) : null;
    let qLo: number[] | null = null;
    let qHi: number[] | null = null;
    if (target !== null) {
      const vals = verts.map((v) => massOf(v, target));
      qLo = verts[vals.indexOf(Math.min(...vals))];
      qHi = verts[vals.indexOf(Math.max(...vals))];
    }
    return { verts, range, isDet, sig, free, freeInSigma, target, qLo, qHi, pi: isPiSystem(fam) };
  }, [fam]);

  const toggle = (s: number) => setFam((f) => (f.includes(s) ? f.filter((x) => x !== s) : [...f, s]));
  const presetId = PRESETS.find((p) => p.fam.length === fam.length && p.fam.every((x) => fam.includes(x)))?.id ?? '';
  const nAtoms = atomMasks(fam).length;
  const sigmaSize = 2 ** nAtoms;

  let tone: 'good' | 'warn' | 'info';
  let message: string;
  if (fam.length === 0) {
    tone = 'info';
    message = en?'With an empty family only $\\mathbb{P}(\\Omega) = 1$ is known: any probability measure works.':'Con la familia vacía solo se sabe que $\\mathbb{P}(\\Omega) = 1$: cualquier medida de probabilidad vale.';
  } else if (info.pi && info.freeInSigma.length === 0) {
    tone = 'good';
    message = en?`$\\mathcal{P}$ is a $\\pi$-system: probabilities agreeing on $\\mathcal{P}$ agree on all $\\sigma(\\mathcal{P})$ (${sigmaSize} events marked $\\sigma$), by the $\\pi$-$\\lambda$ theorem. Events outside may remain free.`:`$\\mathcal{P}$ es un $\\pi$-sistema: dos probabilidades que coinciden en $\\mathcal{P}$ coinciden en todo $\\sigma(\\mathcal{P})$ (${sigmaSize} sucesos, marcados con $\\sigma$). Eso es el teorema $\\pi$-$\\lambda$. Los sucesos fuera de $\\sigma(\\mathcal{P})$ pueden seguir libres.`;
  } else if (info.freeInSigma.length > 0) {
    tone = 'warn';
    message = en?`$\\mathcal{P}$ is not a $\\pi$-system and fails: distinct measures agree on $\\mathcal{P}$ but differ on ${setLabel(info.target!)}, which lies in $\\sigma(\\mathcal{P})$. Close under intersections.`:`$\\mathcal{P}$ no es un $\\pi$-sistema y falla: hay medidas distintas que coinciden en $\\mathcal{P}$ y difieren en ${setLabel(info.target!)}, que sí está en $\\sigma(\\mathcal{P})$. Cierra la familia por intersecciones.`;
  } else {
    tone = 'info';
    message = en?'$\\mathcal{P}$ is not a $\\pi$-system but still determines $\\sigma(\\mathcal{P})$ here. The condition is sufficient, not necessary; without it there is no guarantee.':'$\\mathcal{P}$ no es un $\\pi$-sistema, pero aquí determina igualmente todo $\\sigma(\\mathcal{P})$. La condición del teorema es suficiente, no necesaria: sin ella no hay garantía, y los ejemplos de arriba muestran que puede fallar.';
  }

  const cols = narrow ? 4 : 7;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Select an event to add or remove it from the family. Blue: in the family. Green: probability determined. Orange: it can vary within its interval.':'Pulsa un suceso para meterlo o sacarlo de la familia. Azul: está en la familia. Verde: su probabilidad queda determinada. Naranja: puede variar, con su intervalo.'}
      onReset={() => setFam(PRESETS[0].fam)}
      controls={
        <>
          <Segmented label={en?'Example families':'Familias de ejemplo'} value={(presetId || 'none') as string} onChange={(id) => setFam(PRESETS.find((p) => p.id === id)?.fam ?? fam)} options={PRESETS.map((p) => ({ value: p.id, label: en?labelsEn[p.id]:p.label }))} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setFam((f) => closeUnderIntersection(f))} disabled={info.pi}>
              {en?'Close under intersections':'Cerrar por intersecciones'}
            </Button>
            <Button onClick={() => setFam([])} disabled={fam.length === 0}>
              {en?'Clear':'Vaciar'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en?'Is $\\mathcal{P}$ a $\\pi$-system?':'¿$\\mathcal{P}$ es un $\\pi$-sistema?'} value={fam.length === 0 ? (en?'empty':'vacía') : info.pi ? (en?'yes':'sí') : 'no'} emphasis />
          <Readout label={en?'atoms of $\\sigma(\\mathcal{P})$':'átomos de $\\sigma(\\mathcal{P})$'} value={String(nAtoms)} />
          <Readout label={en?'vertices of measure polytope':'vértices del politopo de medidas'} value={String(info.verts.length)} />
          <Readout label={en?'events with free probability':'sucesos con probabilidad libre'} value={`${info.free.length} ${en?'of':'de'} ${PROPER.length}`} />
          <Callout tone={tone}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0, display: 'grid', gap: '0.7rem' }}>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
          <RichText text={en?`$\\Omega = \\{1,2,3,4\\}$ with reference probability $p^* = (${P_REF.map((x) => x.toFixed(1)).join(', ')})$. An event in the family fixes $p^*(B)$; what else is fixed?`:`$\\Omega = \\{1,2,3,4\\}$ con la probabilidad de referencia $p^* = (${P_REF.map((x) => x.toFixed(1)).join(', ')})$. Un suceso en la familia fija el valor $p^*(B)$; ¿qué más queda fijado?`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '0.35rem' }}>
          {PROPER.map((s) => {
            const inFam = fam.includes(s);
            const det = info.isDet(s);
            const [lo, hi] = info.range.get(s)!;
            const inSig = info.sig.has(s);
            const color = inFam ? 'var(--viz-1)' : det ? 'var(--viz-3)' : 'var(--viz-2)';
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggle(s)}
                aria-pressed={inFam}
                aria-label={`${en?'Event':'Suceso'} ${setLabel(s)}: ${inFam ? (en?'in family':'en la familia') : det ? (en?'determined':'determinado') : (en?'free':'libre')}`}
                style={{
                  font: 'inherit',
                  cursor: 'pointer',
                  border: `${inFam ? 2 : 1.5}px solid ${color}`,
                  background: `color-mix(in srgb, ${color} ${inFam ? 22 : det ? 10 : 12}%, var(--viz-surface))`,
                  color: 'var(--ink)',
                  borderRadius: 8,
                  padding: '0.3rem 0.15rem 0.25rem',
                  textAlign: 'center',
                  position: 'relative',
                  minWidth: 0,
                }}
              >
                {inSig && (
                  <span style={{ position: 'absolute', top: 1, right: 4, fontSize: '0.62rem', color: 'var(--ink-2)', fontWeight: 700 }} title={en?'belongs to σ(𝒫)':'pertenece a σ(𝒫)'}>
                    σ
                  </span>
                )}
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 650 }}>{setLabel(s)}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--ink-2)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip' }}>{det ? num(lo, 2) : `[${num(lo, 2)}, ${num(hi, 2)}]`}</div>
              </button>
            );
          })}
        </div>
        {info.target !== null && info.qLo && info.qHi ? (
          <div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.3rem' }}>
              <RichText
                text={en?`Three probabilities agree on $\\mathcal{P}$ and differ on ${setLabel(info.target)}${info.sig.has(info.target)?' (inside $\\sigma(\\mathcal{P})$)':' (outside $\\sigma(\\mathcal{P})$)'}. The dashed line marks $p^*$.`:`Tres probabilidades que coinciden en $\\mathcal{P}$ y se separan en ${setLabel(info.target)}${info.sig.has(info.target) ? ' (que está en $\\sigma(\\mathcal{P})$)' : ' (fuera de $\\sigma(\\mathcal{P})$)'}. La línea discontinua marca $p^*$.`}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem' }}>
              <MiniBars p={P_REF} ref0={P_REF} color="var(--viz-1)" title={`$p^*(${setTex(info.target)}) = ${num(massOf(P_REF, info.target), 2)}$`} />
              <MiniBars p={info.qLo} ref0={P_REF} color="var(--viz-2)" title={`$q_1(${setTex(info.target)}) = ${num(massOf(info.qLo, info.target), 2)}$`} />
              <MiniBars p={info.qHi} ref0={P_REF} color="var(--viz-7)" title={`$q_2(${setTex(info.target)}) = ${num(massOf(info.qHi, info.target), 2)}$`} />
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={en?'No other probability agrees with $p^*$ on the family: it is fully determined.':'No hay ninguna otra probabilidad que coincida con $p^*$ en la familia: está totalmente determinada.'} />
          </div>
        )}
      </div>
    </Widget>
  );
}
