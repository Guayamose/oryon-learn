import { describe, expect, it } from 'vitest';
import { quizOptionOrder, referencesOptionPosition } from '@/components/exercises/quizOrder';

describe('orden de respuestas de un test', () => {
  const options = ['correcta', 'incorrecta 1', 'incorrecta 2', 'incorrecta 3'];

  it('da la misma permutación en cada renderizado sin perder opciones', () => {
    const order = quizOptionOrder('test-uno', '¿Cuál?', options);
    expect(quizOptionOrder('test-uno', '¿Cuál?', options)).toEqual(order);
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
    expect(options).toEqual(['correcta', 'incorrecta 1', 'incorrecta 2', 'incorrecta 3']);
  });

  it('reparte respuestas originalmente primeras entre diferentes posiciones', () => {
    const positions = new Set(Array.from({ length: 40 }, (_, n) => quizOptionOrder(`ejercicio-${n}`, '¿Cuál?', options).indexOf(0)));
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });

  it('mantiene al final las opciones que dependen de las anteriores', () => {
    for (const final of ['Ninguna de las anteriores.', 'Todas las anteriores', 'Ambas', 'Ninguna', 'Las dos anteriores son correctas', 'Todas las respuestas anteriores son verdaderas']) {
      const order = quizOptionOrder('test-dos', '¿Cuál?', [...options, final]);
      expect(order.at(-1)).toBe(4);
      expect([...order].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('no altera una opción agregada que originalmente no estaba al final', () => {
    expect(quizOptionOrder('test-tres', '¿Cuál?', ['Uno', 'Ninguna de las anteriores', 'Dos'])).toEqual([0, 1, 2]);
  });

  it('conserva el orden cuando una explicación menciona posiciones', () => {
    for (const text of ['Como la opción C.', 'las opciones B y D', 'la opción b', 'la primera opción', 'de la última opción', 'la 1 y la 3', 'la alternativa 2', 'La primera y la tercera lo son.']) {
      expect(referencesOptionPosition(text)).toBe(true);
      expect(quizOptionOrder('test-cuatro', '¿Cuál?', options, [text])).toEqual([0, 1, 2, 3]);
    }
  });

  it('no interpreta etiquetas de matrices o modelos como posiciones del test', () => {
    expect(referencesOptionPosition('El modelo A y el modelo B tienen la misma salida.')).toBe(false);
    expect(referencesOptionPosition('El gradiente se acumula en la primera capa y en la segunda etapa.')).toBe(false);
  });

  it('permite barajar referencias a objetos presentados en la pregunta', () => {
    const selections = Array.from({ length: 20 }, (_, n) => quizOptionOrder(`modelo-${n}`, 'Compara dos modelos.', ['El primero acierta', 'El segundo acierta']));
    expect(selections.some((order) => order[0] === 1)).toBe(true);
  });

  it('conserva el orden si una opción remite explícitamente a otras', () => {
    expect(quizOptionOrder('test', '¿Cuál?', ['La primera y la segunda son correctas', 'Otra', 'Otra más'])).toEqual([0, 1, 2]);
  });

  it('no aplica una excepción revisada a otro contenido con el mismo id', () => {
    expect(quizOptionOrder('lockfile-bits', '¿Cuál?', options, ['La primera opción es falsa.'])).toEqual([0, 1, 2, 3]);
  });
});
