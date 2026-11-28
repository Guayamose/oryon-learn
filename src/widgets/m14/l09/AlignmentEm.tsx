import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Player, useStepper, useWidth, r2, num, ROLE, VIZ } from '@/widgets/kit';
import { IBM_E, IBM_F, IBM_PAIRS, ibmRun, ibmPosterior } from './lib';

/*
  Interactivo 5 de m14-l09: EM en el modelo 1 de IBM sobre un corpus de juguete.
  Pregunta: ¿cómo aparecen las traducciones palabra a palabra partiendo de una t(f | e) uniforme?
  Modelo explícito: el modelo 1 de IBM con palabra NULL en el lado inglés. El corpus son cuatro parejas
  (la casa / the house, la flor / the flower, una flor / a flower, la casa verde / the green house), escrito en el
  texto de la lección. El paso E reparte cada palabra española entre las palabras inglesas con
  P(a_j = i) proporcional a t(f_j | e_i); el paso M normaliza los conteos esperados. Todo se calcula en lib.ts (ibmRun).
*/

const ITERS = 30;

function Spark({ ll, step, width }: { ll: number[]; step: number; width: number }) {
  const en = useWidgetLocale() === 'en';
  const H = 70;
  const L = 40;
  const R = 8;
  const lo = Math.min(...ll);
  const hi = Math.max(...ll);
  const sx = (i: number) => r2(L + ((width - L - R) * i) / (ll.length - 1));
  const sy = (v: number) => r2(8 + ((hi - v) / (hi - lo + 1e-9)) * (H - 28));
  return (
    <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en?'Corpus log likelihood by iteration':'Log-verosimilitud del corpus por iteración'}>
      <text x={L - 5} y={14} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{num(hi, 1)}</text>
      <text x={L - 5} y={H - 20} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{num(lo, 1)}</text>
      <line x1={L} x2={width - R} y1={H - 14} y2={H - 14} stroke="var(--line-strong)" />
      <path d={ll.map((v, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`).join('')} fill="none" stroke="var(--ink-3)" strokeWidth={1.8} />
      <path d={ll.slice(0, step + 1).map((v, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`).join('')} fill="none" stroke={ROLE.w} strokeWidth={2.4} />
      <circle cx={sx(step)} cy={sy(ll[step])} r={4} fill={ROLE.w} />
      <text x={r2(width / 2)} y={H - 2} textAnchor="middle" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{en?'corpus log likelihood by iteration':'log-verosimilitud del corpus por iteración'}</text>
    </svg>
  );
}

export default function AlignmentEm({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [pair, setPair] = useState(3);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const run = useMemo(() => ibmRun(ITERS), []);
  const stepper = useStepper(ITERS + 1, { interval: 380 });
  useEffect(() => stepper.setStep(2), []); // eslint-disable-line react-hooks/exhaustive-deps
  const it = stepper.step;
  const t = run[it].t;
  const post = ibmPosterior(t, pair);
  const p = IBM_PAIRS[pair];
  const es = ['NULL', ...p.e];

  const W = Math.max(width, 260);
  const rowLab = 62;
  const cw = Math.min(58, (W - rowLab - 6) / IBM_F.length);
  const ch = 24;
  const hmH = 28 + ch * IBM_E.length;

  // alineamiento de la pareja elegida
  const AW = W;
  const topY = 26;
  const botY = 106;
  const xe = (i: number) => r2(((i + 0.5) * AW) / es.length);
  const xf = (j: number) => r2(((j + 0.5) * AW) / p.f.length);

  const idx = (e: string, f: string) => run[it].t[IBM_E.indexOf(e)][IBM_F.indexOf(f)];

  return (
    <Widget locale={localeOverride} layout="bottom"
      onReset={() => {
        setPair(3);
        stepper.setStep(2);
        stepper.setPlaying(false);
      }}
      hint={en ? "Play from iteration 0 (everything uniform). Choose another sentence pair and watch the links sharpen. Observe what happens to “la”: NULL and “the” share its probability." : "Reproduce desde la iteración 0 (todo uniforme). Elige otra pareja de frases y mira cómo los enlaces se afilan. Observa qué pasa con «la»: NULL y «the» se reparten su probabilidad."}
      controls={
        <>
          <Segmented label={en ? "Sentence pair" : "Pareja de frases"} value={String(pair)} onChange={(v) => setPair(Number(v))} options={IBM_PAIRS.map((q, i) => ({ value: String(i), label: q.f.join(' ') }))} />
          <Player locale={localeOverride} stepper={stepper} label={(s) => `${en?'iteration':'iteración'} ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Corpus log likelihood" : "Log-verosimilitud del corpus"} value={num(run[it].ll, 3)} emphasis />
          <Readout label="$t(\text{la}\mid\text{the})$" value={num(idx('the', 'la'), 3)} color={VIZ(1)} />
          <Readout label="$t(\text{la}\mid\text{NULL})$" value={num(idx('NULL', 'la'), 3)} />
          <Readout label="$t(\text{casa}\mid\text{house})$" value={num(idx('house', 'casa'), 3)} color={VIZ(1)} />
          <Readout label="$t(\text{flor}\mid\text{flower})$" value={num(idx('flower', 'flor'), 3)} color={VIZ(1)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'grid', gap: '0.5rem' }}>
        <svg width={W} height={hmH} viewBox={`0 0 ${W} ${hmH}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Translation table t(f | e)" : "Tabla de traducción t(f | e)"}>
          {IBM_F.map((f, j) => (
            <text key={f} x={r2(rowLab + j * cw + cw / 2)} y={16} textAnchor="middle" fontSize={11.5} style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{f}</text>
          ))}
          {IBM_E.map((e, i) => (
            <g key={e}>
              <text x={rowLab - 8} y={r2(28 + i * ch + ch / 2 + 4)} textAnchor="end" fontSize={11.5} style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>{e}</text>
              {IBM_F.map((f, j) => {
                const v = t[i][j];
                return (
                  <g key={f}>
                    <rect x={r2(rowLab + j * cw)} y={28 + i * ch} width={r2(cw - 2)} height={ch - 2} rx={3} fill="var(--surface-3)" />
                    <rect x={r2(rowLab + j * cw)} y={28 + i * ch} width={r2(cw - 2)} height={ch - 2} rx={3} fill={VIZ(1)} opacity={r2(v)} />
                    {v >= 0.01 && (
                      <text x={r2(rowLab + j * cw + (cw - 2) / 2)} y={r2(28 + i * ch + ch / 2 + 3)} textAnchor="middle" fontSize={10.5} style={{ fill: v > 0.5 ? 'var(--ink-inverse)' : 'var(--ink)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                        {num(v, 2)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>

        <svg width={AW} height={132} viewBox={`0 0 ${AW} 132`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Alignment posterior of the chosen pair" : "Posterior del alineamiento de la pareja elegida"}>
          {p.f.map((_, j) =>
            es.map((_e, i) => (
              <line key={`${j}-${i}`} x1={xe(i)} y1={topY + 8} x2={xf(j)} y2={botY - 12} stroke={ROLE.w} strokeWidth={r2(0.5 + 6 * post[j][i])} opacity={r2(0.25 + 0.7 * post[j][i])} strokeLinecap="round" />
            )),
          )}
          {es.map((w, i) => (
            <text key={i} x={xe(i)} y={topY} textAnchor="middle" fontSize={12.5} style={{ fill: i === 0 ? 'var(--ink-3)' : 'var(--ink)', fontFamily: 'var(--font-sans)', fontWeight: 650 }}>{w}</text>
          ))}
          {p.f.map((w, j) => (
            <text key={j} x={xf(j)} y={botY + 4} textAnchor="middle" fontSize={12.5} style={{ fill: ROLE.u, fontFamily: 'var(--font-sans)', fontWeight: 650 }}>{w}</text>
          ))}
          {p.f.map((w, j) => {
            const k = post[j].indexOf(Math.max(...post[j]));
            return (
              <text key={`b${j}`} x={xf(j)} y={botY + 20} textAnchor="middle" fontSize={10.5} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>
                {`${num(post[j][k], 2)} → ${es[k]}`}
              </text>
            );
          })}
        </svg>
        <Spark ll={run.map((s) => s.ll)} step={it} width={W} />
      </div>
      <Legend
        items={[
          { label: (en ? "probability $t(f \\mid e)$" : "probabilidad $t(f \\mid e)$"), color: VIZ(1), kind: 'area' },
          { label: (en ? "alignment posterior $P(a_j = i \\mid \\mathbf{e}, \\mathbf{f})$" : "posterior del alineamiento $P(a_j = i \\mid \\mathbf{e}, \\mathbf{f})$"), color: ROLE.w, kind: 'line' },
        ]}
      />
    </Widget>
  );
}
