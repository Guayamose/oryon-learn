import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, Legend, useNarrow, ROLE } from '@/widgets/kit';
import { cosFixed, fixedDigits, toFixedBig, DEC, sci, sig, useMounted } from './lib';

/*
  Interactivo 1 de m09-l02: microscopio de cancelación.
  Pregunta: ¿de dónde sale el error de (1 − cos x)/x² si la resta 1 − fl(cos x) es exacta?
  El lector desliza x = 10^(−k) de 1e−1 a 1e−10. Arriba, las cifras decimales exactas de 1, del double fl(cos x)
  y de la resta, alineadas: las cifras comunes (los nueves iniciales de cos x) se cancelan, y las que sobreviven
  son las que ya estaban contaminadas por el redondeo de cos x. Debajo, el resultado ingenuo frente al estable
  2 sen²(x/2)/x² y su error relativo frente a la predicción u·cos x/(1 − cos x) ≈ 2u/x².
  Todo se calcula en vivo con los doubles del navegador (Math.cos) y BigInt para las cifras exactas.
*/

const U = 2 ** -53;
const ND = 24; // cifras tras el punto que se muestran
const naive = (x: number) => (1 - Math.cos(x)) / (x * x);
const stable = (x: number) => {
  const s = Math.sin(x / 2);
  return (2 * s * s) / (x * x);
};

type Tone = 'common' | 'good' | 'bad' | 'plain' | 'err';

function DigitRow({ label, int, frac, tones, note }: { label: string; int: string; frac: string; tones: Tone[]; note?: string }) {
  const color: Record<Tone, string> = {
    common: 'var(--ink-3)',
    good: 'var(--viz-3)',
    bad: 'var(--viz-8)',
    err: 'var(--viz-8)',
    plain: 'var(--ink)',
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 7.5rem) minmax(0, 1fr)', gap: '0.5rem', alignItems: 'baseline', minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', textAlign: 'right' }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'clamp(0.68rem, 2.6vw, 0.92rem)', letterSpacing: '0.02em', whiteSpace: 'nowrap', overflow: 'hidden', minWidth: 0 }}>
        <span style={{ color: 'var(--ink-2)' }}>{int}.</span>
        {frac.split('').map((d, i) => (
          <span
            key={i}
            style={{
              color: color[tones[i]],
              textDecoration: tones[i] === 'common' ? 'line-through' : undefined,
              fontWeight: tones[i] === 'good' || tones[i] === 'bad' ? 700 : 400,
              background: tones[i] === 'err' ? 'color-mix(in srgb, var(--viz-8) 14%, transparent)' : undefined,
              marginRight: (i + 1) % 4 === 0 ? '0.22em' : undefined,
            }}
          >
            {d}
          </span>
        ))}
        {note && <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: '0.72rem', marginLeft: '0.4rem' }}>{note}</span>}
      </div>
    </div>
  );
}

export default function CancellationMicroscope({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [k, setK] = useState(6);
  const narrow = useNarrow();
  const mounted = useMounted();
  const x = 10 ** -k;

  const view = useMemo(() => {
    const c = Math.cos(x);
    const one = 10n ** BigInt(DEC);
    const cHat = toFixedBig(c); // cifras exactas del double fl(cos x)
    const cTrue = cosFixed(x); // cos x de verdad (serie de Taylor en precisión fija)
    const diff = one - cHat; // 1 − fl(cos x): la resta en double es exacta (Sterbenz)
    const exact = one - cTrue;
    const dC = fixedDigits(cHat, ND);
    const dT = fixedDigits(cTrue, ND);
    const dD = fixedDigits(diff, ND);
    const dE = fixedDigits(exact, ND);
    // cifras comunes: ceros iniciales de 1 − cos x (los nueves iniciales de cos x que se cancelan con 1)
    let L = 0;
    while (L < ND && dE.frac[L] === '0') L++;
    // Las cifras se comparan por el TAMAÑO del error, no carácter a carácter: 0.4999… y 0.5000… difieren en
    // todas sus cifras y, sin embargo, pueden estar a 10⁻¹⁷ de distancia.
    // Posición (0-indexada tras el punto) de la primera cifra afectada por el error de fl(cos x):
    const errC = Math.abs(Number(cHat - cTrue)) / 10 ** DEC;
    const w = errC === 0 ? ND : Math.max(0, Math.ceil(-Math.log10(errC)) - 1);
    // Cifras significativas correctas de la resta: ⌊−log₁₀(error relativo)⌋
    const relD = Number(exact) === 0 ? 1 : Math.abs(Number(diff - exact)) / Math.abs(Number(exact));
    const correct = relD === 0 ? ND - L : Math.max(0, Math.min(ND - L, Math.floor(-Math.log10(relD))));
    return { c, dC, dT, dD, dE, L, w, correct, errC, zero: c === 1 };
  }, [x]);

  const curves = useMemo(() => {
    const vals: [number, number][] = [];
    const stab: [number, number][] = [];
    const err: [number, number][] = [];
    const model: [number, number][] = [];
    for (let i = 0; i <= 450; i++) {
      const kk = 1 + (9 * i) / 450;
      const xx = 10 ** -kk;
      const n = naive(xx);
      const s = stable(xx);
      vals.push([kk, n]);
      stab.push([kk, s]);
      err.push([kk, Math.max(Math.abs(n - s) / s, 1e-17)]);
      const cc = Math.cos(xx);
      model.push([kk, Math.min((U * cc) / (1 - cc || 1e-300), 10)]);
    }
    return { vals, stab, err, model };
  }, []);

  const nv = naive(x);
  const sv = stable(x);
  const rel = Math.abs(nv - sv) / sv;
  const predicted = Math.log10(Math.cos(x) / (1 - Math.cos(x)));

  const tonesC: Tone[] = view.dC.frac.split('').map((_, i) => (i < view.L ? 'common' : i >= view.w ? 'err' : 'plain'));
  const tonesD: Tone[] = view.dD.frac.split('').map((d, i) => (i < view.L && d === '0' ? 'common' : i < view.L ? 'bad' : i < view.L + view.correct ? 'good' : 'bad'));
  const tonesT: Tone[] = view.dT.frac.split('').map((_, i) => (i < view.L ? 'common' : 'plain'));
  const tonesE: Tone[] = view.dE.frac.split('').map((_, i) => (i < view.L ? 'common' : 'plain'));

  const status = view.zero
    ? { tone: 'warn' as const, text: english ? '$\\operatorname{fl}(\\cos x) = 1$ exactly: $\\cos x$ is less than half a spacing ($2^{-54}$) from 1 and the subtraction gives 0. No digits remain.' : `$\\operatorname{fl}(\\cos x) = 1$ exactamente: $\\cos x$ está a menos de media separación ($2^{-54}$) de 1 y la resta da 0. No queda ninguna cifra.` }
    : view.correct <= 3
      ? { tone: 'warn' as const, text: english ? `Only ${view.correct} correct digits survive: almost everything left after subtraction is rounding error in $\\cos x$.` : `Solo sobreviven ${view.correct} cifras correctas: casi todo lo que queda tras la resta es el error de redondeo de $\\cos x$.` }
      : null;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => setK(6)}
      hint={english ? 'Move $x$ to the right. Crossed-out digits of $\\operatorname{fl}(\\cos x)$ match those of 1 and disappear in the subtraction; red digits were already errors before subtraction.' : 'Desliza $x$ hacia la derecha. Las cifras tachadas de $\\operatorname{fl}(\\cos x)$ coinciden con las de 1 y desaparecen en la resta; las rojas ya eran error antes de restar.'}
      controls={
        <Slider label="$x = 10^{-k}$" value={k} min={1} max={10} step={0.01} onChange={setK} format={(v) => `x = ${sci(10 ** -v, 2)}`} color={ROLE.u} />
      }
      readouts={
        <>
          <Readout label={english ? 'Naive $(1 - \\cos x)/x^2$' : 'Ingenua $(1 - \\cos x)/x^2$'} value={mounted ? sig(nv, 10) : "…"} color={ROLE.v} />
          <Readout label={english ? 'Stable $2\\sin^2(x/2)/x^2$' : 'Estable $2\\sin^2(x/2)/x^2$'} value={mounted ? sig(sv, 10) : "…"} color={ROLE.u} />
          <Readout label={english ? 'Relative error of naive result' : 'Error relativo de la ingenua'} value={mounted ? sci(rel, 1) : "…"} emphasis />
          <Readout label={english ? 'Common digits of 1 and $\\cos x$' : 'Cifras comunes de 1 y $\\cos x$'} value={mounted ? String(view.L) : "…"} />
          <Readout label={english ? 'Correct digits that survive' : 'Cifras correctas que sobreviven'} value={!mounted ? '…' : view.zero ? '0' : String(view.correct)} emphasis />
          <Readout label={english ? 'Predicted digits lost $\\log_{10}\\frac{\\cos x}{1 - \\cos x}$' : 'Cifras perdidas previstas $\\log_{10}\\frac{\\cos x}{1 - \\cos x}$'} value={!mounted ? '…' : Number.isFinite(predicted) ? predicted.toFixed(1) : '∞'} />
          {mounted && status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.3rem', padding: '0.4rem 0.2rem 0.6rem', minWidth: 0, minHeight: 190 }}>
        {mounted && (
          <>
          <DigitRow label="1" int="1" frac={'0'.repeat(ND)} tones={Array(ND).fill('plain')} />
          <DigitRow label="fl(cos x), double" int={view.dC.int} frac={view.dC.frac} tones={tonesC} />
          <DigitRow label={english ? 'exact cos x' : 'cos x exacto'} int={view.dT.int} frac={view.dT.frac} tones={tonesT} />
          <div style={{ borderTop: '1px solid var(--line)', margin: '0.15rem 0 0.1rem 8rem' }} />
          <DigitRow label="1 − fl(cos x)" int={view.dD.int} frac={view.dD.frac} tones={tonesD} />
          <DigitRow label={english ? '1 − exact cos x' : '1 − cos x exacto'} int={view.dE.int} frac={view.dE.frac} tones={tonesE} />
          </>
        )}
        {mounted && (
          <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-2)', margin: narrow ? '0.2rem 0 0' : '0.2rem 0 0 8rem' }}>
            {english ? `Error in fl(cos x): ${sci(view.errC, 1)}. Colors show error size, not which digit changes: …4999… and …5000… can be 10⁻¹⁷ apart.` : `Error de fl(cos x): ${sci(view.errC, 1)}. Los colores marcan el tamaño del error, no qué cifra cambia: …4999… y …5000… pueden estar a 10⁻¹⁷ de distancia.`}
          </div>
        )}
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: english ? 'common digits: cancel out' : 'cifras comunes: se cancelan', color: 'var(--ink-3)', kind: 'line' },
              { label: english ? 'correct digits of the result' : 'cifras correctas del resultado', color: 'var(--viz-3)', kind: 'dot' },
              { label: english ? 'rounding error in cos x and affected digits' : 'error de redondeo de cos x y lo que contamina', color: 'var(--viz-8)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 250}
            marker={k}
            endDots={false}
            series={[
              { name: english ? 'naive (1 − cos x)/x²' : 'ingenua (1 − cos x)/x²', points: mounted ? curves.vals : [], color: ROLE.v },
              { name: english ? 'stable 2 sin²(x/2)/x²' : 'estable 2 sen²(x/2)/x²', points: mounted ? curves.stab : [], color: ROLE.u },
            ]}
            x={{ label: 'x', domain: [1, 10], format: (v) => `1e−${v}`, ticks: 5 }}
            y={{ label: english ? 'computed value' : 'valor calculado', domain: [0, 1.1] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 250}
            marker={k}
            endDots={false}
            series={[
              { name: english ? 'measured relative error' : 'error relativo medido', points: mounted ? curves.err : [], color: ROLE.v },
              { name: english ? 'prediction u·cos x/(1 − cos x)' : 'predicción u·cos x/(1 − cos x)', points: mounted ? curves.model : [], color: 'var(--ink-2)', dashed: true },
            ]}
            x={{ label: 'x', domain: [1, 10], format: (v) => `1e−${v}`, ticks: 5 }}
            y={{ label: english ? 'relative error' : 'error relativo', log: true, domain: [1e-17, 10] }}
          />
        </div>
      </div>
    </Widget>
  );
}
