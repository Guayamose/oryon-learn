"""Ajuste descriptivo a puntos medidos; nunca extrapola ni prueba causalidad."""
import argparse
import json
import math
from pathlib import Path
import numpy as np

def fit(rows):
    if len(rows)<4:return None
    X=[];y=[]
    for parameters,p,n,k in rows:
        if n<=0:raise ValueError('Grupo vacío')
        # Corrección de medio conteo para permitir tasas observadas 0 y 1.
        smoothed=(p*n+.5)/(n+1);a=math.log(parameters/1e9);b=math.log(k)
        X.append([1,a,b,a*b]);y.append(math.log(smoothed/(1-smoothed)))
    X=np.asarray(X);y=np.asarray(y);coef,_,rank,_=np.linalg.lstsq(X,y,rcond=None)
    if rank<4:return None
    fitted=1/(1+np.exp(-(X@coef)))
    return {'coefficients':coef.tolist(),'features':['1','ln(N/1e9)','ln(k)','interacción'],
            'points':len(rows),'rmse_raw_accuracy':float(np.sqrt(np.mean((fitted-np.array([r[1] for r in rows]))**2))),
            'parameter_range':[min(r[0] for r in rows),max(r[0] for r in rows)],'k_range':[min(r[3] for r in rows),max(r[3] for r in rows)]}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--frontier',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    data=json.loads(Path(args.frontier).read_text(encoding='utf8'));result={}
    for subset in ('all','easy','hard'):
        result[subset]={}
        for metric in ('vote','oracle'):
            rows=[]
            for model in data['models'].values():
                group={'n':model['protocol']['count'],'curve':model['curve']} if subset=='all' else model.get('by_difficulty',{}).get(subset)
                if not group:continue
                rows.extend((model['parameters'],point[metric],group['n'],point['k']) for point in group['curve'])
            result[subset][metric]=fit(rows)
    result['warning']='Ajuste descriptivo con muestras compartidas entre k, sin independencia entre puntos; no extrapolar fuera del rango ni interpretar interacciones como efectos causales.'
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print('ajustes disponibles',[(s,m) for s in ('all','easy','hard') for m in ('vote','oracle') if result[s][m]])

if __name__=='__main__':main()
