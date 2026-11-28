import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, RichText, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, tCdf, tQuantile, f2, pfmt, COL } from './lib';

/*
  Interactivo 2 de m05-l26: lo que dicen (y no dicen) las barras de error.
  Dos grupos con media m_i, desviación típica s_i y tamaño n_i. El usuario arrastra las medias y elige qué dibujan las barras:
  desviación típica (DT), error estándar (EE = s/√n) o intervalo t del 95 %.
  Test de diferencia: t de Welch, t = d / √(EE1² + EE2²).
  Las barras de cada tipo dejan de solaparse cuando |d| supera h1 + h2 (suma de semianchuras); el test es significativo cuando
  |d| supera t_c · √(EE1² + EE2²). Los dos umbrales casi nunca coinciden, y el mapa de la derecha los pone sobre la misma escala.
*/

type Bar = 'sd' | 'se' | 'ci';
const DEFAULTS = { m1: 10, m2: 12, s1: 2.5, s2: 2.5, n: 15, bar: 'ci' as Bar, data: true };
const BAR_NAME: Record<Bar, string> = { sd: 'DT', se: 'EE', ci: 'IC 95 %' };
const BAR_COL: Record<Bar, string> = { sd: 'var(--viz-4)', se: 'var(--viz-7)', ci: 'var(--viz-3)' };
const ZMAX = 6;
const YLO = 0;
const YHI = 20;

/** Muestra estandarizada (media 0, desviación típica 1 exactas) de n valores. */
function standardized(n: number, seed: number) {
  const r = rng(seed);
  const v: number[] = [];
  for (let i = 0; i < n; i++) v.push(r.normal());
  const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  const jit = v.map(() => r.uniform() - 0.5);
  return { z: v.map((x) => (x - m) / sd), jit };
}

export default function ErrorBarsOverlap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<Bar, string> = en ? { sd: 'SD', se: 'SE', ci: '95% CI' } : BAR_NAME;
  const narrow = useNarrow();
  const [m1, setM1] = useState(DEFAULTS.m1);
  const [m2, setM2] = useState(DEFAULTS.m2);
  const [s1, setS1] = useState(DEFAULTS.s1);
  const [s2, setS2] = useState(DEFAULTS.s2);
  const [n, setN] = useState(DEFAULTS.n);
  const [bar, setBar] = useState<Bar>(DEFAULTS.bar);
  const [data, setData] = useState(DEFAULTS.data);
  const [drag, setDrag] = useState<0 | 1 | 2>(0);
  const svgBox = useRef<HTMLDivElement | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(540, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 260);

  const g1 = useMemo(() => standardized(n, 11), [n]);
  const g2 = useMemo(() => standardized(n, 12), [n]);

  const se1 = s1 / Math.sqrt(n);
  const se2 = s2 / Math.sqrt(n);
  const seD = Math.sqrt(se1 * se1 + se2 * se2);
  const d = m2 - m1;
  const t = d / seD;
  const df = (se1 * se1 + se2 * se2) ** 2 / ((se1 ** 4) / (n - 1) + (se2 ** 4) / (n - 1));
  const p = 2 * (1 - tCdf(Math.abs(t), df));
  const tc = tQuantile(0.975, df);
  const tOne = tQuantile(0.975, n - 1);
  const half = (b: Bar, s: number) => (b === 'sd' ? s : b === 'se' ? s / Math.sqrt(n) : (tOne * s) / Math.sqrt(n));
  const h1 = half(bar, s1);
  const h2 = half(bar, s2);
  const overlap = Math.abs(d) < h1 + h2;
  const sig = p < 0.05;
  const thr = (b: Bar) => (half(b, s1) + half(b, s2)) / seD;
  const ovAll = (['sd', 'se', 'ci'] as Bar[]).map((b) => (Math.abs(d) < half(b, s1) + half(b, s2) ? (en ? 'yes' : 'sí') : 'no')).join(' | ');

  /* panel izquierdo */
  const mP = { l: 40, r: 12, t: 14, b: 34 };
  const hP = narrow ? 300 : 340;
  const sy = scaleOf(YLO, YHI, hP - mP.b, mP.t);
  const syInv = invScaleOf(YLO, YHI, hP - mP.b, mP.t);
  const x1 = mP.l + 0.3 * (wA - mP.l - mP.r);
  const x2 = mP.l + 0.7 * (wA - mP.l - mP.r);
  const clampM = (v: number) => Math.max(1.5, Math.min(YHI - 1.5, v));

  const onMove = (e: React.PointerEvent) => {
    if (!drag || !svgBox.current) return;
    const rect = svgBox.current.getBoundingClientRect();
    const py = ((e.clientY - rect.top) * hP) / rect.height;
    const v = Math.round(clampM(syInv(py)) * 20) / 20;
    if (drag === 1) setM1(v);
    else setM2(v);
  };

  const drawGroup = (cx: number, m: number, h: number, col: string, g: { z: number[]; jit: number[] }, s: number, id: 1 | 2) => (
    <g key={id}>
      {data &&
        g.z.map((zz, i) => (
          <circle key={i} cx={Math.round((cx + g.jit[i] * 46) * 100) / 100} cy={sy(m + s * zz)} r={narrow ? 2.2 : 2.7} fill={col} fillOpacity={0.3} />
        ))}
      <line x1={cx} x2={cx} y1={sy(m - h)} y2={sy(m + h)} stroke={BAR_COL[bar]} strokeWidth={3.2} strokeLinecap="round" />
      <line x1={cx - 9} x2={cx + 9} y1={sy(m + h)} y2={sy(m + h)} stroke={BAR_COL[bar]} strokeWidth={3.2} strokeLinecap="round" />
      <line x1={cx - 9} x2={cx + 9} y1={sy(m - h)} y2={sy(m - h)} stroke={BAR_COL[bar]} strokeWidth={3.2} strokeLinecap="round" />
      <circle
        cx={cx}
        cy={sy(m)}
        r={8}
        fill={col}
        stroke="var(--viz-surface)"
        strokeWidth={2}
        style={{ cursor: 'ns-resize', touchAction: 'none' }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDrag(id);
        }}
        onPointerUp={() => setDrag(0)}
        onPointerCancel={() => setDrag(0)}
      />
    </g>
  );

  /* mapa de umbrales */
  const mM = { l: narrow ? 52 : 60, r: 14, t: 10, b: 38 };
  const hM = 196;
  const sxM = scaleOf(0, ZMAX, mM.l, wB - mM.r);
  const rowY = (i: number) => 34 + i * 40;
  const rows: Bar[] = ['sd', 'se', 'ci'];
  const az = Math.min(Math.abs(t), ZMAX);

  const verdictEn = sig && overlap
    ? { tone: 'warn' as const, text: `**Significant despite overlapping bars.** $|t| = ${f2(Math.abs(t), 2)}$ and $p = ${pfmt(p)}$, but ${names[bar]} bars overlap. Overlap does not imply nonsignificance.` }
    : !sig && !overlap
      ? { tone: 'warn' as const, text: `**Separate bars but not significant.** $p = ${pfmt(p)}$ even though ${names[bar]} bars do not overlap. Separation alone does not establish a difference.` }
      : sig
        ? bar === 'se'
          ? { tone: 'good' as const, text: `**They agree.** Separate ${names[bar]} bars and $p = ${pfmt(p)}$: the visual reading works here by chance, not as a rule.` }
          : bar === 'ci'
            ? { tone: 'good' as const, text: `**They agree.** Separate ${names[bar]} bars and $p = ${pfmt(p)}$: nonoverlapping 95% CIs do imply significance, but overlapping CIs do not imply nonsignificance.` }
            : { tone: 'good' as const, text: `**They agree.** Separate ${names[bar]} bars and $p = ${pfmt(p)}$: separating standard deviations requires a very large difference relative to standard error. These bars describe data spread, not precision of means.` }
        : { tone: 'good' as const, text: `**They agree.** Overlapping ${names[bar]} bars and $p = ${pfmt(p)}$: no evidence of a difference.` };
  const verdict = sig && overlap
    ? { tone: 'warn' as const, text: `**Significativo con las barras solapadas.** $|t| = ${f2(Math.abs(t), 2)}$ y $p = ${pfmt(p)}$, pero las barras de ${BAR_NAME[bar]} se tocan. Solapar no equivale a no significar.` }
    : !sig && !overlap
      ? { tone: 'warn' as const, text: `**Barras separadas y no significativo.** $p = ${pfmt(p)}$ aunque las barras de ${BAR_NAME[bar]} no se solapan. Dos barras de ${BAR_NAME[bar]} separadas no bastan para concluir que hay diferencia.` }
      : sig
        ? bar === 'se'
          ? { tone: 'good' as const, text: `**Coinciden.** Barras de ${BAR_NAME[bar]} separadas y $p = ${pfmt(p)}$: aquí la lectura visual acierta, pero por casualidad del umbral, no por una regla.` }
          : bar === 'ci'
            ? { tone: 'good' as const, text: `**Coinciden.** Barras de ${BAR_NAME[bar]} separadas y $p = ${pfmt(p)}$: que dos IC al 95 % no se toquen sí implica significación. Lo que falla es la lectura contraria: que se solapen no implica que no lo sea.` }
            : { tone: 'good' as const, text: `**Coinciden.** Barras de ${BAR_NAME[bar]} separadas y $p = ${pfmt(p)}$: para separar dos desviaciones típicas hace falta una diferencia enorme frente al error estándar. Pero esas barras describen la dispersión de los datos, no la precisión de las medias.` }
        : { tone: 'good' as const, text: `**Coinciden.** Barras de ${BAR_NAME[bar]} solapadas y $p = ${pfmt(p)}$: no hay evidencia de diferencia.` };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setM1(DEFAULTS.m1);
        setM2(DEFAULTS.m2);
        setS1(DEFAULTS.s1);
        setS2(DEFAULTS.s2);
        setN(DEFAULTS.n);
        setBar(DEFAULTS.bar);
        setData(DEFAULTS.data);
      }}
      hint={en ? "Drag the large points (means) vertically and change the bar type. Find the difference where the test crosses $p = 0.05$ and compare it with where each type of bar stops overlapping." : "Arrastra verticalmente los puntos grandes (las medias) y cambia el tipo de barra. Busca la diferencia en la que el test cruza $p = 0.05$ y compara con el momento en que las barras de cada tipo dejan de tocarse."}
      controls={
        <>
          <Segmented<Bar>
            label={en ? "What the bars show" : "Qué dibujan las barras"}
            value={bar}
            onChange={setBar}
            options={[
              { value: 'sd', label: en ? 'Standard deviation' : 'Desv. típica' },
              { value: 'se', label: en ? 'Standard error' : 'Error estándar' },
              { value: 'ci', label: en ? '95% CI' : 'IC 95 %' },
            ]}
          />
          <Slider label={en ? "Size of each group $n$" : "Tamaño de cada grupo $n$"} value={n} min={4} max={100} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Group 1 standard deviation, $s_1$" : "Desviación típica del grupo 1, $s_1$"} value={s1} min={0.5} max={5} step={0.1} onChange={setS1} format={(v) => f2(v, 1)} color={COL.a} />
          <Slider label={en ? "Group 2 standard deviation, $s_2$" : "Desviación típica del grupo 2, $s_2$"} value={s2} min={0.5} max={5} step={0.1} onChange={setS2} format={(v) => f2(v, 1)} color={COL.b} />
          <Toggle label={en ? "Show individual data" : "Mostrar los datos individuales"} checked={data} onChange={setData} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Difference $d = m_2 - m_1$ | standard error of $d$" : "Diferencia $d = m_2 - m_1$ | error estándar de $d$"} value={`${f2(d, 2)} | ${f2(seD, 2)}`} />
          <Readout label={en ? "Welch $t$ statistic | degrees of freedom" : "Estadístico $t$ de Welch | grados de libertad"} value={`${f2(t, 2)} | ${f2(df, 1)}`} />
          <Readout label={en ? "Two-sided $p$-value" : "Valor $p$ bilateral"} value={pfmt(p)} emphasis />
          <Readout label={en ? "Overlap? SD | SE | 95% CI" : "¿Se solapan? DT | EE | IC 95 %"} value={ovAll} />
          <Readout label={en ? "Bars separate at $|d|$ ≥" : "Barras se separan a $|d|$ ≥"} value={`${f2(h1 + h2, 2)} (${f2(thr(bar), 2)} ${en ? "standard errors of d" : "errores estándar de d"})`} color={BAR_COL[bar]} />
          <Callout tone={verdict.tone}>
            <RichText text={en ? verdictEn.text : verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Two groups with ${names[bar]} bars` : `Dos grupos con barras de ${names[bar]}`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <div ref={svgBox} onPointerMove={onMove} style={{ minWidth: 0 }}>
              <Frame width={wA} height={hP} m={mP} sx={scaleOf(0, 1, mP.l, wA - mP.r)} sy={sy} xTicks={[]} yTicks={linearTicks(YLO, YHI, 5)} yLabel={en ? "metric" : "métrica"} ariaLabel={en ? "Two groups with draggable means and error bars" : "Dos grupos con sus medias arrastrables y barras de error"}>
                {drawGroup(x1, m1, h1, COL.a, g1, s1, 1)}
                {drawGroup(x2, m2, h2, COL.b, g2, s2, 2)}
                <SvgText x={x1} y={hP - mP.b - 6} anchor="middle" size={11}>
                  {en ? 'group 1' : 'grupo 1'}
                </SvgText>
                <SvgText x={x2} y={hP - mP.b - 6} anchor="middle" size={11}>
                  {en ? 'group 2' : 'grupo 2'}
                </SvgText>
              </Frame>
            </div>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "When bars separate versus when the difference is significant (scale: $|d|$ in standard errors of $d$)" : "Cuándo se separan las barras frente a cuándo es significativo (escala: $|d|$ en errores estándar de $d$)"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wB} ${hM}`} width={wB} height={hM} role="img" aria-label={en ? "Significance threshold and separation thresholds for each bar type" : "Umbral de significación y umbrales de separación de las barras de cada tipo"} style={{ display: 'block', maxWidth: '100%' }}>
              {/* zona de significación */}
              <rect x={sxM(tc)} y={mM.t} width={Math.max(0, sxM(ZMAX) - sxM(tc))} height={hM - mM.t - mM.b} fill="var(--ink-2)" fillOpacity={0.08} />
              {rows.map((b, i) => {
                const th = thr(b);
                const yy = rowY(i);
                const x0 = sxM(0);
                const xe = sxM(Math.min(th, ZMAX));
                const mismatchLo = Math.min(th, tc);
                const mismatchHi = Math.max(th, tc);
                const active = b === bar;
                return (
                  <g key={b} opacity={active ? 1 : 0.62}>
                    <SvgText x={mM.l - 8} y={yy + 4} anchor="end" size={11} color={active ? 'var(--ink)' : 'var(--ink-2)'}>
                      {names[b]}
                    </SvgText>
                    <line x1={x0} x2={xe} y1={yy} y2={yy} stroke={BAR_COL[b]} strokeWidth={active ? 8 : 6} strokeLinecap="butt" />
                    {th > ZMAX && (
                      <SvgText x={xe - 3} y={yy - 9} anchor="end" size={10}>
                        {en ? `separate at ${f2(th, 1)} →` : `se separan a ${f2(th, 1)} →`}
                      </SvgText>
                    )}
                    {mismatchHi > mismatchLo && mismatchLo < ZMAX && (
                      <rect x={sxM(mismatchLo)} y={yy - 9} width={Math.max(0, sxM(Math.min(mismatchHi, ZMAX)) - sxM(mismatchLo))} height={18} fill="var(--viz-8)" fillOpacity={0.22} stroke="var(--viz-8)" strokeOpacity={0.6} strokeDasharray="3 2" />
                    )}
                  </g>
                );
              })}
              <line x1={sxM(tc)} x2={sxM(tc)} y1={mM.t} y2={hM - mM.b} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 3" />
              <SvgText x={sxM(tc) + 4} y={mM.t + 9} size={10.5}>
                {en ? `p < 0.05 from ${f2(tc, 2)}` : `p < 0.05 desde ${f2(tc, 2)}`}
              </SvgText>
              <line x1={sxM(az)} x2={sxM(az)} y1={mM.t + 14} y2={hM - mM.b} stroke="var(--ink)" strokeWidth={2.4} />
              <circle cx={sxM(az)} cy={hM - mM.b} r={4.5} fill="var(--ink)" />
              {/* eje */}
              <line x1={mM.l} x2={wB - mM.r} y1={hM - mM.b} y2={hM - mM.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              {[0, 1, 2, 3, 4, 5, 6].map((v) => (
                <g key={v}>
                  <line x1={sxM(v)} x2={sxM(v)} y1={hM - mM.b} y2={hM - mM.b + 4} stroke="var(--viz-axis)" />
                  <text x={sxM(v)} y={hM - mM.b + 16} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)' }}>
                    {v}
                  </text>
                </g>
              ))}
              <text x={(mM.l + wB - mM.r) / 2} y={hM - 5} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, fill: 'var(--ink-2)' }}>
                {en ? '|d| / standard error of d' : '|d| / error estándar de d'}
              </text>
            </svg>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'bars of this type overlap up to here' : 'las barras de ese tipo se solapan hasta aquí', color: BAR_COL[bar], kind: 'line' },
            { label: en ? 'visual–test disagreement region' : 'zona de discrepancia entre la lectura visual y el test', color: 'var(--viz-8)', kind: 'area' },
            { label: en ? 'significance threshold (p < 0.05 to its right)' : 'umbral de significación (a su derecha, p < 0.05)', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'your difference' : 'tu diferencia', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
