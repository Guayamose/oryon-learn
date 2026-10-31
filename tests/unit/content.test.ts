import { describe, expect, it } from 'vitest';

// norma de estilo de Oryon: nunca guion largo ni semilargo
const raw = import.meta.glob<string>('/src/content/modules/*.json', { eager: true, query: '?raw', import: 'default' });

describe('textos del temario', () => {
  it('no usan guion largo ni semilargo', () => {
    const bad = Object.entries(raw).filter(([, s]) => /[\u2014\u2013]/.test(s)).map(([f]) => f);
    expect(bad).toEqual([]);
  });

  it('no hablan del lector como «el usuario» en las frases típicas de las especificaciones', () => {
    const pat = /\b(El usuario (arrastra|mueve|ve|elige|cambia|compara|ajusta|pulsa|observa|desliza|activa|selecciona|introduce|comprueba|puede)|Permite al usuario|para el usuario,)/;
    const bad = Object.entries(raw).flatMap(([f, s]) => (pat.test(s) ? [f.split('/').pop()] : []));
    expect(bad).toEqual([]);
  });
});
