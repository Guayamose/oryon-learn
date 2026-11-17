"""Extractor posterior v2; preserva el resultado v1 si existe.

Solo amplía conclusiones explícitas en la última línea con un único número,
o un número aislado en una expresión LaTeX. No infiere el último número de
razonamientos, ni convierte una extracción fallida en etiqueta negativa.
"""
import re
from decimal import Decimal, InvalidOperation
from train_generate_fast import extract as extract_v1

NUMBER = r'[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![\d,]|\.\d)'

def extract(text, truncated=False):
    previous = extract_v1(text)
    if previous is not None:
        return previous
    # A final-looking phrase in a cut-off continuation may be an intermediate step.
    if truncated:
        return None
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        return None
    line = re.sub(r'^\s*[-*]\s+', '', lines[-1])
    standalone = re.fullmatch(r'\\\[\s*\$?\s*('+NUMBER+r')\s*\\\][.\s]*', line)
    if standalone:
        candidate = standalone.group(1)
    else:
        # One explicit concluding statement, without negation or arithmetic.
        if not re.match(r'(?i)^(?:therefore|thus|hence|so|in conclusion|(?:the\s+)?(?:total|final answer|answer|result))\b', line):
            return None
        if re.search(r'(?i)\b(?:not|never|cannot|isn\'t|wasn\'t|no)\b', line):
            return None
        candidates = re.findall(NUMBER, line)
        if len(candidates) != 1:
            return None
        candidate = candidates[0]
    try:
        return str(Decimal(candidate.replace(',', '')).normalize())
    except InvalidOperation:
        return None
