"""Indicadores léxicos y clasificador débil de trazas, sin etiquetas humanas."""
import argparse
from collections import Counter,defaultdict
import json
from pathlib import Path
import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_score,recall_score

PATTERNS={
 'plan':re.compile(r'\b(?:first|plan|steps|strategy)\b',re.I),
 'calculo':re.compile(r'\d\s*(?:[+*/=\-]|\\times|\\div)\s*\d'),
 'verificacion':re.compile(r'\b(?:check|verify|verification|double.check)\b',re.I),
 'retroceso':re.compile(r'\b(?:wait|reconsider|instead|backtrack)\b',re.I),
}

def lines(text):
    parts=[x.strip() for x in text.splitlines() if x.strip()]
    return parts if parts else [text.strip()] if text.strip() else []

def tags(text):return {name:int(bool(pattern.search(text))) for name,pattern in PATTERNS.items()}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--traces',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);ap.add_argument('--condition',default='cap1024')
    args=ap.parse_args();folder=Path(args.traces)
    rows=[json.loads((folder/f'{i:03d}-{args.condition}.json').read_text(encoding='utf8')) for i in range(args.count)]
    instances=[];by_outcome=defaultdict(list)
    for row in rows:
        chunks=lines(row['thought']); total=len(chunks)
        for index,chunk in enumerate(chunks):
            item={'problem':row['problem'],'position':(index+.5)/total,'text':chunk,
                  'correct':row['correct'],'tags':tags(chunk)}
            instances.append(item)
            if row['correct'] is not None:by_outcome[str(row['correct'])].append(item)
    split=args.count//2
    training=[x for x in instances if x['problem']<split]
    test=[x for x in instances if x['problem']>=split]
    if not training or not test:raise ValueError('Faltan trazas en una de las particiones')
    vectorizer=TfidfVectorizer(ngram_range=(1,2),min_df=1,max_features=20000)
    X=vectorizer.fit_transform([x['text'] for x in training]);Y=vectorizer.transform([x['text'] for x in test])
    metrics={}
    for label in PATTERNS:
        train_y=[x['tags'][label] for x in training];test_y=[x['tags'][label] for x in test]
        if len(set(train_y))<2:
            metrics[label]={'status':'una clase en entrenamiento'};continue
        clf=LogisticRegression(max_iter=400,random_state=42).fit(X,train_y)
        pred=clf.predict(Y)
        metrics[label]={'precision_against_rules':precision_score(test_y,pred,zero_division=0),
                        'recall_against_rules':recall_score(test_y,pred,zero_division=0),
                        'test_rule_positives':sum(test_y)}
    by_group={}
    for name,items in by_outcome.items():
        by_group[name]={'lines':len(items),'rates':{label:sum(x['tags'][label] for x in items)/len(items) for label in PATTERNS}}
    summary={'training_lines':len(training),'test_lines':len(test),'classifier':metrics,
             'by_outcome':by_group,'abstained_traces':sum(r['correct'] is None for r in rows),
             'warning':'Etiquetas léxicas automáticas; el clasificador se compara con esas reglas, no con anotaciones humanas.',
             'instances':instances}
    Path(args.output).write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print('líneas entrenamiento/prueba',len(training),len(test),'abstenciones',summary['abstained_traces'],flush=True)

if __name__=='__main__':main()
