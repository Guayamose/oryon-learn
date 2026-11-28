import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, ControlGroup, Readout, Callout, RichText, Player, LineChart, useStepper, useWidth, rng, r2 } from '@/widgets/kit';
import { grp, maxOf, throwBalls } from './lib';

/*
  Interactivo 2 de m08-l23: una elección frente a dos.
  Pregunta: ¿cuánto baja la carga máxima si cada bola mira d cajas y se queda con la menos llena?
  Arriba, n bolas en n cajas lanzadas una a una con el mismo flujo de números aleatorios para d = 1, 2, 3 (acoplamiento):
  la bola actual marca sus d candidatas. Abajo, la carga máxima medida al crecer n hasta 10⁶ (media de 3 tandas,
  calculada en el navegador) frente a ln n / ln ln n y ln ln n / ln d, y la fracción de cajas con carga ≥ k a n = 10⁵:
  cola de Poisson con una elección, caída doblemente exponencial con dos.
*/

const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];
const N_GRID = [10, 32, 100, 316, 1000, 3162, 10000, 31623, 100000, 316228, 1000000];
const REPS = 3;
const SUPD: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶' };
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  return Math.abs(Math.log10(v) - e) < 0.01 ? `10${String(e).split('').map((c) => SUPD[c] ?? c).join('')}` : '';
};

interface Meas {
  n: number;
  max: [number, number, number];
  tails?: number[][];
}

export default function TwoChoicesLoad({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [n, setN] = useState(60);
  const [seed, setSeed] = useState(5);
  const [mseed, setMseed] = useState(1);
  const [meas, setMeas] = useState<Meas[]>([]);
  const [ref, W] = useWidth<HTMLDivElement>(620, 260);

  // flujo común: la bola b mira las cajas cand[b][0..2]; con d elecciones usa las d primeras
  const sim = useMemo(() => {
    const R = rng(seed);
    const cand = Array.from({ length: n }, () => [0, 1, 2].map(() => Math.floor(R.uniform() * n)));
    const placeOf = [1, 2, 3].map((d) => {
      const load = new Array(n).fill(0);
      return cand.map((c) => {
        let best = c[0];
        for (let j = 1; j < d; j++) if (load[c[j]] < load[best]) best = c[j];
        load[best]++;
        return best;
      });
    });
    return { cand, placeOf };
  }, [n, seed]);

  const stepper = useStepper(n + 1, { interval: 55, startAtEnd: true });
  const t = Math.min(stepper.step, n);
  const loads = sim.placeOf.map((pl) => {
    const l = new Array(n).fill(0);
    for (let b = 0; b < t; b++) l[pl[b]]++;
    return l;
  });
  const finalMax1 = useMemo(() => {
    const l = new Array(n).fill(0);
    for (const b of sim.placeOf[0]) l[b]++;
    return maxOf(l);
  }, [sim, n]);
  const scaleMax = Math.max(4, finalMax1);
  const cur = t > 0 ? t - 1 : -1;

  // medición progresiva hasta 10⁶ (solo en el cliente)
  useEffect(() => {
    let cancelled = false;
    setMeas([]);
    let i = 0;
    const R = rng(1000 + mseed);
    const work = () => {
      if (cancelled || i >= N_GRID.length) return;
      const nn = N_GRID[i];
      const max: [number, number, number] = [0, 0, 0];
      let tails: number[][] | undefined;
      for (let d = 1; d <= 3; d++) {
        let acc = 0;
        for (let r = 0; r < REPS; r++) {
          const l = throwBalls(nn, nn, d, R.uniform);
          const m = maxOf(l);
          acc += m;
          if (nn === 100000 && r === 0) {
            const cnt = new Array(m + 2).fill(0);
            for (let k = 0; k < l.length; k++) cnt[l[k]]++;
            const tail: number[] = [];
            let s = 0;
            for (let k = cnt.length - 1; k >= 0; k--) {
              s += cnt[k];
              tail[k] = s / nn;
            }
            tails = tails ?? [];
            tails[d - 1] = tail;
          }
        }
        max[d - 1] = acc / REPS;
      }
      const row: Meas = { n: nn, max, tails };
      setMeas((prev) => [...prev, row]);
      i++;
      window.setTimeout(work, 30);
    };
    const id = window.setTimeout(work, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [mseed]);

  const RH = 70;
  const gap = 10;
  const unit = (RH - 28) / scaleMax;
  const bw = (W - 2) / n;

  const rows = [0, 1, 2].map((di) => {
    const l = loads[di];
    const mx = maxOf(l);
    const y0 = di * (RH + gap);
    const base = y0 + RH - 4;
    const chosen = cur >= 0 ? sim.placeOf[di][cur] : -1;
    return (
      <g key={di}>
        <rect x={0} y={y0} width={W} height={RH} rx={6} fill="var(--surface-2)" opacity={0.6} />
        {l.map((v, b) => (
          <rect key={b} x={r2(1 + b * bw + bw * 0.12)} y={r2(base - v * unit)} width={r2(Math.max(1, bw * 0.76))} height={r2(v * unit)} rx={1} fill={COLORS[di]} opacity={b === chosen && stepper.playing ? 1 : 0.78} />
        ))}
        {cur >= 0 &&
          sim.cand[cur].slice(0, di + 1).map((c, j) => (
            <path key={j} d={`M${r2(1 + c * bw + bw / 2)},${r2(base + 1)} l-4,6 h8 z`} fill={c === chosen ? 'var(--ink)' : 'var(--ink-3)'} />
          ))}
        <line x1={0} x2={W} y1={r2(base - mx * unit)} y2={r2(base - mx * unit)} stroke={COLORS[di]} strokeWidth={1.2} strokeDasharray="4 3" />
        <text x={8} y={y0 + 15} fontSize={11.5} fontWeight={650} fill="var(--ink-2)">{`d = ${di + 1}`}</text>
        <text x={W - 6} y={r2(base - mx * unit - 4)} textAnchor="end" fontSize={11} fontFamily="var(--font-mono)" fill="var(--ink-2)">{`${en ? 'max' : 'máx'} ${mx}`}</text>
      </g>
    );
  });

  const done = meas.length === N_GRID.length;
  const last = meas[meas.length - 1];
  const tailRow = meas.find((m) => m.tails);
  const theory = (d: number) =>
    N_GRID.map((x) => {
      const ll = Math.log(Math.log(x));
      return [x, d === 1 ? Math.log(x) / ll : ll / Math.log(d)] as [number, number];
    }).filter((p) => p[0] >= 100);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setN(60);
        setSeed(5);
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      hint={en ? 'Play the placement: triangles below each row are the bins inspected by the current ball. Below, maximum load is measured live up to one million balls.' : 'Reproduce el lanzamiento: los triángulos bajo cada fila son las cajas que mira la bola actual. Abajo, la carga máxima se mide en directo hasta un millón de bolas.'}
      controls={
        <>
          <ControlGroup title={en ? 'Placement' : 'Lanzamiento'}>
            <Slider
              label={en ? '$n$ balls in $n$ bins' : '$n$ bolas en $n$ cajas'}
              value={n}
              min={20}
              max={160}
              step={10}
              format={(x) => String(x)}
              onChange={(x) => {
                setN(x);
                stepper.setPlaying(false);
                stepper.setStep(Number.MAX_SAFE_INTEGER);
              }}
            />
            <Button
              onClick={() => {
                setSeed((s) => s + 1);
                stepper.setStep(0);
                stepper.setPlaying(true);
              }}
            >
              {en ? 'Another batch' : 'Otra tanda'}
            </Button>
          </ControlGroup>
          <ControlGroup title={en ? 'Measurement' : 'Medición'}>
            <Button onClick={() => setMseed((s) => s + 1)} disabled={!done}>
              {en ? 'Measure again' : 'Medir otra vez'}
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Maximum load with n = ${n} (d = 1, 2, 3)` : `Carga máxima con n = ${n} (d = 1, 2, 3)`} value={loads.map((l) => maxOf(l)).join(' · ')} emphasis />
          <Readout label={en ? 'Balls placed' : 'Bolas lanzadas'} value={`${t} / ${n}`} />
          {last && <Readout label={en ? `Measured at n = ${grp(last.n)}` : `Medida a n = ${grp(last.n)}`} value={last.max.map((m) => m.toFixed(1)).join(' · ')} />}
          {last && last.n >= 100 && (
            <Readout
              label={en ? 'Theoretical order: $\\ln n \\,/\\, \\ln\\ln n$, $\\ln\\ln n \\,/\\, \\ln 2$, $\\ln\\ln n \\,/\\, \\ln 3$' : 'Orden teórico: $\\ln n \\,/\\, \\ln\\ln n$, $\\ln\\ln n \\,/\\, \\ln 2$, $\\ln\\ln n \\,/\\, \\ln 3$'}
              value={[Math.log(last.n) / Math.log(Math.log(last.n)), Math.log(Math.log(last.n)) / Math.log(2), Math.log(Math.log(last.n)) / Math.log(3)].map((v) => v.toFixed(1)).join(' · ')}
            />
          )}
          <Callout tone={done ? 'good' : 'info'}>
            <RichText text={en ? (done ? 'Measurement complete. With one choice, maximum load keeps rising; with two, it barely moves from 3 to 4 between a thousand and a million bins.' : `Measuring in the browser: n = ${grp(N_GRID[meas.length] ?? 0)}...`) : (done ? 'Medición completa. Con una elección la carga máxima sigue subiendo; con dos, apenas se mueve de 3 a 4 entre mil y un millón de cajas.' : `Midiendo en el navegador: n = ${grp(N_GRID[meas.length] ?? 0)}...`)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={3 * RH + 2 * gap} viewBox={`0 0 ${W} ${3 * RH + 2 * gap}`} role="img" aria-label={en ? 'Bin loads with one, two and three choices' : 'Cargas de las cajas con una, dos y tres elecciones'} style={{ display: 'block', maxWidth: '100%' }}>
          {rows}
        </svg>
        <Player locale={locale} stepper={stepper} label={(k) => `${k} ${en ? 'balls' : 'bolas'}`} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))', gap: '0.5rem 1rem', marginTop: '0.6rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>{en ? 'Maximum load as n grows (mean of 3 batches)' : 'Carga máxima al crecer n (media de 3 tandas)'}</div>
          <LineChart
            height={250}
            endDots={false}
            hover={done}
            x={{ label: en ? 'n (balls = bins)' : 'n (bolas = cajas)', domain: [10, 1e6], log: true, format: pow10 }}
            y={{ label: en ? 'maximum load' : 'carga máxima', domain: [0, 11], ticks: 6 }}
            series={[
              ...[0, 1, 2].map((di) => ({ name: `d = ${di + 1}`, color: COLORS[di], points: meas.map((m) => [m.n, m.max[di]] as [number, number]) })),
              ...[1, 2, 3].map((d) => ({ name: d === 1 ? 'ln n / ln ln n' : `ln ln n / ln ${d}`, color: COLORS[d - 1], dashed: true, points: theory(d) })),
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>{en ? 'Fraction of bins with load ≥ k, n = 10⁵' : 'Fracción de cajas con carga ≥ k, n = 10⁵'}</div>
          <LineChart
            height={250}
            endDots={false}
            hover={!!tailRow}
            x={{ label: 'k', domain: [0, 9], ticks: 9, format: (v) => String(Math.round(v)) }}
            y={{ label: en ? 'fraction' : 'fracción', domain: [1e-5, 1], log: true, format: (v) => pow10(v) || '' }}
            series={
              tailRow?.tails
                ? tailRow.tails.map((tl, di) => ({ name: `d = ${di + 1}`, color: COLORS[di], points: tl.map((f, k) => [k, f] as [number, number]).filter((p) => p[1] > 0) }))
                : [{ name: en ? 'measuring' : 'midiendo', color: 'var(--ink-3)', points: [] }]
            }
          />
        </div>
      </div>
    </Widget>
  );
}
