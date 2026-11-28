import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Callout, RichText, Tex, useStepper, Player, r2 } from '@/widgets/kit';
import s from './l04.module.css';

interface Case {
  n: number;
  value: string;
  ok: boolean;
  /** «primo», la factorización o la comparación con la predicción */
  detail: string;
}

interface Conjecture {
  id: string;
  label: string;
  statement: string;
  /** nombre de la variable que se recorre */
  x: string;
  cases: Case[];
  layout: 'tiles' | 'rows';
  story: string;
  defaultBet: number;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (k: number) => String(k).split('').map((d) => SUP[Number(d)]).join('');

function factor(m: number): [number, number][] {
  const out: [number, number][] = [];
  let x = m;
  for (let p = 2; p * p <= x; p += p === 2 ? 1 : 2) {
    let e = 0;
    while (x % p === 0) {
      x /= p;
      e++;
    }
    if (e) out.push([p, e]);
  }
  if (x > 1) out.push([x, 1]);
  return out;
}
const isPrime = (m: number) => m > 1 && factor(m).length === 1 && factor(m)[0][1] === 1;
const fmtFactor = (f: [number, number][]) => f.map(([p, e]) => (e > 1 ? `${p}${sup(e)}` : `${p}`)).join(' · ');
const primeCase = (n: number, m: number): Case => {
  const ok = isPrime(m);
  return { n, value: String(m), ok, detail: ok ? 'primo' : fmtFactor(factor(m)) };
};
const binom = (n: number, k: number) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

const CONJECTURES: Conjecture[] = [
  {
    id: 'euler',
    label: 'n² + n + 41 siempre es primo',
    statement: 'Para todo entero $n \\ge 0$, $n^2 + n + 41$ es primo.',
    x: 'n',
    cases: Array.from({ length: 48 }, (_, n) => primeCase(n, n * n + n + 41)),
    layout: 'tiles',
    story:
      'En $n = 40$: $40^2 + 40 + 41 = 40 \\cdot 41 + 41 = 41^2$. Cuarenta éxitos seguidos y la conjetura es falsa. Era inevitable: si un polinomio $p$ con coeficientes enteros vale un primo $q$ en $n_0$, entonces $q$ divide a $p(n_0 + kq)$ para todo $k$ (aquí, $41 \\mid p(41k)$), y un polinomio no constante solo vale $\\pm q$ un número finito de veces. Ningún polinomio no constante da solo primos.',
    defaultBet: 12,
  },
  {
    id: 'fermat',
    label: 'Fermat: 2^(2ⁿ) + 1 es primo',
    statement: 'Para todo $n \\ge 0$, el número de Fermat $F_n = 2^{2^n} + 1$ es primo.',
    x: 'n',
    cases: [
      { n: 0, value: '3', ok: true, detail: 'primo' },
      { n: 1, value: '5', ok: true, detail: 'primo' },
      { n: 2, value: '17', ok: true, detail: 'primo' },
      { n: 3, value: '257', ok: true, detail: 'primo' },
      { n: 4, value: '65537', ok: true, detail: 'primo' },
      { n: 5, value: '4294967297', ok: false, detail: '641 · 6700417' },
      { n: 6, value: '18446744073709551617', ok: false, detail: '274177 · 67280421310721' },
    ],
    layout: 'rows',
    story:
      'Fermat lo conjeturó en 1640 a la vista de $F_0, \\dots, F_4$. Euler encontró en 1732 que $641 = 5 \\cdot 2^7 + 1$ divide a $F_5$. Más tarde demostró que todo divisor primo de $F_n$ es de la forma $k \\cdot 2^{n+1} + 1$, lo que deja muy pocos candidatos que probar. Hoy no se conoce ningún primo de Fermat después de $F_4$.',
    defaultBet: 3,
  },
  {
    id: 'circulo',
    label: 'Círculo: 2ⁿ⁻¹ regiones',
    statement: 'Si se unen $n$ puntos de una circunferencia con todas las cuerdas posibles (sin tres cuerdas concurrentes), el círculo queda dividido en $2^{n-1}$ regiones.',
    x: 'n',
    cases: Array.from({ length: 8 }, (_, i) => {
      const n = i + 1;
      const r = binom(n, 4) + binom(n, 2) + 1;
      const pred = 2 ** (n - 1);
      return { n, value: String(r), ok: r === pred, detail: r === pred ? `= 2${sup(n - 1)}` : `≠ ${pred}` };
    }),
    layout: 'tiles',
    story:
      'Con $6$ puntos salen $31$ regiones, no $32$. El número correcto es $\\binom{n}{4} + \\binom{n}{2} + 1 = \\sum_{k=0}^{4}\\binom{n-1}{k}$, que coincide con $2^{n-1} = \\sum_{k=0}^{n-1}\\binom{n-1}{k}$ exactamente mientras $n - 1 \\le 4$. La secuencia $1, 2, 4, 8, 16$ engaña porque es el principio de dos sucesiones distintas.',
    defaultBet: 5,
  },
  {
    id: 'mersenne',
    label: 'p primo ⇒ 2ᵖ − 1 primo',
    statement: 'Si $p$ es primo, entonces $2^p - 1$ es primo.',
    x: 'p',
    cases: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31].map((p) => primeCase(p, 2 ** p - 1)),
    layout: 'rows',
    story:
      'En $p = 11$: $2^{11} - 1 = 2047 = 23 \\cdot 89$. Lo cierto es el **recíproco**: si $2^n - 1$ es primo, $n$ es primo, porque si $n = ab$ con $a, b > 1$, entonces $2^a - 1$ divide a $2^n - 1$. Confundir un condicional con su recíproco es el error que esta conjetura invita a cometer.',
    defaultBet: 13,
  },
];

/** Ángulos (en grados) de los puntos sobre la circunferencia: irregulares, para que no haya tres cuerdas concurrentes. */
// (con 8 puntos, los dos cortes más próximos distan casi 5 unidades de 200: ninguna terna parece concurrente)
const ANGLES = [97, 352, 213, 151, 286, 40, 176, 249];

function CircleChords({ n, locale }: { n: number; locale: Locale }) {
  const pts = ANGLES.slice(0, n)
    .sort((a, b) => a - b)
    .map((a) => {
      const t = (a * Math.PI) / 180;
      return [r2(100 + 84 * Math.cos(t)), r2(100 - 84 * Math.sin(t))] as const;
    });
  const chords: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) chords.push([i, j]);
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${n} ${locale === 'en' ? 'points joined by all chords' : 'puntos unidos por todas sus cuerdas'}`}>
      <circle cx={100} cy={100} r={84} fill="color-mix(in srgb, var(--viz-1) 7%, transparent)" stroke="var(--ink-3)" strokeWidth={1.5} />
      {chords.map(([i, j]) => (
        <line key={`${i}-${j}`} x1={pts[i][0]} y1={pts[i][1]} x2={pts[j][0]} y2={pts[j][1]} stroke="var(--viz-1)" strokeWidth={1.4} opacity={0.85} />
      ))}
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={4.2} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

/**
 * Interactivo 2 de m01-l04: cazador de contraejemplos. Cuatro conjeturas históricas se comprueban caso a caso con un
 * reproductor; antes, el lector apuesta en qué caso caerán. El contador de éxitos crece hasta que aparece el primer
 * contraejemplo (n = 40 para n² + n + 41, el 641 de Euler en F₅, 31 regiones con seis puntos, 2¹¹ − 1 = 23 · 89),
 * y la animación se detiene ahí para que se vea que ninguna cantidad de casos verificados era una demostración.
 */
export default function CounterexampleHunter({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [cid, setCid] = useState('euler');
  const conj = CONJECTURES.find((c) => c.id === cid)!;
  const firstFail = conj.cases.findIndex((c) => !c.ok);
  const [betIdx, setBetIdx] = useState(conj.cases.findIndex((c) => c.n === conj.defaultBet));
  const stepper = useStepper(conj.cases.length + 1, { interval: conj.cases.length > 20 ? 260 : 650 });
  const shown = Math.min(stepper.step, conj.cases.length);

  // la reproducción se detiene en el primer contraejemplo: el resto se ve paso a paso
  useEffect(() => {
    if (stepper.playing && shown === firstFail + 1) stepper.setPlaying(false);
  }, [shown, stepper.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (id: string) => {
    const c = CONJECTURES.find((x) => x.id === id)!;
    setCid(id);
    setBetIdx(c.cases.findIndex((x) => x.n === c.defaultBet));
    stepper.reset();
  };

  const revealed = conj.cases.slice(0, shown);
  const found = shown > firstFail;
  const okBefore = found ? firstFail : revealed.filter((c) => c.ok).length;
  const failN = conj.cases[firstFail].n;
  const betN = conj.cases[betIdx]?.n;
  const lastShown = shown > 0 ? conj.cases[shown - 1] : null;

  const betVerdict = !found
    ? `${en ? 'Your guess' : 'Apuestas por'} ${conj.x} = ${betN}.`
    : betIdx === firstFail
      ? `${en ? 'Correct: the first counterexample is' : 'Acertaste: el primer contraejemplo es'} ${conj.x} = ${failN}.`
      : betIdx < firstFail
        ? (en ? `Too early: it still holds at ${conj.x} = ${betN}. The first failure is at ${conj.x} = ${failN}.` : `Demasiado pronto: en ${conj.x} = ${betN} todavía se cumple. El primer fallo llega en ${conj.x} = ${failN}.`)
        : `${en ? 'Too late: the conjecture already fails at' : 'Demasiado tarde: la conjetura ya falla en'} ${conj.x} = ${failN}.`;

  const circleN = cid === 'circulo' ? (lastShown?.n ?? 1) : 0;

  const items = useMemo(() => conj.cases, [conj]);

  return (
    <Widget locale={locale}
      hint={tr("Apuesta primero, luego reproduce. La animación se para en el primer contraejemplo.")}
      onReset={() => {
        setCid('euler');
        setBetIdx(CONJECTURES[0].cases.findIndex((x) => x.n === CONJECTURES[0].defaultBet));
        stepper.reset();
      }}
      controls={
        <>
          <Select label={tr("Conjetura")} value={cid} onChange={choose} options={CONJECTURES.map((c) => ({ value: c.id, label: tr(c.label) }))} />
          <Slider
            label={`${en ? 'Your guess: first failure at' : 'Tu apuesta: primer fallo en'} $${conj.x}$ =`}
            value={betIdx}
            min={0}
            max={conj.cases.length - 1}
            step={1}
            onChange={(i) => setBetIdx(Math.round(i))}
            format={(i) => String(conj.cases[Math.round(i)]?.n ?? '')}
            color="var(--viz-4)"
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Casos verificados seguidos")} value={String(okBefore)} emphasis />
          <Readout label={tr("Primer contraejemplo")} value={found ? `${conj.x} = ${failN}` : tr("aún no")} color={found ? 'var(--viz-8)' : undefined} />
          <Readout label={tr("Tu apuesta")} value={`${conj.x} = ${betN}`} color="var(--viz-4)" />
        </>
      }
    >
      <div className={s.cq}>
        <div className={s.statement}>
          <span className={s.statementLabel}>{""}{tr("Conjetura")}{""}</span>
          <RichText text={tr(conj.statement)} />
        </div>

        <div style={{ margin: 'var(--s-3) 0' }}>
          <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? tr("ningún caso") : `${conj.x} = ${conj.cases[Math.min(k, conj.cases.length) - 1].n}`)} />
        </div>

        <div className={s.counter}>
          <div className={s.counterCell}>
            <span className={s.counterBig}>{shown}</span>
            <span className={s.counterSmall}>{""}{tr("casos comprobados")}{""}</span>
          </div>
          <div className={s.counterCell}>
            <span className={s.counterBig} style={{ color: found ? 'var(--danger-ink)' : undefined }}>
              {shown ? `${Math.round((100 * revealed.filter((c) => c.ok).length) / shown)} %` : '·'}
            </span>
            <span className={s.counterSmall}>{""}{tr("cumplen la conjetura")}{""}</span>
          </div>
          <div className={s.counterCell}>
            <span className={s.counterBig} style={{ color: found ? 'var(--danger-ink)' : 'var(--ink-2)' }}>
              {found ? tr("falsa") : '¿?'}
            </span>
            <span className={s.counterSmall}>{found ? `${en ? 'refuted at' : 'refutada en'} ${conj.x} = ${failN}` : tr("sin demostrar")}</span>
          </div>
        </div>

        {cid === 'circulo' && (
          <div className={s.circleWrap}>
            <CircleChords locale={locale} n={circleN} />
            <div>
              <Tex display>{`n = ${circleN}:\\quad \\binom{${circleN}}{4} + \\binom{${circleN}}{2} + 1 = ${binom(circleN, 4) + binom(circleN, 2) + 1}\\ \\text{${en ? 'regions' : 'regiones'}}`}</Tex>
              <div className={s.what} style={{ textAlign: 'center' }}>
                <RichText text={`${en ? 'prediction' : 'predicción'} $2^{${circleN - 1}} = ${2 ** (circleN - 1)}$`} />
              </div>
            </div>
          </div>
        )}

        {conj.layout === 'tiles' ? (
          <div className={s.tiles} role="list" aria-label={tr("Casos comprobados")}>
            {items.map((c, i) => {
              const state = i < shown ? (c.ok ? 'ok' : 'fail') : 'future';
              return (
                <div key={c.n} role="listitem" className={s.tile} data-state={state} data-bet={i === betIdx || undefined} data-current={i === shown - 1 || undefined}>
                  <div className={s.tileN}>
                    {conj.x} = {c.n}
                  </div>
                  <div className={s.tileV}>{i < shown ? c.value : '?'}</div>
                  {i < shown && !c.ok && <div className={s.tileF}>{c.detail}</div>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className={s.rows} role="list" aria-label={tr("Casos comprobados")}>
            {items.map((c, i) => {
              const state = i < shown ? (c.ok ? 'ok' : 'fail') : 'future';
              return (
                <div key={c.n} role="listitem" className={s.crow} data-state={state} data-bet={i === betIdx || undefined}>
                  <span className={s.tileN}>
                    {conj.x} = {c.n}
                  </span>
                  <span className={s.crowVal}>{i < shown ? (c.ok ? c.value : `${c.value} = ${c.detail}`) : '?'}</span>
                  <span className={s.crowVerdict} style={{ color: state === 'fail' ? 'var(--danger-ink)' : state === 'ok' ? 'var(--success-ink)' : 'var(--ink-3)' }}>
                    {i < shown ? (c.ok ? 'primo' : tr("compuesto")) : ''}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className={s.legendRow}>
          <span>
            <span className={s.sw} style={{ background: 'color-mix(in srgb, var(--viz-3) 30%, var(--surface))' }} /> {""}{tr("cumple")}{"\n          "}</span>
          <span>
            <span className={s.sw} style={{ background: 'color-mix(in srgb, var(--viz-8) 35%, var(--surface))' }} /> {""}{tr("contraejemplo")}{"\n          "}</span>
          <span>
            <span className={s.sw} style={{ boxShadow: '0 0 0 2px var(--viz-4)' }} /> {""}{tr("tu apuesta")}{"\n          "}</span>
        </div>

        <div style={{ marginTop: 'var(--s-3)' }}>
          <Callout tone={found ? 'warn' : 'info'}>
            <RichText text={found ? `${betVerdict} ${tr(conj.story)}` : betVerdict + (en ? ' Press play: each successful case appears to support the conjecture.' : ' Pulsa reproducir: cada caso que se cumple parece reforzar la conjetura.')} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}
