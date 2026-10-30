import { useMemo, useState } from 'react';
import { Widget, Readout, Callout, RichText, Segmented, Button, Legend } from '@/widgets/kit';
import { BoardSVG } from './Board';
import { COLS, PLAYER_COLOR, VALUE_COLOR, VALUE_SHORT, VALUE_WORD, pc, r2, type ErrorRow } from './lib';
import { FINAL, ERRORS } from './errorData';

/*
  Interactivo 2 de p12-l06: los errores que quedan.
  Pregunta: ¿dónde y por qué se equivoca todavía el agente, y qué hace la búsqueda con esos errores?
  El lector filtra las posiciones del conjunto de prueba en que la red sola o la red con búsqueda eligen una
  jugada no óptima, por tipo, fase y gravedad. Para cada una ve el tablero, la política de la red, las visitas
  de la búsqueda y el valor exacto de cada columna según el solucionador. Datos: punto de control final de la
  ejecución corta de verificación, exportado a errorData.ts.
*/

type Kind = 'busqueda' | 'red' | 'corregidos' | 'estropeados';
type Phase = 'todas' | 'temprana' | 'media' | 'final';
type Sev = 'todas' | '1' | '2';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'busqueda', label: 'Fallos con búsqueda' },
  { value: 'red', label: 'Fallos de la red sola' },
  { value: 'corregidos', label: 'Corregidos por la búsqueda' },
  { value: 'estropeados', label: 'Estropeados por la búsqueda' },
];

const best = (e: ErrorRow) => Math.max(...(e.v.filter((x) => x !== null) as number[]));
const choiceOf = (e: ErrorRow, k: Kind) => (k === 'red' || k === 'corregidos' ? e.nc : e.ch);
const dropOf = (e: ErrorRow, k: Kind) => best(e) - (e.v[choiceOf(e, k === 'corregidos' ? 'red' : k)] as number);

function matches(e: ErrorRow, k: Kind) {
  if (k === 'busqueda') return !e.ok;
  if (k === 'red') return !e.nok;
  if (k === 'corregidos') return !e.nok && e.ok;
  return e.nok && !e.ok;
}

const TOP = FINAL.top;
const SWEEP0 = FINAL.sweep.find((s) => s.sims === 0)!;
const SWEEPT = FINAL.sweep.find((s) => s.sims === TOP)!;
const PHASES = ['temprana', 'media', 'final'] as const;

function diagnose(e: ErrorRow, k: Kind): string {
  const b = best(e);
  const opt = e.v.map((v, c) => (v === b ? c : -1)).filter((c) => c >= 0);
  const priorBest = opt.reduce((s, c) => s + e.pol[c], 0);
  const visTotal = e.vis.reduce((s, x) => s + x, 0) || 1;
  const visBest = opt.reduce((s, c) => s + e.vis[c], 0) / visTotal;
  // Una posición con la red sola equivocada y la búsqueda acertada es una corrección, se filtre como se filtre.
  if (k === 'corregidos' || (k === 'red' && e.ok))
    return `La red sola prefería la columna ${e.nc + 1}, pero la búsqueda repartió el ${pc(visBest, 0)} de las visitas entre las óptimas: el árbol vio lo que la red no veía y la corrigió. Es la búsqueda actuando como operador de mejora de la política.`;
  if (k === 'estropeados' || (k === 'busqueda' && e.nok))
    return `La red sola acertaba, y aun así la búsqueda acabó en la columna ${e.ch + 1}, que ${e.v[e.ch] === -1 ? 'pierde' : 'solo empata'}. Las estimaciones de valor dentro del árbol favorecieron esa rama: más simulaciones no garantizan una decisión mejor en cada posición, solo en promedio.`;
  if (priorBest < 0.1)
    return `La red da solo un ${pc(priorBest, 1)} de probabilidad a las jugadas óptimas y la búsqueda les dedica el ${pc(visBest, 1)} de las visitas: con un prior tan bajo, PUCT apenas explora la respuesta correcta. Es un error de política que la búsqueda no alcanza a corregir.`;
  if (e.nc === e.ch)
    return `Red y búsqueda coinciden en la columna ${e.ch + 1}. Las óptimas reciben un ${pc(priorBest, 0)} del prior y un ${pc(visBest, 0)} de las visitas: la búsqueda confirma la preferencia de la red en lugar de corregirla, señal de que el valor estimado tampoco distingue las jugadas.`;
  return `Las jugadas óptimas reciben un ${pc(priorBest, 0)} del prior y un ${pc(visBest, 0)} de las visitas. El error está en la valoración: la red de valor estima mal las posiciones que siguen y el árbol hereda ese sesgo.`;
}

export default function SolverErrors() {
  const [kind, setKind] = useState<Kind>('busqueda');
  const [phase, setPhase] = useState<Phase>('todas');
  const [sev, setSev] = useState<Sev>('todas');
  const [i, setI] = useState(0);

  const list = useMemo(
    () =>
      ERRORS.filter((e) => matches(e, kind))
        .filter((e) => phase === 'todas' || e.ph === phase)
        .filter((e) => kind === 'corregidos' || sev === 'todas' || dropOf(e, kind) === Number(sev)),
    [kind, phase, sev],
  );
  const idx = Math.min(i, Math.max(0, list.length - 1));
  const e = list[idx];

  const reset = () => {
    setKind('busqueda');
    setPhase('todas');
    setSev('todas');
    setI(0);
  };

  // Geometría: barras de política y visitas encima, tablero y valores exactos debajo.
  const cell = 40;
  const x0 = 46;
  const W = x0 + COLS * cell + 8;
  const barH = 34;
  const yPol = 18;
  const yVis = yPol + barH + 16;
  const yBoard = yVis + barH + 12;
  const yVal = yBoard + 6 * cell + 8;
  const H = yVal + 34;
  const cx = (c: number) => r2(x0 + (c + 0.5) * cell);

  const content = e ? (() => {
    const toMove = e.m.length % 2;
    const b = best(e);
    // Barras escaladas al máximo de cada fila; los números dan el valor exacto.
    const pmax = Math.max(...e.pol, 1e-9);
    const vmax = Math.max(...e.vis, 1);
    const shown = kind === 'red' || kind === 'corregidos' ? e.nc : e.ch;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', maxWidth: 420, height: 'auto', margin: '0 auto' }} role="img" aria-label={`Posición tras ${e.m.length} jugadas; la búsqueda elige la columna ${e.ch + 1} y la red sola la ${e.nc + 1}`}>
        <text x={x0 - 6} y={yPol + barH - 2} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">red</text>
        <text x={x0 - 6} y={yVis + barH - 2} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">visitas</text>
        {Array.from({ length: COLS }, (_, c) => {
          const v = e.v[c];
          const opt = v !== null && v === b;
          const hp = r2((Math.max(0, e.pol[c]) / pmax) * barH);
          const hv = r2((e.vis[c] / vmax) * barH);
          return (
            <g key={c}>
              {opt && <rect x={r2(x0 + c * cell + 2)} y={yPol - 14} width={cell - 4} height={yVal + 28 - (yPol - 14)} rx={6} fill="var(--status-good)" opacity={0.09} />}
              <rect x={r2(cx(c) - 11)} y={r2(yPol + barH - hp)} width={22} height={hp} fill="var(--viz-3)" rx={2} />
              <text x={cx(c)} y={yPol - 3} textAnchor="middle" fontSize={9.5} fill="var(--viz-text)">{e.pol[c] >= 0.005 ? Math.round(e.pol[c] * 100) : ''}</text>
              <rect x={r2(cx(c) - 11)} y={r2(yVis + barH - hv)} width={22} height={hv} fill="var(--viz-7)" rx={2} />
              <text x={cx(c)} y={yVis - 3} textAnchor="middle" fontSize={9.5} fill="var(--viz-text)">{e.vis[c] > 0 ? e.vis[c] : ''}</text>
              <line x1={r2(x0 + c * cell + 4)} x2={r2(x0 + (c + 1) * cell - 4)} y1={yPol + barH} y2={yPol + barH} stroke="var(--viz-axis)" />
              <line x1={r2(x0 + c * cell + 4)} x2={r2(x0 + (c + 1) * cell - 4)} y1={yVis + barH} y2={yVis + barH} stroke="var(--viz-axis)" />
              {v !== null && (
                <g>
                  <rect x={r2(cx(c) - 13)} y={yVal} width={26} height={20} rx={10} fill={VALUE_COLOR[v]} opacity={0.9} />
                  <text x={cx(c)} y={yVal + 14} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="var(--viz-surface)">{VALUE_SHORT[v]}</text>
                </g>
              )}
              <text x={cx(c)} y={yVal + 33} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{c + 1}</text>
            </g>
          );
        })}
        <BoardSVG moves={e.m} x0={x0} y0={yBoard} cell={cell} ghost={{ col: shown, color: PLAYER_COLOR[toMove] }} />
        <text x={x0 - 6} y={yVal + 14} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">exacto</text>
      </svg>
    );
  })() : (
    <p style={{ textAlign: 'center', color: 'var(--ink-2)', padding: '2rem 0' }}>No hay posiciones con estos filtros.</p>
  );

  const bar = (k0: number, n0: number, k1: number, n1: number) => {
    const e0 = 1 - k0 / n0;
    const e1 = 1 - k1 / n1;
    const mx = Math.max(0.2, ...PHASES.map((p) => 1 - SWEEP0.ph[p][0] / SWEEP0.ph[p][1]));
    return (
      <div style={{ display: 'grid', gap: 2 }}>
        <div style={{ height: 7, width: `${(e0 / mx) * 100}%`, background: 'var(--viz-3)', borderRadius: 3 }} />
        <div style={{ height: 7, width: `${(e1 / mx) * 100}%`, background: 'var(--viz-7)', borderRadius: 3 }} />
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
          {pc(e0, 1)} sin búsqueda · {pc(e1, 1)} con {TOP}
        </div>
      </div>
    );
  };

  return (
    <Widget
      onReset={reset}
      hint="Filtra los errores y recórrelos con las flechas. En verde, las columnas óptimas; la ficha discontinua es la jugada del agente que filtras (red sola o con búsqueda)."
      controls={
        <>
          <Segmented label="Tipo" options={KINDS} value={kind} onChange={(v) => { setKind(v); setI(0); }} />
          <Segmented label="Fase" options={[{ value: 'todas', label: 'Todas' }, { value: 'temprana', label: 'Temprana' }, { value: 'media', label: 'Media' }, { value: 'final', label: 'Final' }]} value={phase} onChange={(v) => { setPhase(v as Phase); setI(0); }} />
          {kind !== 'corregidos' && (
            <Segmented label="Gravedad" options={[{ value: 'todas', label: 'Todas' }, { value: '1', label: 'Pierde un escalón' }, { value: '2', label: 'De ganar a perder' }]} value={sev} onChange={(v) => { setSev(v as Sev); setI(0); }} />
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => setI(Math.max(0, idx - 1))} disabled={idx === 0}>Anterior</Button>
            <Button onClick={() => setI(Math.min(list.length - 1, idx + 1))} disabled={idx >= list.length - 1} variant="primary">Siguiente</Button>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{list.length ? `${idx + 1} de ${list.length}` : '0 de 0'}</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', marginBottom: 6 }}>Tasa de error por fase en la prueba</div>
            {PHASES.map((p) => (
              <div key={p} style={{ display: 'grid', gridTemplateColumns: '4.6rem minmax(0, 1fr)', gap: 6, alignItems: 'start', marginBottom: 6 }}>
                <span style={{ fontSize: 'var(--text-xs)', textTransform: 'capitalize' }}>{p}</span>
                {bar(SWEEP0.ph[p][0], SWEEP0.ph[p][1], SWEEPT.ph[p][0], SWEEPT.ph[p][1])}
              </div>
            ))}
          </div>
        </>
      }
      readouts={
        e && (
          <>
            <Readout label="Fase" value={`${e.ph}, jugada ${e.m.length + 1}`} />
            <Readout label="Mueve" value={e.m.length % 2 === 0 ? 'azul (1.º)' : 'naranja (2.º)'} color={PLAYER_COLOR[e.m.length % 2]} />
            <Readout label="Lo mejor posible" value={VALUE_WORD[best(e)]} />
            <Readout label={`Con ${TOP} sim.`} value={`col. ${e.ch + 1}, ${VALUE_WORD[e.v[e.ch] as number]}`} color={e.ok ? 'var(--status-good)' : 'var(--status-critical)'} />
            <Readout label="Red sola" value={`col. ${e.nc + 1}, ${VALUE_WORD[e.v[e.nc] as number]}`} color={e.nok ? 'var(--status-good)' : 'var(--status-critical)'} />
            <Readout label="Visitas elegida" value={`${e.vis[e.ch]} de ${e.vis.reduce((s, x) => s + x, 0)}`} />
          </>
        )
      }
    >
      <div style={{ marginBottom: 6 }}>
        <Legend
          items={[
            { label: 'política de la red (%)', color: 'var(--viz-3)', kind: 'area' },
            { label: `visitas con ${TOP} simulaciones`, color: 'var(--viz-7)', kind: 'area' },
            { label: 'G gana', color: VALUE_COLOR[1], kind: 'dot' },
            { label: 'T tablas', color: VALUE_COLOR[0], kind: 'dot' },
            { label: 'P pierde', color: VALUE_COLOR[-1], kind: 'dot' },
          ]}
        />
      </div>
      {content}
      {e && (
        <Callout tone={kind === 'corregidos' ? 'good' : 'info'}>
          <RichText text={diagnose(e, kind)} />
        </Callout>
      )}
      <p style={{ margin: '0.6rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
        Punto de control final (generación {FINAL.gen}) de la ejecución corta de verificación, evaluado en las {SWEEPT.n} posiciones del conjunto de prueba sin ruido ni temperatura. Valores exactos del solucionador débil desde el jugador que mueve.
      </p>
    </Widget>
  );
}
