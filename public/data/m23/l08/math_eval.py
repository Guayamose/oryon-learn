"""Extracción conservadora y comparación simbólica para MATH-500."""
from math_verify import parse,verify

def grade(gold,answer):
    # Sin timeout interno: el wrapper por procesos falla en este Windows. Las
    # extracciones vacías se conservan como abstención, no como error del modelo.
    if r'\boxed' not in answer: return None
    g=[x for x in parse('$'+gold+'$',parsing_timeout=None) if not isinstance(x,str)]
    p=[x for x in parse(answer,parsing_timeout=None) if not isinstance(x,str)]
    if not g or not p: return None
    return bool(verify(g,p,timeout_seconds=None))
