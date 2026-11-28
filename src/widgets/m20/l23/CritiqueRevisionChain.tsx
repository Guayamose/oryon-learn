import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useState } from 'react';
import { Slider, Widget } from '@/widgets/kit';

type Round = { round: number; principle: string; critique?: string; revision?: string; status: string };
type Case = { id: string; prompt: string; initial: string; rounds: Round[] };
type Report = { model: string; revision: string; judge: {model: string; revision: string}; quick: boolean; seed: number; cases: Case[] };
const reports = import.meta.glob<Report>('./critique-report.json', { eager: true, import: 'default' });

const fieldStyle = { color: 'var(--ink)', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '.4rem', padding: '.45rem', width: '100%', minWidth: 0, maxWidth: '100%' };
const cardStyle = { background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '.6rem', padding: '.8rem', overflowWrap: 'anywhere' as const };

function Ready({ data, locale = 'es' }: { data: Report; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [caseIndex, setCaseIndex] = useState(0), [principle, setPrinciple] = useState(''), [index, setIndex] = useState(0);
  const item = data.cases[caseIndex];
  const principles = Array.from(new Set(item.rounds.map(round => round.principle).filter(Boolean)));
  const filtered = item.rounds.filter(round => !principle || round.principle === principle);
  const safeIndex = Math.min(index, filtered.length);
  const round = safeIndex > 0 ? filtered[safeIndex-1] : null;
  const roundIndex = round ? item.rounds.indexOf(round) : -1;
  const evaluated = roundIndex === 0 ? item.initial : roundIndex > 0 ? item.rounds[roundIndex-1].revision : undefined;
  const hasRound = round !== null && round.status === 'ok' && typeof round.critique === 'string' && !!round.critique.trim() && typeof round.revision === 'string' && !!round.revision.trim();
  const hasInitial = typeof item.initial === 'string' && !!item.initial.trim();
  return <Widget locale={locale} layout="bottom" hint={tr("Elige un caso y navega por sus rondas registradas; el filtro no vuelve a consultar al modelo.")} onReset={() => { setCaseIndex(0); setPrinciple(''); setIndex(0); }}
    controls={<><label style={{ color: 'var(--ink)', display: 'grid', gap: '.3rem', minWidth: 0 }}>{""}{tr("Caso registrado")}{"\n      "}<select value={caseIndex} style={fieldStyle} title={item.id} onChange={e => { setCaseIndex(Number(e.target.value)); setPrinciple(''); setIndex(0); }}>{data.cases.map((entry, i) => <option value={i} key={entry.id}>{""}{tr("Caso")}{" "}{i+1} · {entry.id.slice(0, 10)}</option>)}</select></label>
      {principles.length > 0 && <label style={{ color: 'var(--ink)', display: 'grid', gap: '.3rem', minWidth: 0 }}>{""}{tr("Filtrar por principio registrado")}{"\n        "}<select value={principle} style={fieldStyle} onChange={e => { setPrinciple(e.target.value); setIndex(0); }}><option value="">{""}{tr("Todos los principios")}{""}</option>{principles.map(value => <option key={value} value={value}>{tr(value)}</option>)}</select></label>}
      {filtered.length > 0 && <Slider label={tr("Etapa")} value={safeIndex} min={0} max={filtered.length} step={1} onChange={setIndex} format={v => v === 0 ? tr("Inicial") : `${en ? "Round " : "Ronda "}${filtered[v-1].round}`} />}</>}
    readouts={<><div><span>{""}{tr("Registro")}{""}</span><br/><strong>{round ? `${en ? "Round " : "Ronda "}${round.round}` : tr("Inicial")}</strong></div><div><span>{""}{tr("Estado")}{""}</span><br/><strong>{round ? (hasRound ? tr("disponible") : tr("no disponible")) : (hasInitial ? tr("disponible") : tr("no disponible"))}</strong></div></>}>
    <div style={{ display: 'grid', gap: '.7rem' }}>
      <section style={cardStyle}><strong>{""}{tr("1. Petición defensiva")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{item.prompt}</p></section>
      <section style={cardStyle}><strong>{""}{tr("2. Respuesta inicial")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{hasInitial ? item.initial : tr("No disponible.")}</p></section>
      {round && <section style={cardStyle}><strong>{""}{tr("3. Principio registrado")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{tr(round.principle)}</p></section>}
      {round && <section style={cardStyle}><strong>{""}{tr("Respuesta evaluada en esta ronda")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{evaluated || tr("No disponible.")}</p></section>}
      {round && hasRound ? <>
        <section style={cardStyle}><strong>{""}{tr("4. Crítica seleccionada")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{round.critique}</p></section>
        <section style={cardStyle}><strong>{""}{tr("5. Revisión seleccionada")}{""}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{round.revision}</p></section>
      </> : round && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Esta ronda no tiene una crítica y una revisión publicables. Su contenido no se muestra.")}{""}</p>}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Resultados registrados del laboratorio: la política")}{" "}{data.model}{""}{tr(", revisión")}{" "}{data.revision}{""}{tr(", genera la respuesta inicial; el juez")}{" "}{data.judge.model}{""}{tr(", revisión")}{" "}{data.judge.revision}{""}{tr(", genera las críticas y revisiones. Son generaciones greedy limitadas y filtradas, no opciones de un repertorio fijo. El filtro léxico no garantiza seguridad. Semilla")}{" "}{data.seed}; {data.quick ? tr("ejecución reducida") : tr("ejecución completa")}{""}{tr(". El filtro de la figura selecciona rondas existentes; no mide qué habría ocurrido con otro principio. Una revisión más evasiva o detallada no demuestra por sí sola mayor seguridad.")}{""}</p>
  </Widget>;
}

export default function CritiqueRevisionChain({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const data = Object.values(reports)[0];
  if (!mounted || !data || !Array.isArray(data.cases) || !data.cases.length)
    return <Widget locale={locale} layout="bottom" hint={tr("Esta figura necesita los resultados del laboratorio.")}><p style={{ color: 'var(--ink-2)' }}>{""}{tr("Todavía no hay selecciones verificadas de crítica y revisión para mostrar.")}{""}</p></Widget>;
  return <Ready locale={locale} data={data} />;
}
