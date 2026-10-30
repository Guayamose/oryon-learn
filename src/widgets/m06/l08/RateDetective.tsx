import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Segmented, Select, Button, Readout, Callout, Legend, RichText, num, type Vec2 } from '@/widgets/kit';
import { AxesGrid, PlotText, decadeTicks, niceTicks, fitLine, sigmoid, type Tick } from './lib';

/*
  Interactivo 1 de m06-l08: el detective de tasas.
  Pregunta: ¿cómo se reconoce el tipo de convergencia mirando solo una curva de error?
  Siete sucesiones de error reales (se calculan al montar, sin datos pegados). El lector cambia de escala (lineal,
  semilogarítmica, log-log y «orden»: e_{k+1} frente a e_k) y ve en cuál queda recta; los ajustes por mínimos cuadrados
  en vivo dan ρ̂, p̂ y q̂ y el R² de cada escala. Después diagnostica y comprueba.
*/

type Kind = 'sub' | 'lin' | 'sup';
type Scale = 'lin' | 'semi' | 'log' | 'order';

interface Case {
  title: string;
  kind: Kind;
  errs: number[];
  /** texto de la solución, con $...$ */
  reveal: string;
}

const KIND_LABEL: Record<Kind, string> = { sub: 'sublineal', lin: 'lineal', sup: 'superlineal' };

const SQ2 = Math.SQRT2;

function buildCases(): Case[] {
  /* 1. GD en una cuadrática con espectro (1, 3, 10, 30) y paso 1/30: f_k = ½ Σ λ_i (1 − ηλ_i)^{2k} */
  const lam = [1, 3, 10, 30];
  const quad = Array.from({ length: 201 }, (_, k) => 0.5 * lam.reduce((s, l) => s + l * Math.pow(1 - l / 30, 2 * k), 0));

  /* 2. GD en f(w) = log(1 + e^{-w}) (un dato separable, sin regularizar), paso 2, desde w = 0 */
  const logi: number[] = [];
  let w = 0;
  for (let k = 0; k <= 1000; k++) {
    logi.push(Math.log1p(Math.exp(-w)));
    w += 2 * sigmoid(-w);
  }

  /* 3. Newton para x² = 2 desde x = 2: e⁺ = e² / (2 (e + √2)) (exacta, sin cancelación) */
  const newton: number[] = [];
  let e = 2 - SQ2;
  while (e > 1e-290 && newton.length < 12) {
    newton.push(e);
    e = (e * e) / (2 * (e + SQ2));
  }

  /* 4. GD en x⁴/4 con paso 0.2 desde x = 1: el gradiente se apaga junto con x */
  const quart: number[] = [];
  let x = 1;
  for (let k = 0; k <= 1000; k++) {
    quart.push(x ** 4 / 4);
    x -= 0.2 * x ** 3;
  }

  /* 5. Bisección: el intervalo se divide por 2 en cada paso */
  const bis = Array.from({ length: 41 }, (_, k) => Math.pow(2, -k));

  /* 6. Secante para x² = 2 desde x₀ = 1, x₁ = 2: e₊ = e e₋ / (e + e₋ + 2√2), con signo (exacta) */
  const sec: number[] = [];
  let ea = 1 - SQ2;
  let eb = 2 - SQ2;
  sec.push(Math.abs(ea), Math.abs(eb));
  while (Math.abs(eb) > 1e-290 && sec.length < 30) {
    const en = (eb * ea) / (eb + ea + 2 * SQ2);
    if (!(Math.abs(en) > 1e-300)) break;
    ea = eb;
    eb = en;
    sec.push(Math.abs(en));
  }

  /* 7. GD en una cuadrática con κ = 500 (espectro 1 y 500, paso 1/500) */
  const ill = Array.from({ length: 801 }, (_, k) => 0.5 * (Math.pow(1 - 1 / 500, 2 * k) + 500 * Math.pow(1 - 1, 2 * k)));

  return [
    {
      title: 'GD, cuadrática con κ = 30',
      kind: 'lin',
      errs: quad,
      reveal: 'GD con paso $1/L$ sobre $\\tfrac12\\vb{x}\\T\\mathrm{diag}(1, 3, 10, 30)\\vb{x}$. **Lineal**: tras un transitorio en que los modos rápidos se apagan, manda el más lento y el error se multiplica por $(1 - 1/30)^2 \\approx 0.934$ en cada paso.',
    },
    {
      title: 'GD, logística sin regularizar',
      kind: 'sub',
      errs: logi,
      reveal: 'GD sobre $\\log(1 + e^{-w})$, la pérdida de un dato bien separado sin $\\ell_2$. **Sublineal**: $w_k$ crece como $\\log k$ y el error es $\\approx 1/(\\eta k)$, una recta de pendiente $-1$ en log-log. No hay $\\mu$: el gradiente se apaga con el error.',
    },
    {
      title: 'Método de Newton para √2',
      kind: 'sup',
      errs: newton,
      reveal: 'Newton para $x^2 = 2$. **Superlineal, de orden 2** (cuadrática): $e_{k+1} = e_k^2 / (2(e_k + \\sqrt2))$, de modo que el número de cifras correctas se duplica en cada paso. En semilog es una curva que se hunde cada vez más deprisa.',
    },
    {
      title: 'GD en x⁴/4',
      kind: 'sub',
      errs: quart,
      reveal: 'GD sobre $x^4/4$ con $\\eta = 0.2$. **Sublineal**: la convexidad es débil ($f\'\'(0) = 0$, $\\mu = 0$ en el mínimo) y $x_k \\approx (2\\eta k)^{-1/2}$, así que $f(x_k) \\approx 1/(16\\eta^2 k^2)$: recta de pendiente $-2$ en log-log, más rápida que $1/k$ pero sin factor de contracción.',
    },
    {
      title: 'Bisección',
      kind: 'lin',
      errs: bis,
      reveal: 'Bisección: la longitud del intervalo se divide por 2 en cada paso, $e_k = 2^{-k}$. **Lineal** con $\\rho = 1/2$: un bit más de precisión por iteración. Recta exacta en semilog.',
    },
    {
      title: 'Método de la secante para √2',
      kind: 'sup',
      errs: sec,
      reveal: 'Secante para $x^2 = 2$ desde $x_0 = 1$, $x_1 = 2$. **Superlineal**, de orden $(1 + \\sqrt5)/2 \\approx 1.618$: $e_{k+1} \\approx C\\,e_k e_{k-1}$. Más lenta que Newton por iteración, pero no necesita derivadas. En la escala «orden» sale una recta de pendiente $\\approx 1.6$.',
    },
    {
      title: 'GD, cuadrática con κ = 500',
      kind: 'lin',
      errs: ill,
      reveal: 'GD con paso $1/L$ y $\\kappa = 500$. **Lineal**, pero con $\\rho = (1 - 1/500)^2 \\approx 0.996$: pasado el primer paso (que apaga el modo rápido), en 800 iteraciones el error apenas se divide por 25. En log-log parece una curva suave que «promete» converger como una potencia; en semilog es una recta perfecta. Lineal no significa rápida.',
    },
  ];
}

const fmtErr = (v: number) => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(3)));
  return v.toExponential(0).replace('e+', 'e').replace('e-', 'e−');
};

const C_DATA = 'var(--viz-1)';
const C_FIT = 'var(--viz-2)';

export default function RateDetective() {
  const cases = useMemo(buildCases, []);
  const [ci, setCi] = useState(0);
  const [scale, setScale] = useState<Scale>('lin');
  const [from, setFrom] = useState(40);
  const [guess, setGuess] = useState<Kind | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ ok: 0, n: 0 });
  const [seen, setSeen] = useState<Record<number, boolean>>({});

  const cs = cases[ci];
  const errs = cs.errs;
  const N = errs.length - 1;
  const k0 = Math.min(N - 3, Math.floor((from / 100) * N));

  const an = useMemo(() => {
    const ks = errs.map((_, k) => k);
    const lo = Math.max(0, k0);
    const sel = ks.filter((k) => k >= lo);
    const semi = fitLine(sel, sel.map((k) => Math.log10(errs[k])));
    const sel1 = sel.filter((k) => k >= 1);
    const logl = fitLine(sel1.map((k) => Math.log10(k)), sel1.map((k) => Math.log10(errs[k])));
    const pairs = sel.filter((k) => k < N && errs[k] > 0 && errs[k + 1] > 0);
    const ord = fitLine(pairs.map((k) => Math.log10(errs[k])), pairs.map((k) => Math.log10(errs[k + 1])));
    const emax = Math.max(...errs);
    const emin = Math.min(...errs.filter((v) => v > 0));
    return { semi, logl, ord, emax, emin, lo };
  }, [errs, k0, N]);

  const lgMax = Math.ceil(Math.log10(an.emax) + 0.15);
  const lgMin = Math.floor(Math.log10(an.emin) - 0.25);

  /* coordenadas transformadas */
  const pts: Vec2[] = useMemo(() => {
    if (scale === 'lin') return errs.map((e, k) => [k, e] as Vec2);
    if (scale === 'semi') return errs.map((e, k) => [k, Math.log10(e)] as Vec2);
    if (scale === 'log') return errs.map((e, k) => [Math.log10(Math.max(k, 1)), Math.log10(e)] as Vec2).filter((_, k) => k >= 1);
    return errs.slice(0, N).map((e, k) => [Math.log10(e), Math.log10(errs[k + 1])] as Vec2);
  }, [errs, scale, N]);

  let xDom: [number, number];
  let yDom: [number, number];
  let xT: Tick[];
  let yT: Tick[];
  let xLab: string;
  let yLab: string;
  if (scale === 'lin') {
    xDom = [0, N];
    yDom = [0, an.emax * 1.06];
    xT = niceTicks(0, N, 5);
    yT = niceTicks(0, an.emax * 1.06, 4, fmtErr);
    xLab = 'iteración k';
    yLab = 'error';
  } else if (scale === 'semi') {
    xDom = [0, N];
    yDom = [lgMin, lgMax];
    xT = niceTicks(0, N, 5);
    yT = decadeTicks(lgMin, lgMax, 7);
    xLab = 'iteración k';
    yLab = 'error (escala log)';
  } else if (scale === 'log') {
    xDom = [-0.04, Math.max(0.5, Math.log10(N)) + 0.05];
    yDom = [lgMin, lgMax];
    xT = decadeTicks(xDom[0], xDom[1], 5);
    yT = decadeTicks(lgMin, lgMax, 7);
    xLab = 'iteración k (escala log)';
    yLab = 'error (escala log)';
  } else {
    xDom = [lgMin, lgMax];
    yDom = [lgMin, lgMax];
    xT = decadeTicks(lgMin, lgMax, 6);
    yT = decadeTicks(lgMin, lgMax, 6);
    xLab = 'eₖ (escala log)';
    yLab = 'eₖ₊₁ (escala log)';
  }

  /* recta de ajuste en la escala activa */
  const fitLinePts: Vec2[] | null = useMemo(() => {
    if (scale === 'semi') {
      const a = an.lo;
      return [[a, an.semi.intercept + an.semi.slope * a], [N, an.semi.intercept + an.semi.slope * N]];
    }
    if (scale === 'log') {
      const a = Math.log10(Math.max(1, an.lo));
      const b = Math.log10(N);
      return [[a, an.logl.intercept + an.logl.slope * a], [b, an.logl.intercept + an.logl.slope * b]];
    }
    if (scale === 'order') {
      const a = Math.log10(an.emin);
      const b = Math.log10(errs[Math.max(an.lo, 0)]);
      return [[a, an.ord.intercept + an.ord.slope * a], [b, an.ord.intercept + an.ord.slope * b]];
    }
    return null;
  }, [scale, an, N, errs]);

  const rho = Math.pow(10, an.semi.slope);
  const p = -an.logl.slope;
  const q = an.ord.slope;
  const bestIsSemi = an.semi.r2 > an.logl.r2;

  const pick = (i: number) => {
    setCi(i);
    setGuess(null);
    setRevealed(false);
  };

  const check = () => {
    if (!guess || revealed) return;
    setRevealed(true);
    setSeen((s) => ({ ...s, [ci]: true }));
    setScore((s) => ({ ok: s.ok + (guess === cs.kind ? 1 : 0), n: s.n + 1 }));
  };

  const reset = () => {
    setCi(0);
    setScale('lin');
    setFrom(40);
    setGuess(null);
    setRevealed(false);
    setScore({ ok: 0, n: 0 });
    setSeen({});
  };

  const scaleHint: Record<Scale, string> = {
    lin: 'En escala lineal casi todas las curvas se parecen: bajan deprisa y luego se pegan al eje. No se distingue nada.',
    semi: 'Semilog: una recta significa $e_k \\approx C\\rho^k$ (lineal). Su pendiente es $\\log_{10}\\rho$.',
    log: 'Log-log: una recta significa $e_k \\approx C k^{-p}$ (sublineal). Su pendiente es $-p$.',
    order: 'Orden: la pendiente de $\\log e_{k+1}$ frente a $\\log e_k$ es el orden $q$. Pegada a la diagonal ($q = 1$): lineal o sublineal; más empinada: superlineal.',
  };

  const verdict = revealed && guess ? (guess === cs.kind ? 'good' : 'warn') : 'info';

  return (
    <Widget
      onReset={reset}
      hint="Cambia de escala hasta que la curva se vuelva una recta, mueve «Ajustar desde» para separar el transitorio de la tasa asintótica y emite tu diagnóstico."
      controls={
        <>
          <Select label="Caso" value={String(ci)} options={cases.map((_, i) => ({ value: String(i), label: `Caso ${i + 1}${seen[i] ? ' ✓' : ''}` }))} onChange={(v) => pick(Number(v))} />
          <Segmented<Scale>
            label="Escala"
            value={scale}
            onChange={setScale}
            options={[
              { value: 'lin', label: 'Lineal' },
              { value: 'semi', label: 'Semilog' },
              { value: 'log', label: 'Log-log' },
              { value: 'order', label: 'Orden' },
            ]}
          />
          <Slider label="Ajustar desde (% del recorrido)" value={from} min={0} max={90} step={5} onChange={setFrom} format={(v) => `${v} %`} color={C_FIT} />
          <Segmented<Kind>
            label="Mi diagnóstico"
            value={guess ?? ('' as Kind)}
            onChange={(g) => {
              setGuess(g);
              setRevealed(false);
            }}
            options={[
              { value: 'sub', label: 'Sublineal' },
              { value: 'lin', label: 'Lineal' },
              { value: 'sup', label: 'Superlineal' },
            ]}
          />
          <Button variant="primary" onClick={check} disabled={!guess || revealed}>
            Comprobar
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$R^2$ en semilog" value={num(an.semi.r2, 4)} emphasis={bestIsSemi} />
          <Readout label="$R^2$ en log-log" value={num(an.logl.r2, 4)} emphasis={!bestIsSemi} />
          <Readout label={String.raw`$\hat\rho$ (pendiente semilog)`} value={num(rho, 4)} color={C_FIT} />
          <Readout label={String.raw`$\hat p$ (pendiente log-log)`} value={num(p, 2)} />
          <Readout label={String.raw`$\hat q$ (orden)`} value={num(q, 2)} />
          <Readout label="Aciertos" value={`${score.ok} de ${score.n}`} />
          <Callout tone={verdict}>
            <RichText
              text={
                revealed
                  ? `**${cs.title}.** ${guess === cs.kind ? 'Correcto.' : `Era ${KIND_LABEL[cs.kind]}, no ${KIND_LABEL[guess as Kind]}.`} ${cs.reveal}`
                  : scaleHint[scale]
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={xDom} y={yDom} equal={false} height={400} grid={false} axes={false} ticks={false} margin={{ left: 46, right: 14, top: 24, bottom: 34 }} ariaLabel="Curva de error de un método iterativo en la escala elegida">
        <AxesGrid xTicks={xT} yTicks={yT} xLabel={xLab} yLabel={yLab} />
        {scale === 'order' && <Segment from={[yDom[0], yDom[0]]} to={[yDom[1], yDom[1]]} color="var(--ink-3)" width={1.25} dashed />}
        {scale === 'order' && <PlotText at={[yDom[0] + 0.62 * (yDom[1] - yDom[0]), yDom[0] + 0.62 * (yDom[1] - yDom[0])]} offset={[34, -12]} style={{ fill: 'var(--ink-3)', fontSize: 11 }}>{'y = x (q = 1)'}</PlotText>}
        <Curve points={pts} color={C_DATA} width={2.75} />
        {pts.length <= 45 && pts.map((pt, i) => <PointMark key={i} at={pt} color={C_DATA} r={3.5} />)}
        {fitLinePts && <Curve points={fitLinePts} color={C_FIT} width={2.25} dashed />}
        {fitLinePts && <PointMark at={fitLinePts[0]} color={C_FIT} r={5} hollow />}
      </Plot>
      <div style={{ margin: '0.35rem 0' }}>
        <Legend
          items={[
            { label: 'sucesión de errores', color: C_DATA, kind: 'line' },
            ...(scale === 'lin' ? [] : [{ label: 'recta de mínimos cuadrados (desde el punto de ajuste)', color: C_FIT, kind: 'dash' as const }]),
          ]}
        />
      </div>
    </Widget>
  );
}
