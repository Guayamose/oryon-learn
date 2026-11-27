"""Ablación controlada de nombres, descripciones y herramientas parecidas."""
import copy
import json
from tool_bank import tool_bank


def configure(row,size=8,opaque=False,ambiguous=False,similar=False):
    base=tool_bank(size)
    result=copy.deepcopy(row)
    rename={tool['name']:f'function_{i:02d}' for i,tool in enumerate(base)}
    if similar and size==60:
        alternatives=['Add two integers and then add one.', 'Subtract the second integer from the first and add one.',
          'Multiply two integers and add one.', 'Divide numerator by denominator and add one.',
          'Convert text to lowercase.', 'Count characters in text.', 'Reverse word order in text.',
          'Check whether an integer is odd.']
        # Distractores con la misma firma, pero operaciones declaradas diferentes.
        for i in range(52):
            ref=base[i%8]
            base[8+i]={'name':f'alternative_{i:02d}_{ref["name"]}',
                       'description':alternatives[i%8],
                       'parameters':copy.deepcopy(ref['parameters'])}
        rename={tool['name']:f'function_{i:02d}' for i,tool in enumerate(base)}
    for tool in base:
        if opaque:tool['name']=rename[tool['name']]
        if ambiguous:tool['description']='Perform an operation on the supplied input.'
    if opaque:result['expected']['name']=rename[result['expected']['name']]
    return result,base
