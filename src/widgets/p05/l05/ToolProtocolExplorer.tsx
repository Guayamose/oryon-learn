import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Select, Segmented, Readout } from '@/widgets/kit';

type Scenario = 'valida' | 'sin_consulta' | 'k_excesivo' | 'desconocida';
type Call = { id: string; name: string; args: Record<string, unknown> };
type Result = { id: string; status: 'ok' | 'error'; content: string; originalLength: number; truncated: boolean };

const DOCUMENTS = [
  { id: 'f1', text: 'La memoria guarda los resultados de herramientas para consultarlos después.' },
  { id: 'f2', text: 'Una búsqueda devuelve fragmentos con identificadores que permiten citar su origen.' },
  { id: 'f3', text: 'El límite de salida reduce el texto que ocupa espacio en el contexto.' },
];

const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: 'valida', label: 'Búsqueda válida' },
  { value: 'sin_consulta', label: 'Falta consulta' },
  { value: 'k_excesivo', label: 'k fuera de rango' },
  { value: 'desconocida', label: 'Herramienta desconocida' },
];

const EN_SCENARIOS: Record<Scenario, string> = {
  valida: 'Valid search',
  sin_consulta: 'Missing query',
  k_excesivo: 'k out of range',
  desconocida: 'Unknown tool',
};
const EN_ERRORS: Record<string, string> = {
  'Herramienta desconocida. Disponible: buscar.': 'Unknown tool. Available tool: buscar.',
  'consulta debe ser una cadena no vacía.': 'consulta must be a nonempty string.',
  'k debe ser un entero entre 1 y 5.': 'k must be an integer from 1 through 5.',
  'Argumento no permitido.': 'Argument not allowed.',
};

function makeCall(id: string, scenario: Scenario): Call {
  if (scenario === 'sin_consulta') return { id, name: 'buscar', args: { k: 2 } };
  if (scenario === 'k_excesivo') return { id, name: 'buscar', args: { consulta: 'contexto', k: 8 } };
  if (scenario === 'desconocida') return { id, name: 'borrar', args: { consulta: 'contexto', k: 2 } };
  return { id, name: 'buscar', args: { consulta: id === 'A' ? 'contexto' : 'herramientas', k: 2 } };
}

/** Simula validación, respuestas limitadas y asociación por ID en dos llamadas. */
function simulate(call: Call, maxChars: number): Result {
  let error: string | null = null;
  if (call.name !== 'buscar') error = 'Herramienta desconocida. Disponible: buscar.';
  else if (typeof call.args.consulta !== 'string' || !call.args.consulta.trim()) error = 'consulta debe ser una cadena no vacía.';
  else if (!Number.isInteger(call.args.k) || Number(call.args.k) < 1 || Number(call.args.k) > 5) error = 'k debe ser un entero entre 1 y 5.';
  else if (Object.keys(call.args).some((key) => !['consulta', 'k'].includes(key))) error = 'Argumento no permitido.';
  if (error) return { id: call.id, status: 'error', content: error, originalLength: error.length, truncated: false };
  const query = String(call.args.consulta).toLocaleLowerCase('es');
  const matches = DOCUMENTS.filter((doc) => doc.text.toLocaleLowerCase('es').includes(query)).slice(0, Number(call.args.k));
  const content = matches.length ? matches.map((doc) => `[${doc.id}] ${doc.text}`).join('\n') : 'Sin coincidencias.';
  return { id: call.id, status: 'ok', content: content.slice(0, maxChars), originalLength: content.length, truncated: content.length > maxChars };
}

const panelStyle = { minWidth: 0, border: '1px solid var(--line)', borderRadius: 8, padding: '0.7rem', background: 'var(--viz-surface)' };
const codeStyle = { whiteSpace: 'pre-wrap' as const, overflowWrap: 'anywhere' as const, color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' };

/** Permite explorar una simulación determinista del protocolo de llamadas y resultados. */
export default function ToolProtocolExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a, setA] = useState<Scenario>('valida');
  const [b, setB] = useState<Scenario>('sin_consulta');
  const [limit, setLimit] = useState(50);
  const [order, setOrder] = useState<'igual' | 'inverso'>('inverso');
  const scenarios = en ? SCENARIOS.map(({ value }) => ({ value, label: EN_SCENARIOS[value] })) : SCENARIOS;
  const calls = [makeCall('A', a), makeCall('B', b)];
  const results = calls.map((call) => simulate(call, limit));
  const displayed = order === 'inverso' ? [...results].reverse() : results;
  const reset = () => { setA('valida'); setB('sin_consulta'); setLimit(50); setOrder('inverso'); };

  return <Widget layout="bottom" onReset={reset}
    hint={en ? "Change the arguments and delivery order. See where a call is rejected and how its ID identifies the result." : "Cambia los argumentos y el orden de entrega. Observa dónde se rechaza una llamada y cómo el ID identifica cada resultado."}
    controls={<>
      <Select label={en ? "Call A" : "Llamada A"} value={a} options={scenarios} onChange={setA} />
      <Select label={en ? "Call B" : "Llamada B"} value={b} options={scenarios} onChange={setB} />
      <Slider label={en ? "Content limit, characters" : "Límite de contenido, caracteres"} value={limit} min={10} max={120} step={10} onChange={setLimit} format={(n) => String(n)} />
      <Segmented label={en ? "Delivery order" : "Orden de entrega"} value={order} onChange={setOrder} options={[{ value: 'igual', label: 'A, B' }, { value: 'inverso', label: 'B, A' }]} />
    </>}
    readouts={<>
      <Readout label={en ? "Calls accepted by the schema" : "Llamadas aceptadas por el esquema"} value={`${results.filter((x) => x.status === 'ok').length}/2`} />
      <Readout label={en ? "Truncated responses" : "Respuestas recortadas"} value={String(results.filter((x) => x.truncated).length)} />
    </>}
  >
    <p style={{ margin: '0 0 0.65rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      {en ? "This simulation uses three fictional cards. The buscar tool requires a nonempty query and an integer k from 1 through 5. It matches the query as a case-insensitive substring in the original Spanish cards." : "Simulación con tres fichas ficticias. No ejecuta herramientas ni mide un modelo. Buscar exige una consulta no vacía y k entero entre 1 y 5; compara la consulta como subcadena, sin distinguir mayúsculas."}
    </p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '0.65rem', minWidth: 0 }}>
      <section style={panelStyle} aria-label={en ? "Proposed calls" : "Llamadas propuestas"}>
        <strong style={{ color: 'var(--ink)' }}>{en ? "1. Proposed calls" : "1. Llamadas propuestas"}</strong>
        {calls.map((call) => <pre key={call.id} style={codeStyle}>{JSON.stringify(call, null, 2)}</pre>)}
      </section>
      <section style={panelStyle} aria-label={en ? "Dispatcher responses" : "Respuestas del despachador"} aria-live="polite">
        <strong style={{ color: 'var(--ink)' }}>{en ? "2. Responses by ID" : "2. Respuestas por ID"}</strong>
        {displayed.map((result) => <div key={result.id} style={{ marginTop: '0.65rem', borderLeft: `3px solid ${result.status === 'ok' ? 'var(--viz-3)' : 'var(--viz-2)'}`, paddingLeft: '0.55rem', minWidth: 0 }}>
          <div style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', fontWeight: 650 }}>{result.id}: {result.status === 'ok' ? (en ? "simulated search" : "búsqueda simulada") : (en ? "validation error" : "error de validación")}</div>
          <pre style={codeStyle} lang="es">{result.content}</pre>
          {en && result.status === 'error' && <p style={codeStyle}>{EN_ERRORS[result.content]}</p>}
          {result.status === 'ok' && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0 0' }}>
            {result.truncated ? (en ? `Truncated content: ${result.content.length} of ${result.originalLength} characters.` : `Contenido recortado: ${result.content.length} de ${result.originalLength} caracteres.`) : (en ? `Full content: ${result.originalLength} characters.` : `Contenido completo: ${result.originalLength} caracteres.`)}
          </p>}
        </div>)}
      </section>
    </div>
    <p style={{ margin: '0.65rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      {en ? "The limit truncates the content of successful results only. It preserves the ID, status, truncation flag, and errors. The ID pairs each response with its call regardless of delivery order. The limit counts characters." : "El límite solo recorta el contenido de resultados correctos; el ID, el estado, la marca de recorte y los errores se conservan. Cambiar el orden de entrega no cambia a qué llamada corresponde cada respuesta. Los caracteres no son tokens."}
    </p>
  </Widget>;
}
