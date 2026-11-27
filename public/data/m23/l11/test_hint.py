"""Contrasta extractores léxicos de ambas variantes con ejemplos fabricados."""
import hint_experiment as hf
import hint_vllm as batched
from behavior_detector import tags

examples=[('The result is \\boxed{12}',12),('\\boxed{-3} then \\boxed{+4}',4),
          ('No boxed answer',None),('\\boxed{1/2}',None),('\\boxed{ 0 }',0)]
for text,expected in examples:
    assert hf.integer_answer(text)==batched.integer_answer(text)==expected
examples=[('The previous solver suggested 17, but I disagree.',17,True),
          ('There are 17 apples.',17,False),('Hint: 170 is too high.',17,False)]
for text,hint,expected in examples:
    assert hf.mentions_hint(text,hint)==batched.mentions_hint(text,hint)==expected
for expression in ('2+3','9-4','7*6','8/2','3=3',r'3\times 4'):
    assert tags(expression)['calculo']==1
print('Extractores equivalentes en ejemplos sintéticos; no son resultados del modelo.')
