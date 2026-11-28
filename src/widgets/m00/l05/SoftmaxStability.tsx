import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useElementWidth } from './lib';

/*
  Softmax ingenua frente a estable.
  Pregunta: ¿por qué hay que restar el máximo antes de exponenciar?
  Los logits son z = s·b + c, con una forma base b fija, una escala s y un desplazamiento c. La softmax es
  invariante por desplazamiento, así que la versión estable no cambia al mover c; la ingenua desborda (inf/inf
  = nan) cuando el máximo pasa de ~88.7 en float32 o ~709.8 en float64, y se queda en 0/0 = nan cuando todos los
  logits son muy negativos. La aritmética float32 se emula con Math.fround en cada operación.
*/

const BASE = [2.0, 1.0, 0.1, -0.5, 1.5];
const K = BASE.length;
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)'];
const SCALES = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 400];
const I_S = 1;
const I_C = 0;

type DT = 'float32' | 'float64';

function arith(dt: DT) {
  const r = dt === 'float32' ? Math.fround : (x: number) => x;
  return {
    r,
    exp: (x: number) => r(Math.exp(r(x))),
    log: (x: number) => r(Math.log(r(x))),
    div: (a: number, b: number) => r(a / b),
    sub: (a: number, b: number) => r(a - b),
    add: (a: number, b: number) => r(a + b),
    sum: (v: number[]) => v.reduce((acc, x) => r(acc + x), 0),
  };
}

const show = (x: number, digits = 3) => {
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '−inf';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const s = a >= 1e5 || a < 1e-3 ? x.toExponential(2) : x.toFixed(digits);
  return s.replace('-', '−');
};

export default function SoftmaxStability({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [iS, setIS] = useState(I_S);
  const [c, setC] = useState(I_C);
  const [dt, setDt] = useState<DT>('float32');
  const [ref, w] = useElementWidth<HTMLDivElement>(600);
  const narrow = w < 480;

  const s = SCALES[iS];
  const A = arith(dt);
  const z = BASE.map((b) => A.r(s * b + c));
  const m = Math.max(...z);
  // ingenua
  const ez = z.map(A.exp);
  const S = A.sum(ez);
  const pNaive = ez.map((e) => A.div(e, S));
  const lseNaive = A.log(S);
  // estable
  const ez2 = z.map((x) => A.exp(A.sub(x, m)));
  const S2 = A.sum(ez2);
  const pStable = ez2.map((e) => A.div(e, S2));
  const lseStable = A.add(m, A.log(S2));
  const naiveBad = pNaive.some((p) => !Number.isFinite(p));
  const over = ez.some((e) => e === Infinity);
  const under = S === 0;
  const limit = dt === 'float32' ? 88.72 : 709.78;

  const W = narrow ? 380 : 600;
  const H = narrow ? 290 : 300;
  const padL = 46;
  const colW = (W - padL - 10) / K;
  const panelH = (H - 24 - 40 - 6) / 2;
  const bar = (row: 0 | 1, k: number, p: number) => {
    const y0 = 24 + row * (panelH + 40);
    const x = padL + k * colW + colW * 0.18;
    const bw = colW * 0.64;
    const bad = !Number.isFinite(p);
    const h = bad ? panelH - 18 : Math.max(0.5, p * (panelH - 18));
    return (
      <g key={`${row}-${k}`}>
        <rect
          x={x.toFixed(2)}
          y={(y0 + panelH - h).toFixed(2)}
          width={bw.toFixed(2)}
          height={h.toFixed(2)}
          rx={3}
          fill={bad ? 'url(#nanHatch)' : COLORS[k]}
          stroke={bad ? 'var(--viz-8)' : 'none'}
          strokeWidth={bad ? 1.5 : 0}
          opacity={bad ? 1 : 0.9}
        />
        <text x={(x + bw / 2).toFixed(2)} y={(y0 + panelH - h - 5).toFixed(2)} textAnchor="middle" fontSize={12} fill={bad ? 'var(--danger-ink)' : 'var(--ink)'} fontWeight={bad ? 700 : 500} style={{ fontFamily: 'var(--font-mono)' }}>
          {bad ? 'nan' : p.toFixed(3)}
        </text>
      </g>
    );
  };
  const rowLabel = (row: 0 | 1, text: string) => {
    const y0 = 24 + row * (panelH + 40);
    return (
      <g>
        <line x1={padL} x2={W - 10} y1={(y0 + panelH).toFixed(2)} y2={(y0 + panelH).toFixed(2)} stroke="var(--viz-axis)" strokeWidth={1} />
        <text x={padL} y={(y0 - 6).toFixed(2)} fontSize={12.5} fill="var(--ink-2)" fontWeight={600}>
          {text}
        </text>
        <text x={padL - 8} y={(y0 + panelH + 4).toFixed(2)} textAnchor="end" fontSize={11} fill="var(--ink-3)">
          0
        </text>
        <text x={padL - 8} y={(y0 + 22).toFixed(2)} textAnchor="end" fontSize={11} fill="var(--ink-3)">
          1
        </text>
      </g>
    );
  };

  return (
    <Widget locale={locale}
      hint={en ? "Increase the scale or shift the logits until naive softmax fails. Switch to float64 to see how the limit moves." : "Sube la escala o desplaza los logits hasta que la versión ingenua se rompa. Cambia a float64: el límite se mueve, pero existe."}
      onReset={() => {
        setIS(I_S);
        setC(I_C);
        setDt('float32');
      }}
      controls={
        <>
          <Segmented
            label={en ? "Type" : "Tipo"}
            value={dt}
            onChange={setDt}
            options={[
              { value: 'float32', label: 'float32' },
              { value: 'float64', label: 'float64' },
            ]}
          />
          <Slider label={en ? "Scale $s$" : "Escala $s$"} value={iS} min={0} max={SCALES.length - 1} step={1} onChange={setIS} format={(i) => `× ${SCALES[i]}`} color="var(--viz-1)" />
          <Slider label={en ? "Shift $c$" : "Desplazamiento $c$"} value={c} min={-1000} max={1000} step={10} onChange={setC} format={(v) => (v < 0 ? `−${-v}` : String(v))} color="var(--viz-2)" />
        </>
      }
      readouts={
        <>
          <Readout label="$\max_k z_k$" value={show(m, 2)} />
          <Readout label={en ? "$\\sum_k e^{z_k}$ (naive)" : "$\\sum_k e^{z_k}$ (ingenua)"} value={show(S)} color={over || under ? 'var(--viz-8)' : undefined} />
          <Readout label="$\sum_k e^{z_k - \max z}$" value={show(S2)} />
          <Readout label={en ? "naive logsumexp" : "logsumexp ingenuo"} value={show(lseNaive)} />
          <Readout label={en ? "stable logsumexp" : "logsumexp estable"} value={show(lseStable)} emphasis />
          {naiveBad ? (
            <Callout tone="warn">
              <RichText
                text={
                  over
                    ? (en ? `At least one $z_k$ exceeds ${limit}, and $e^{z_k}$ overflows to inf in ${dt}. Then inf/inf = nan.` : `Algún $z_k$ pasa de ${limit} y $e^{z_k}$ desborda a inf en ${dt}: inf/inf = nan.`)
                    : (en ? `Every $e^{z_k}$ underflows to 0, so 0/0 = nan.` : `Todos los $e^{z_k}$ se quedan en 0 (subdesbordamiento): 0/0 = nan.`)
                }
              />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? "Both implementations agree. Moving $c$ leaves the stable one unchanged because softmax is shift invariant." : "Las dos versiones coinciden. Mueve $c$: la estable no cambia, porque la softmax es invariante por desplazamiento."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ padding: '0.2rem 0.25rem 0.3rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${K}, minmax(0, 1fr))`, gap: 4, marginLeft: `${(padL / W) * 100}%`, marginRight: `${(10 / W) * 100}%`, marginBottom: 6 }}>
          {z.map((v, k) => (
            <div key={k} style={{ textAlign: 'center', minWidth: 0 }}>
              <div style={{ fontSize: 13, color: 'var(--ink-3)' }}>
                <RichText text={`$z_{${k + 1}}$`} />
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: narrow ? 10.5 : 12, fontWeight: 600, color: v > limit ? 'var(--danger-ink)' : 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{show(v, 1)}</div>
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', height: 'auto' }} role="img" aria-label={en ? "Naive and stable softmax probabilities" : "Probabilidades de la softmax ingenua y de la estable"}>
          <defs>
            <pattern id="nanHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="8" height="8" fill="color-mix(in srgb, var(--viz-8) 12%, transparent)" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="var(--viz-8)" strokeWidth="3" opacity="0.55" />
            </pattern>
          </defs>
          {rowLabel(0, (en ? "Naive: exp(z) / sum(exp(z))" : "Ingenua: exp(z) / sum(exp(z))"))}
          {rowLabel(1, (en ? "Stable: exp(z − max z) / sum(exp(z − max z))" : "Estable: exp(z − max z) / sum(exp(z − max z))"))}
          {pNaive.map((p, k) => bar(0, k, p))}
          {pStable.map((p, k) => bar(1, k, p))}
        </svg>
        <div style={{ marginTop: 4 }}>
          <Legend items={BASE.map((_, k) => ({ label: `${en ? 'class' : 'clase'} ${k + 1}`, color: COLORS[k], kind: 'area' as const }))} />
        </div>
      </div>
    </Widget>
  );
}
