"""Verificador numérico estricto para el prototipo GRPO de p08-l07."""
from decimal import Decimal, InvalidOperation
import re

NUMBER = re.compile(r'[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?')
FINAL = re.compile(r'<respuesta>\s*([^<>]+?)\s*</respuesta>\s*\Z')

def number(text):
    text = text.strip()
    if not NUMBER.fullmatch(text):
        return None
    try:
        value = Decimal(text.replace(',', ''))
        return value if value.is_finite() else None
    except InvalidOperation:
        return None

def gsm_gold(answer):
    before, sep, last = answer.rpartition('####')
    if not sep or number(last) is None:
        raise ValueError('Etiqueta GSM8K no interpretable')
    return number(last)

def verify(text, gold):
    if text.count('<respuesta>') != 1 or text.count('</respuesta>') != 1:
        return {'format': 0, 'correct': 0}
    match = FINAL.search(text)
    value = number(match.group(1)) if match else None
    return {'format': int(value is not None), 'correct': int(value is not None and value == gold)}

if __name__ == '__main__':
    gold = gsm_gold('Cálculo. #### 1,200')
    cases = {
        'bien <respuesta>1200</respuesta>': (1, 1),
        'bien <respuesta>1,200.0</respuesta>': (1, 1),
        'mal <respuesta>1201</respuesta>': (1, 0),
        '<respuesta>1200</respuesta> texto posterior': (0, 0),
        '<respuesta>1</respuesta> <respuesta>1200</respuesta>': (0, 0),
        '<respuesta>1 o 1200</respuesta>': (0, 0),
        '<respuesta>12,00</respuesta>': (0, 0),
        '<respuesta>NaN</respuesta>': (0, 0),
        '1200 sin etiqueta': (0, 0),
    }
    for text, expected in cases.items():
        result = verify(text, gold)
        assert (result['format'], result['correct']) == expected, (text, result)
    print('9 controles adversarios del verificador: correctos')
