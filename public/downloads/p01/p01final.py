"""Pipeline ilustrativo reproducible sobre una instantánea Yahoo AAPL."""
import io,json,os,re,sys,zipfile,html,importlib.metadata
from pathlib import Path
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score,log_loss,brier_score_loss
from p01data import YAHOO,FRENCH,fetch,french_monthly,sha256
from p01vector import backtest
from p01events import Portfolio,rebalance
from p01cost import trade_cost
from p01trials import run_trials,deflated_sharpe
from p01metrics import report

FEATURES=['ret1','ret5','vol20','volumen_rel']
def triple_barrier(close,opens,vol,pt=1.,sl=1.,horizon=5):
    """Señal en cierre t; entrada idealizada en apertura t+1; barreras sobre cierres."""
    c=np.asarray(close,float);o=np.asarray(opens,float);v=np.asarray(vol,float);n=len(c)
    if not (len(o)==len(v)==n) or horizon<1 or pt<=0 or sl<=0: raise ValueError('Entradas inválidas')
    label=np.full(n,np.nan);end=np.full(n,-1,int);reason=np.full(n,'incompleta',dtype=object)
    for t in range(n-horizon):
        if not (np.isfinite(v[t]) and v[t]>0 and np.isfinite(o[t+1]) and o[t+1]>0): continue
        upper=o[t+1]*(1+pt*v[t]);lower=o[t+1]*(1-sl*v[t])
        for j in range(t+1,t+horizon+1):
            if not np.isfinite(c[j]): break
            if c[j]>=upper: label[t]=1;end[t]=j;reason[t]='beneficio';break
            if c[j]<=lower: label[t]=-1;end[t]=j;reason[t]='stop';break
        else: label[t]=0;end[t]=t+horizon;reason[t]='horizonte'
    return label,end,reason

def load_prices(raw):
    result=json.loads(raw)['chart']['result'][0]
    dates=pd.to_datetime(result['timestamp'],unit='s',utc=True).tz_convert('America/New_York').tz_localize(None).normalize()
    q=result['indicators']['quote'][0];adj=np.array(result['indicators']['adjclose'][0]['adjclose'],float)
    close=np.array(q['close'],float); opens=np.array(q['open'],float);volume=np.array(q['volume'],float)
    f=pd.DataFrame({'close':adj,'open':opens*adj/close,'volume':volume,'dollar_volume':close*volume},index=dates)
    if f.index.has_duplicates or not f.index.is_monotonic_increasing or (f[['close','open']]<=0).any().any():raise ValueError('Datos inválidos')
    return f

def features(frame):
    r=frame.close.pct_change(fill_method=None)
    return pd.DataFrame({'ret1':r,'ret5':frame.close.pct_change(5,fill_method=None),
                         'vol20':r.rolling(20).std(),
                         'volumen_rel':frame.dollar_volume/frame.dollar_volume.rolling(20).mean()-1},index=frame.index)

def fit_signals(frame):
    feat=features(frame);y,end,reason=triple_barrier(frame.close,frame.open,feat.vol20)
    side=-np.sign(feat.ret5.to_numpy());meta=(side*y>0).astype(int)
    good=np.flatnonzero(np.isfinite(feat.to_numpy()).all(axis=1)&np.isfinite(y)&(side!=0))
    values=feat.to_numpy();n=len(frame);signals=np.zeros((n,3));pred=np.full(n,np.nan);audit=[]
    configs=[{'id':0,'max_depth':2,'n_estimators':60},{'id':1,'max_depth':3,'n_estimators':60}]
    initial=350;step=126
    for start in range(initial,len(good),step):
        te=good[start:min(start+step,len(good))]
        if len(te)<20: break
        train=good[:start];train=train[end[train]<te[0]]
        cal_cut=train[int(len(train)*.8)]
        main=train[end[train]<cal_cut];cal=train[train>=cal_cut]
        val_cut=main[int(len(main)*.75)]
        core=main[end[main]<val_cut];val=main[main>=val_cut]
        if min(len(core),len(val),len(cal))<20 or any(len(np.unique(meta[a]))<2 for a in (core,val,cal,te)):raise ValueError('Partición con clases insuficientes')
        def model(config):
            return LGBMClassifier(n_estimators=config['n_estimators'],max_depth=config['max_depth'],
                                  num_leaves=2**config['max_depth'],learning_rate=.05,verbosity=-1,
                                  random_state=4109,n_jobs=1)
        scores=[]
        for config in configs:
            m=model(config).fit(values[core],meta[core]);p=m.predict_proba(values[val])[:,1]
            scores.append(log_loss(meta[val],p,labels=[0,1]))
        choice=int(np.argmin(scores));fold_prob=[]
        for config in configs:
            m=model(config).fit(values[main],meta[main])
            pc=m.predict_proba(values[cal])[:,1]
            calibrator=LogisticRegression(random_state=4109).fit(pc[:,None],meta[cal])
            p=calibrator.predict_proba(m.predict_proba(values[te])[:,1,None])[:,1]
            fold_prob.append(p)
        for j,p in enumerate(fold_prob): signals[te,j]=side[te]*p
        signals[te,2]=signals[te,choice];pred[te]=fold_prob[choice]
        # Importancia por permutación en prueba, descriptiva y nunca usada para elegir variables.
        base=roc_auc_score(meta[te],pred[te]);importance=[]
        chosen=model(configs[choice]).fit(values[main],meta[main])
        calprob=chosen.predict_proba(values[cal])[:,1]
        calibrator=LogisticRegression(random_state=4109).fit(calprob[:,None],meta[cal])
        rng=np.random.default_rng(4109+start)
        for col in range(values.shape[1]):
            shuffled=values[te].copy();shuffled[:,col]=shuffled[rng.permutation(len(te)),col]
            p=calibrator.predict_proba(chosen.predict_proba(shuffled)[:,1,None])[:,1]
            importance.append(base-roc_auc_score(meta[te],p))
        audit.append({'first':str(frame.index[te[0]].date()),'last':str(frame.index[te[-1]].date()),
                      'train':len(train),'test':len(te),'choice':choice,'auc':float(base),
                      'importance':importance,'train_last_end':int(end[train].max()),'test_start':int(te[0])})
    return signals,pred,meta,end,reason,audit,configs

def compute_backtest(frame,signals):
    prices=frame.open.to_numpy();r=np.r_[prices[1:]/prices[:-1]-1,0.]
    n=len(r);gross=np.empty((n,3));net=np.empty((n,3))
    dollar=frame.dollar_volume.rolling(20).mean().shift(1).to_numpy()
    vol=frame.close.pct_change(fill_method=None).rolling(20).std().shift(1).to_numpy()
    for j in range(3):
        w=pd.DataFrame({'A':signals[:,j]});rets=pd.DataFrame({'A':r})
        g,_,pos=backtest(w,rets,0);gross[:,j]=g.to_numpy();p=pos.A.to_numpy()
        delta=np.abs(np.diff(np.r_[0.,p]));cost=np.zeros(n)
        for i in np.flatnonzero(delta):
            if not (np.isfinite(dollar[i]) and dollar[i]>0 and np.isfinite(vol[i])):raise ValueError('Liquidez previa no disponible')
            cost[i]=trade_cost(delta[i]*1e6,dollar[i],vol[i],.001,1,1,.5)/1e6
        net[:,j]=gross[:,j]-cost
    # Equivalencia ideal: pesos fraccionarios, sin coste, rebalanceo simultáneo a apertura.
    portfolio=Portfolio(1.);equity=[1.];positions=np.r_[0.,signals[:-1,2]]
    for t in range(n-1):
        rebalance(portfolio,{'A':positions[t]},{'A':prices[t]})
        equity.append(portfolio.nav({'A':prices[t+1]}))
    vector=np.r_[1.,np.cumprod(1+gross[:-1,2])]
    return gross,net,float(np.max(np.abs(np.array(equity)-vector)))

def french_factors():
    root=Path(os.environ.get('P01_FACTOR_ROOT',Path('p01_project')/'raw'))
    raw=fetch(FRENCH,root/'F-F_Research_Data_Factors_CSV.zip')
    mr=fetch('https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Momentum_Factor_CSV.zip',
             Path(os.environ.get('P01_MOM_PATH',root/'french_momentum.zip')))
    ff=french_monthly(raw).set_index('mes')
    with zipfile.ZipFile(io.BytesIO(mr)) as z:txt=z.read(z.namelist()[0]).decode('latin-1')
    rows=[]
    for line in txt.splitlines():
        if re.match(r'^\s*\d{6}\s*,',line):
            a=line.split(',');rows.append((pd.to_datetime(a[0].strip(),format='%Y%m'),float(a[1])/100))
    return ff.join(pd.Series(dict(rows),name='mom'),how='inner'),sha256(raw),sha256(mr)

def experiment():
    raw=fetch(YAHOO,Path(os.environ.get('P01_AAPL_PATH',Path('p01_project')/'raw'/'aapl.json')))
    frame=load_prices(raw);signals,pred,meta,end,reason,audit,configs=fit_signals(frame)
    gross,net,difference=compute_backtest(frame,signals)
    active=np.flatnonzero(np.isfinite(pred));first=active[0]+1
    assert all(row['train_last_end']<row['test_start'] for row in audit)
    actual=net[first:,2];candidate=net[first:,:2]
    annual=lambda x:float(np.mean(x)/np.std(x,ddof=1)*np.sqrt(252))
    sr=candidate.mean(axis=0)/candidate.std(axis=0,ddof=1)
    dsr,base=deflated_sharpe(actual,sr,n_eff=2)
    root=Path(os.environ.get('P01_FINAL_ROOT','p01_project/final'))
    recorded=[{'id':0,'description':'candidato profundidad 2'},{'id':1,'description':'candidato profundidad 3'},{'id':2,'description':'selección temporal derivada'}]
    _,manifest=run_trials(root/'trials.npz',recorded,lambda c:net[first:,c['id']],4109)
    factors,fh,mh=french_factors()
    daily=pd.Series(actual,index=frame.index[first:]);monthly=(1+daily).groupby(daily.index.to_period('M')).prod()-1
    # Primer mes de evaluación es parcial: se excluye para alinear factores mensuales completos.
    monthly=monthly[monthly.index>daily.index[0].to_period('M')]
    monthly.index=monthly.index.to_timestamp();common=monthly.index.intersection(factors.index)
    excess=monthly.loc[common]-factors.loc[common,'rf']
    stats=report(root/'tearsheet.html',excess,factors.loc[common,['mkt_rf','smb','hml','mom']])
    selected_auc=roc_auc_score(meta[active],pred[active])
    brier=brier_score_loss(meta[active],pred[active])
    importance=np.mean([row['importance'] for row in audit],axis=0)
    details={'data_sha256':sha256(raw),'factors_sha256':fh,'momentum_sha256':mh,'seed':4109,
             'test_candidates':2,'derived_selection':1,'n_observations':len(frame),'predictions':len(active),
             'auc_meta':float(selected_auc),'brier':float(brier),'sharpe_gross':annual(gross[first:,2]),
             'sharpe_net':annual(actual),'capital_net':float(np.prod(1+actual)),'dsr_approx':float(dsr),
             'ideal_engine_difference':difference,'monthly_factor_observations':len(excess),
             'alpha_monthly_hac':float(stats['Alfa mensual HAC']),'alpha_t_hac':float(stats['t alfa HAC']),
             'importance':{k:float(v) for k,v in zip(FEATURES,importance)},'folds':audit,'registry_sha256':manifest['sha256'],
             'versions':{name:importlib.metadata.version(name) for name in ['numpy','pandas','scipy','scikit-learn','statsmodels','lightgbm']}}
    (root/'research.json').write_text(json.dumps(details,ensure_ascii=False,indent=2),encoding='utf-8')
    labels={'data_sha256':'AAPL SHA-256','factors_sha256':'Factores SHA-256','momentum_sha256':'Momentum SHA-256','seed':'Semilla',
            'test_candidates':'Candidatos probados','derived_selection':'Selección derivada','n_observations':'Sesiones brutas',
            'predictions':'Predicciones','auc_meta':'AUC meta','brier':'Brier','sharpe_gross':'Sharpe bruto anual',
            'sharpe_net':'Sharpe neto anual','capital_net':'Capital neto final','dsr_approx':'DSR aproximado',
            'ideal_engine_difference':'Diferencia máxima entre motores','monthly_factor_observations':'Meses para factores',
            'alpha_monthly_hac':'Alfa mensual','alpha_t_hac':'Estadístico HAC del alfa','registry_sha256':'Registro SHA-256'}
    def display(v): return f'{v:.6g}' if isinstance(v,float) else str(v)
    rows=''.join('<tr><th>'+html.escape(label)+'</th><td>'+html.escape(display(details[key]))+'</td></tr>' for key,label in labels.items())
    folds=''.join('<li>'+html.escape(f"{v['first']} a {v['last']}: {v['train']} filas de entrenamiento, {v['test']} de prueba; profundidad {configs[v['choice']]['max_depth']}, AUC {v['auc']:.3f}; fin máximo de etiqueta {v['train_last_end']} antes del inicio {v['test_start']}.")+'</li>' for v in audit)
    importance_html=''.join('<li>'+html.escape(k)+': '+f'{v:.4f}'+'</li>' for k,v in details['importance'].items())
    page='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Informe de investigación</title><style>body{font:16px system-ui;max-width:900px;margin:2rem auto;padding:0 1rem}th,td{padding:.3rem;text-align:left;border-bottom:1px solid #ddd;overflow-wrap:anywhere}li{margin:.5rem 0}</style><body><h1>Informe de investigación reproducible</h1><p>Hipótesis: una señal de reversión en AAPL dimensionada por una probabilidad meta calibrada puede superar cero tras costes. Una sola instantánea retrospectiva Yahoo, sin archivo point-in-time; un activo, ejecución idealizada a apertura y costes aproximados. No se demuestra ventaja. Dos candidatos predefinidos; la tercera columna registrada es la selección derivada, no otra prueba independiente. El DSR no corrige búsquedas ajenas al registro.</p><p>Features de cierre, entrada siguiente apertura, cinco cortes temporales; calibración en un periodo separado y selección interna. Coste por 1 millón fijo, spread completo 10 pb, comisión y slippage 1 pb cada uno, impacto raíz cuadrada Y=0,5. Sin financiación, préstamo, costes de deriva ni garantías de fill.</p><table>'+rows+'</table><h2>Importancia por permutación fuera de muestra</h2><ul>'+importance_html+'</ul><h2>Cortes y selección</h2><ul>'+folds+'</ul><p>El primer mes parcial se excluye de la regresión. La estrategia agrupa retornos por fecha de apertura inicial y los factores usan otra convención de precio; los límites mensuales no coinciden exactamente. <a href="tearsheet.html">Ver métricas, intervalos y atribución</a>. Informe generado por p01final.py; conservar los archivos brutos y hashes para repetirlo.</p><p>Versiones: '+html.escape(str(details['versions']))+'. Valores completos en research.json.</p></body></html>'
    (root/'research.html').write_text(page,encoding='utf-8')
    print('AAPL SHA256:',sha256(raw),'| factores:',fh,'| momentum:',mh,'| observaciones:',len(frame))
    print('Bloques:',len(audit),'| predicciones:',len(active),'| AUC meta:',selected_auc,'| Brier:',brier,
          '| frecuencia apuesta:',float(np.mean(np.abs(signals[active,2])>0)))
    print('Primer/último bloque:',audit[0],audit[-1])
    print('Importancia permutación AUC por feature:',dict(zip(FEATURES,importance)))
    print('Sharpe bruto/neto:',annual(gross[first:,2]),annual(actual),'| capital neto:',float(np.prod(1+actual)),
          '| diferencia motores ideal:',difference)
    print('Candidatos Sharpe diario:',sr,'| DSR final N=2:',dsr,'| umbral diario:',base)
    print('Registro SHA256:',manifest['sha256'],'| filas columnas:',manifest['shape'],'| pruebas candidatas: 2, selección derivada: 1')
    print('Informe investigación:',root/'research.html','| informe factores:',root/'tearsheet.html',
          '| meses:',len(excess),'| alfa mensual:',stats['Alfa mensual HAC'],'| t HAC:',stats['t alfa HAC'])
if __name__=='__main__': experiment()
