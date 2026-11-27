"""Concilia dos revisiones por asistentes sin modificar las etiquetas originales."""
import hashlib
import json
from pathlib import Path

FOLDER=Path(__file__).resolve().parent
ORIGINAL=FOLDER/'assistant_audit_50.json'
SECOND_A=FOLDER/'assistant_audit_50_independent_00_24.json'
SECOND_B=FOLDER/'assistant_audit_50_independent_25_49.json'
OUT=FOLDER/'assistant_audit_50_adjudicated.json'
MANIFEST=FOLDER/'assistant_audit_50_adjudication_manifest.json'
EXPECTED=('54df07a6046184d3ed3ee6681b51e7983755554dac54bfb3cc8da8d3b43f92a3',
          '790bb8a00ae57c26265b3ddb797b9721a516dcbf4dbbb951ff25b19047a28f66',
          '4a01621a78fbac7f8f276d335bd38189e97fa3d2106120ebecb9840b214e632f')

DECISIONS={
  13:{'first_error':2,'scorable':True,
      'note':'La línea 1 expresa dividir por una cantidad por tomate que puede derivarse de 16/3; llama peso a una cantidad descrita como volumen, uso de unidades ambiguo. La línea 2 es el primer error numérico inequívoco: 8 onzas por tomate no se deduce; con 16/3 resultan 12 tomates. La revisión independiente señala la línea 1 por la terminología dimensional.'},
  14:{'first_error':None,'scorable':False,
      'note':'El referente de un cuarto no está especificado inequívocamente. Si se refiere a la caja de 1500 piezas, 375 y 2375 son coherentes; si se refiere a la caja de 500, se obtiene la referencia 2125. La respuesta difiere de la referencia, pero no hay primer error inequívoco: excluir de la puntuación principal.'},
  17:{'first_error':1,'scorable':True,
      'note':'3 huevos diarios por 5 días son 15: la primera línea es un cálculo innecesario, no una igualdad falsa. El primer error inequívoco llega en la línea 1, al restar consumo de cinco días de una producción de un día; además quedan por restar 4 huevos diarios de las magdalenas.'},
}

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    sources=(ORIGINAL,SECOND_A,SECOND_B)
    if tuple(sha(p) for p in sources)!=EXPECTED:raise ValueError('Fuentes de revisión alteradas')
    old=json.loads(ORIGINAL.read_text(encoding='utf8'))
    second=json.loads(SECOND_A.read_text(encoding='utf8'))+json.loads(SECOND_B.read_text(encoding='utf8'))
    if len(old)!=50 or len(second)!=50:raise ValueError('Se requieren 50 revisiones por cada parte')
    rows=[];disagreements=[]
    for i,(a,b) in enumerate(zip(old,second)):
        if (a['problem'],a['sample'])!=(b['problem'],b['sample']):raise ValueError('Las soluciones no coinciden')
        if a['first_error']!=b['first_error']:disagreements.append(i)
        row=dict(a)
        row.update({'original_first_error':a['first_error'],'independent_first_error':b['first_error'],
                    'scorable':True,'ambiguous':bool(b.get('ambiguity')),
                    'independent_note':b['note'], 'ambiguity_note':b.get('ambiguity')})
        if i in DECISIONS:
            d=DECISIONS[i];row['first_error']=d['first_error'];row['scorable']=d['scorable']
            row['adjudication_note']=d['note']
            if i==13:row['ambiguous']=True
        rows.append(row)
    if disagreements!=[13,14,17]:raise ValueError('Los desacuerdos difieren de la revisión esperada')
    for row in rows:
        if row['first_error'] is not None and not 0<=row['first_error']<len(row['steps']):raise ValueError('Índice fuera de pasos')
    OUT.write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
    manifest={'origin':'Dos revisiones independientes por asistentes y adjudicación por asistente; no son anotaciones humanas.',
              'sources':[{'path':p.name,'sha256':sha(p)} for p in sources],
              'adjudication_code_sha256':sha(Path(__file__)),'adjudicated_sha256':sha(OUT),
              'reviewed_cases':50,'disagreement_indices':disagreements,
              'unscorable_indices':[i for i,r in enumerate(rows) if not r['scorable']],
              'ambiguous_indices':[i for i,r in enumerate(rows) if r['ambiguous']],
              'metric':'Localización exacta se calcula solo sobre casos puntuables con primer error identificado; sensibilidad sin casos ambiguos se informa aparte.'}
    MANIFEST.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    print('50 revisadas por asistentes; tres desacuerdos adjudicados; una excluida de puntuación')

if __name__=='__main__':main()
