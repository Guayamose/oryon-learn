import { getSession, LabUnavailableError } from '@/lib/runtime/sessions';
import type { Locale } from '@/lib/i18n';

/** Lee una expresión JSON del kernel local compartido con las celdas de la lección. */
export async function localJson<T>(expression: string, locale: Locale = 'es'): Promise<T> {
  let output = '', error = '';
  let session;
  try {
    session = getSession('local');
  } catch (error) {
    if (locale === 'en' && error instanceof LabUnavailableError) throw new Error('The local lab is not connected. Start it with npm run lab.');
    throw error;
  }
  const outcome = await session.run({ code: `import json as _l12_json\nprint('L12_JSON:' + _l12_json.dumps(${expression}, allow_nan=False))`, onEvent: event => {
    if (event.type === 'stream' && event.name === 'stdout') output += event.text;
    if (event.type === 'error') error = `${event.ename}: ${event.evalue}`;
  } });
  if (!outcome.ok) throw new Error(error || (locale === 'en' ? 'The query did not complete' : 'La consulta no se completó'));
  const line = output.split('\n').find(s => s.startsWith('L12_JSON:'));
  if (!line) throw new Error(locale === 'en' ? 'No result arrived from the kernel' : 'No llegó el resultado del kernel');
  return JSON.parse(line.slice('L12_JSON:'.length)) as T;
}
