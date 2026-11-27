"""Recompensa de formato gradual y corrección exacta, evaluadas por separado."""
import re
from countdown import evaluate_expression,rewards

def format_progress(text):
    # Solo se premia una secuencia ordenada que empieza al inicio del texto.
    text=text.strip()
    if not text.startswith('<think>'):return 0.
    score=.25;pos=len('<think>')
    for tag in ('</think>','<answer>','</answer>'):
        index=text.find(tag,pos)
        if index<0:return score
        pos=index+len(tag);score+=.25
    # La puntuación completa exige el formato estricto, sin contenido posterior.
    return score if re.fullmatch(r'<think>.*?</think>\s*<answer>\s*.*?\s*</answer>',text,re.S) else .75

def grade(text,numbers,target):
    # No buscar expresiones en el razonamiento: solo una respuesta delimitada.
    matches=re.findall(r'<answer>\s*(.*?)\s*</answer>',text,re.S)
    value=evaluate_expression(matches[0],numbers) if len(matches)==1 else None
    strict=rewards(text,numbers,target)
    return {'format':format_progress(text),'strict_format':strict['format'],
            'correct':int(value==target) if value is not None else 0,
            'strict_correct':strict['correct'],'value':str(value) if value is not None else None}
