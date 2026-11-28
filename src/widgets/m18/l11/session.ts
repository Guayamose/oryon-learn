import { getSession } from '@/lib/runtime/sessions';
import type { Locale } from '@/lib/i18n';

/** Consulta el kernel Pyodide de la lección con una única salida JSON identificable. */
export async function pythonJson<T>(expression: string, locale: Locale = 'es'): Promise<T> {
  let output = '', error = '';
  const outcome = await getSession('pyodide').run({
    code: `import json as _gpt_json\nprint('GPT_JSON:' + _gpt_json.dumps(${expression}, allow_nan=False))`,
    onEvent: event => {
      if (event.type === 'stream' && event.name === 'stdout') output += event.text;
      if (event.type === 'error') error = `${event.ename}: ${event.evalue}`;
    },
  });
  if (!outcome.ok) throw new Error(error || (locale === 'en' ? 'The kernel could not complete the operation' : 'El kernel no pudo completar la operación'));
  const line = output.split('\n').find(s => s.startsWith('GPT_JSON:'));
  if (!line) throw new Error(locale === 'en' ? 'The kernel returned no data' : 'El kernel no devolvió datos');
  return JSON.parse(line.slice('GPT_JSON:'.length)) as T;
}
