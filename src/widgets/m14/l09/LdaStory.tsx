import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Legend, Player, useStepper, useWidth, r2, num, ROLE } from '@/widgets/kit';
import { ldaCorpus, effSupport, VOCAB, NTOPIC } from './lib';

/*
  Interactivo 1 de m14-l09: la historia generativa de LDA.
  Pregunta: ¿qué controlan alfa (proporciones de temas por documento) y beta (palabras por tema)?
  Modelo explícito: K = 3 temas, vocabulario de 12 palabras sueltas (la etiqueta no tiene significado: lo que hace
  al tema es su distribución), 60 documentos de 24 palabras. Cada tema es una Dirichlet(beta) sobre las 12 palabras,
  cada documento una Dirichlet(alfa) sobre los 3 temas, y cada palabra se genera con z ~ theta y w ~ topic[z].
  Las semillas son fijas: "Nuevo corpus" cambia la semilla. Nada de esto usa datos externos.
*/

const TOPIC_COL = [ROLE.e1, ROLE.e2, ROLE.e3];
const NDOCS = 60;
const NW = 24;
const SHOWN = 12; // documentos entre los que se elige el destacado

const tint = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

export default function LdaStory({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [la, setLa] = useState(-0.7); // log10 alfa
  const [lb, setLb] = useState(-0.5); // log10 beta
  const [seed, setSeed] = useState(1);
  const [doc, setDoc] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const alpha = Math.pow(10, la);
  const beta = Math.pow(10, lb);
  const corpus = useMemo(() => ldaCorpus(alpha, beta, NDOCS, NW, seed), [alpha, beta, seed]);
  const stepper = useStepper(NW + 1, { interval: 330, startAtEnd: true });
  const t = stepper.step;

  const narrow = width < 520;
  const th = corpus.theta[doc];
  const zs = corpus.z[doc].slice(0, t);
  const counts = [0, 0, 0];
  zs.forEach((k) => counts[k]++);
  const emp = counts.map((c) => (t > 0 ? c / t : 0));

  // símplex
  const side = Math.min(narrow ? width - 48 : 270, 300);
  const SW = narrow ? width : side + 40;
  const Hs = r2(side * 0.866 + 54);
  const vx: [number, number][] = [
    [r2(SW / 2), 24],
    [r2(SW / 2 - side / 2), r2(24 + side * 0.866)],
    [r2(SW / 2 + side / 2), r2(24 + side * 0.866)],
  ];
  const at = (p: number[]): [number, number] => [r2(p[0] * vx[0][0] + p[1] * vx[1][0] + p[2] * vx[2][0]), r2(p[0] * vx[0][1] + p[1] * vx[1][1] + p[2] * vx[2][1])];

  // estadísticos del corpus
  const meanMax = corpus.theta.reduce((s, p) => s + Math.max(...p), 0) / NDOCS;
  const meanActive = corpus.theta.reduce((s, p) => s + p.filter((q) => q > 0.1).length, 0) / NDOCS;
  const meanTheta = [0, 1, 2].map((k) => corpus.theta.reduce((s, p) => s + p[k], 0) / NDOCS);
  const meanEff = corpus.topics.reduce((s, p) => s + effSupport(p), 0) / NTOPIC;

  // mapa de calor de los temas
  const cellW = narrow ? Math.max(14, Math.floor((width - 62) / VOCAB.length)) : 21;
  const hmW = 52 + cellW * VOCAB.length;
  const hmH = 3 * 24 + 58;

  const setPreset = (k: string) => {
    if (k === 'small') setLa(-1.2);
    else if (k === 'one') setLa(0);
    else setLa(1.1);
  };
  const preset = Math.abs(la + 1.2) < 0.05 ? 'small' : Math.abs(la) < 0.05 ? 'one' : Math.abs(la - 1.1) < 0.05 ? 'big' : '';

  return (
    <Widget locale={localeOverride} layout="bottom"
      onReset={() => {
        setLa(-0.7);
        setLb(-0.5);
        setSeed(1);
        setDoc(0);
        stepper.setStep(NW);
        stepper.setPlaying(false);
      }}
      hint={en ? "Lower $\\alpha$ and documents cluster near vertices; raise it and they crowd the center. Lower $\\beta$ and each topic uses few words. Press Play to generate the highlighted document word by word." : "Baja $\\alpha$ y los documentos se pegan a los vértices; súbelo y se apiñan en el centro. Baja $\\beta$ y cada tema usa pocas palabras. Pulsa Reproducir para ver cómo se genera el documento destacado palabra a palabra."}
      controls={
        <>
          <Segmented label={en ? "Topic concentration" : "Concentración de temas"} value={preset} onChange={setPreset} options={[{ value: 'small', label: '$\\alpha = 0.06$' }, { value: 'one', label: '$\\alpha = 1$' }, { value: 'big', label: '$\\alpha = 12.6$' }]} />
          <Slider label={en ? "$\\alpha$ (topics per document)" : "$\\alpha$ (temas por documento)"} value={la} min={-1.5} max={1.5} step={0.05} onChange={setLa} format={(v) => num(Math.pow(10, v), 2)} color={ROLE.w} />
          <Slider label={en ? "$\\beta$ (words per topic)" : "$\\beta$ (palabras por tema)"} value={lb} min={-1.5} max={1.5} step={0.05} onChange={setLb} format={(v) => num(Math.pow(10, v), 2)} color={ROLE.u} />
          <Button
            onClick={() => {
              setDoc((doc + 1) % SHOWN);
              stepper.setStep(0);
              stepper.setPlaying(true);
            }}
          >
            {en?'Another document':'Otro documento'}
          </Button>
          <Button onClick={() => setSeed(seed + 1)}>{en?'New corpus':'Nuevo corpus'}</Button>
          <Player locale={localeOverride} stepper={stepper} label={(s) => `${s} / ${NW} ${en?'words':'palabras'}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\theta$ of highlighted document" : "$\\theta$ del documento destacado"} value={`(${th.map((p) => num(p, 2)).join(', ')})`} />
          <Readout label={en ? "Empirical proportion of $z$ so far" : "Proporción empírica de $z$ hasta ahora"} value={t > 0 ? `(${emp.map((p) => num(p, 2)).join(', ')})` : (en?'no words':'sin palabras')} color={ROLE.w} />
          <Readout label={en ? "Mean dominant topic, $\\E[\\max_k\\theta_k]$ (60 docs)" : "Tema dominante medio, $\\E[\\max_k\\theta_k]$ (60 docs)"} value={num(meanMax, 2)} emphasis />
          <Readout label={en ? "Topics with $\\theta_k > 0.1$ per document" : "Temas con $\\theta_k > 0.1$ por documento"} value={num(meanActive, 2)} />
          <Readout label={en ? "Mean $\\theta$ (theory: 1/3 each)" : "Media de $\\theta$ (teoría: 1/3 cada uno)"} value={meanTheta.map((p) => num(p, 2)).join(' · ')} />
          <Readout label={en ? "Effective words per topic (of 12)" : "Palabras efectivas por tema (de 12)"} value={num(meanEff, 1)} color={ROLE.u} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'auto minmax(0, 1fr)', gap: '0.6rem', alignItems: 'start' }}>
        <svg width={SW} height={Hs} viewBox={`0 0 ${SW} ${Hs}`} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} role="img" aria-label={en ? "Simplex of topic proportions for 60 documents" : "Símplex de proporciones de temas de 60 documentos"}>
          <polygon points={vx.map((v) => v.join(',')).join(' ')} fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth={1.2} />
          {[0, 1, 2].map((k) => (
            <g key={k}>
              <circle cx={vx[k][0]} cy={vx[k][1]} r={5} fill={TOPIC_COL[k]} />
              <text x={vx[k][0]} y={k === 0 ? vx[k][1] - 9 : vx[k][1] + 17} textAnchor="middle" fontSize={11.5} style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                {`${en?'Topic':'Tema'} ${k + 1}`}
              </text>
            </g>
          ))}
          {corpus.theta.map((p, d) => {
            const [cx, cy] = at(p);
            return <circle key={d} cx={cx} cy={cy} r={d === doc ? 0 : 3.2} fill="var(--ink-3)" opacity={0.55} />;
          })}
          {/* proporción empírica de z en el documento destacado */}
          {t > 0 && (() => {
            const [ex, ey] = at(emp);
            const [tx, ty] = at(th);
            return <line x1={tx} y1={ty} x2={ex} y2={ey} stroke={ROLE.w} strokeWidth={1.5} strokeDasharray="3 3" />;
          })()}
          {(() => {
            const [tx, ty] = at(th);
            return <circle cx={tx} cy={ty} r={7} fill="var(--surface)" stroke="var(--ink)" strokeWidth={2.2} />;
          })()}
          {t > 0 && (() => {
            const [ex, ey] = at(emp);
            return (
              <g>
                <line x1={r2(ex - 5)} y1={r2(ey - 5)} x2={r2(ex + 5)} y2={r2(ey + 5)} stroke={ROLE.w} strokeWidth={2.4} />
                <line x1={r2(ex - 5)} y1={r2(ey + 5)} x2={r2(ex + 5)} y2={r2(ey - 5)} stroke={ROLE.w} strokeWidth={2.4} />
              </g>
            );
          })()}
        </svg>

        <div style={{ display: 'grid', gap: '0.55rem', minWidth: 0 }}>
          <svg width={hmW} height={hmH} viewBox={`0 0 ${hmW} ${hmH}`} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} role="img" aria-label={en ? "Word distribution of each topic" : "Distribución de palabras de cada tema"}>
            {corpus.topics.map((tp, k) => {
              const mx = Math.max(...tp);
              return (
                <g key={k}>
                  <text x={46} y={16 + k * 24 + 4} textAnchor="end" fontSize={11} style={{ fill: TOPIC_COL[k], fontFamily: 'var(--font-sans)', fontWeight: 650 }}>
                    {`${en?'Topic':'Tema'} ${k + 1}`}
                  </text>
                  {tp.map((p, v) => (
                    <g key={v}>
                      <rect x={52 + v * cellW} y={4 + k * 24} width={cellW - 2} height={20} rx={2} fill="var(--surface-3)" />
                      <rect x={52 + v * cellW} y={4 + k * 24} width={cellW - 2} height={20} rx={2} fill={TOPIC_COL[k]} opacity={r2(Math.min(1, 0.12 + 0.88 * (p / Math.max(mx, 0.25))))} />
                      {p >= 0.1 && (
                        <text x={r2(52 + v * cellW + (cellW - 2) / 2)} y={18 + k * 24} textAnchor="middle" fontSize={8.5} style={{ fill: 'var(--ink-inverse)', fontFamily: 'var(--font-sans)', fontWeight: 650 }}>
                          {Math.round(p * 100)}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
            {VOCAB.map((w, v) => (
              <text key={w} transform={`translate(${r2(52 + v * cellW + cellW / 2 - 1)} ${3 * 24 + 12}) rotate(-45)`} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)' }}>
                {en ? ['network','data','goal','cell','price','field','model','league','gene','risk','pass','protein'][v] : w}
              </text>
            ))}
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignContent: 'flex-start', minHeight: 70 }} aria-label={en ? "Highlighted document words colored by topic" : "Palabras del documento destacado, coloreadas por su tema"}>
            {corpus.w[doc].map((v, n) => {
              const k = corpus.z[doc][n];
              const on = n < t;
              return (
                <span
                  key={n}
                  title={`z = ${en?'topic':'tema'} ${k + 1}`}
                  style={{
                    padding: '1px 6px',
                    borderRadius: 4,
                    fontSize: 12,
                    lineHeight: 1.5,
                    background: on ? tint(TOPIC_COL[k], 0.26) : 'transparent',
                    border: `1px solid ${on ? TOPIC_COL[k] : 'var(--line)'}`,
                    color: on ? 'var(--ink)' : 'var(--ink-3)',
                    opacity: on ? 1 : 0.35,
                  }}
                >
                  {on ? (en ? ['network','data','goal','cell','price','field','model','league','gene','risk','pass','protein'][v] : VOCAB[v]) : '···'}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "document proportions $\\theta_d$" : "proporciones $\\theta_d$ de un documento"), color: 'var(--ink-3)', kind: 'dot' },
          { label: (en ? "highlighted document" : "documento destacado"), color: 'var(--ink)', kind: 'dot' },
          { label: (en ? "empirical proportion of $z$" : "proporción empírica de $z$"), color: ROLE.w, kind: 'line' },
        ]}
      />
    </Widget>
  );
}
