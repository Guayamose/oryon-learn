"""Estructuras mínimas de revisión y respuesta para researchkit."""
from dataclasses import dataclass


@dataclass
class Weakness:
    id: str
    location: str
    concern: str
    request: str

    def validate(self):
        if not all(x.strip() for x in (self.id, self.location, self.concern, self.request)):
            raise ValueError('Falta id, evidencia, consecuencia o petición')


@dataclass
class Response:
    weakness_id: str
    text: str

    def validate(self, weaknesses):
        if not self.text.strip() or self.weakness_id not in {w.id for w in weaknesses}:
            raise ValueError('Respuesta vacía o sin objeción correspondiente')


def export_review(summary, strengths, weaknesses, questions, rating, confidence, responses):
    if (not summary.strip() or not strengths or not all(s.strip() for s in strengths)
            or not questions or not all(q.strip() for q in questions)):
        raise ValueError('Faltan resumen, fortalezas o preguntas')
    if any(isinstance(x, bool) or not isinstance(x, int) or x not in range(1, 6)
           for x in (rating, confidence)):
        raise ValueError('Valoración y confianza deben ser enteros de 1 a 5')
    for w in weaknesses:
        w.validate()
    if len({w.id for w in weaknesses}) != len(weaknesses):
        raise ValueError('IDs duplicados')
    for r in responses:
        r.validate(weaknesses)
    lines = ['# Revisión', summary, f'Valoración: {rating}/5; confianza: {confidence}/5',
             '## Fortalezas'] + [f'- {s}' for s in strengths]
    for w in weaknesses:
        lines += [f'## Debilidad {w.id}', f'Evidencia: {w.location}',
                  f'Consecuencia: {w.concern}', f'Petición: {w.request}']
    lines += ['## Preguntas'] + [f'- {q}' for q in questions]
    for r in responses:
        lines += [f'## Respuesta a {r.weakness_id}', r.text]
    return '\n'.join(lines)
