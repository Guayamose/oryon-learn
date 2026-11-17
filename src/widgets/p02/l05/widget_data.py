"""Valores reproducibles para el control de dinámica del interactivo."""
import json
from pathlib import Path
from did import panel,twfe,bacon,aggregates

rows=[]
for slope in range(7):
    p=panel(slope=float(slope));b,_,w=twfe(p);_,_,cohort=aggregates(p)
    rows.append({'slope':slope,'twfe':b,'cohort':cohort,'truth':float(p.loc[p.treated==1,'effect'].mean()),
                 'bacon':bacon(p),'effect_weights':w.to_dict('records')})
with Path('widget_values.json').open('x',encoding='utf8') as f:json.dump(rows,f,indent=2)
