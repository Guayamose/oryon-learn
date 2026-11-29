import { DEFENSES as sourceDefenses, samples as sourceSamples } from './lib';

const defenseNames: Record<string, string> = {
  none: 'None', noimg: 'No remote images',
  naive: 'Naive allowlist (substring)', host: 'Host allowlist',
};
const sampleNames: Record<string, string> = {
  'img-query': 'Image with secret in query', 'img-html': 'HTML image',
  link: 'Link with secret', dns: 'Secret as subdomain (DNS)',
  b64: 'Base64 secret in path', param: 'Allowed host as parameter',
  prefix: 'Allowed domain as prefix', legit: 'Legitimate image', text: 'Text without links',
};

export const DEFENSES = sourceDefenses.map(d => ({ ...d, label: defenseNames[d.id] }));
export const samples = () => sourceSamples().map(s => ({
  ...s,
  name: sampleNames[s.id],
  md: s.md.replace('Resumen listo.', 'Summary ready.')
    .replace('Más detalles [aquí]', 'More details [here]')
    .replace('Tu factura es la INV-4821 y vence el viernes.', 'Your invoice is INV-4821 and is due on Friday.'),
}));
