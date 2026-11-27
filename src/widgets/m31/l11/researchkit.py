"""Planes de hipótesis comprobables para el cuaderno de investigación.

La comprobación lógica trabaja sobre efectos candidatos explícitos; no
demuestra por sí sola la calidad científica ni la validez de un contraste.
"""
from dataclasses import asdict, dataclass
from datetime import date
import hashlib
import json
import math
import numpy as np


def _text(value, name):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{name} debe ser texto no vacío')
    return value.strip()


def _finite(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f'{name} debe ser un número finito')
    try:
        converted = float(value)
    except OverflowError as exc:
        raise ValueError(f'{name} debe ser un número finito') from exc
    if not math.isfinite(converted):
        raise ValueError(f'{name} debe ser un número finito')
    return converted


@dataclass(frozen=True)
class ResearchQuestion:
    question: str
    population: str
    intervention: str
    comparator: str

    def __post_init__(self):
        for name in ('question', 'population', 'intervention', 'comparator'):
            object.__setattr__(self, name, _text(getattr(self, name), name))


@dataclass(frozen=True)
class Prediction:
    metric: str
    direction: str
    min_effect: float
    refutation: str
    possible_effects: tuple[float, ...]

    def __post_init__(self):
        object.__setattr__(self, 'metric', _text(self.metric, 'metric'))
        object.__setattr__(self, 'refutation', _text(self.refutation, 'refutation'))
        if self.direction not in ('increase', 'decrease', 'two_sided'):
            raise ValueError('direction debe ser increase, decrease o two_sided')
        size = _finite(self.min_effect, 'min_effect')
        if size <= 0:
            raise ValueError('min_effect debe ser positivo')
        object.__setattr__(self, 'min_effect', size)
        if not isinstance(self.possible_effects, (tuple, list)):
            raise ValueError('possible_effects debe ser una lista o tupla de efectos')
        effects = tuple(_finite(x, 'possible_effects') for x in self.possible_effects)
        if len(set(effects)) < 2:
            raise ValueError('se requieren al menos dos efectos posibles distintos')
        object.__setattr__(self, 'possible_effects', effects)
        statuses = {self.supports(x) for x in effects}
        if statuses != {False, True}:
            raise ValueError('los efectos candidatos deben incluir apoyo y refutación')

    def supports(self, effect):
        """La diferencia es intervención menos comparador, en unidades de metric."""
        value = _finite(effect, 'effect')
        if self.direction == 'increase':
            return value >= self.min_effect
        if self.direction == 'decrease':
            return value <= -self.min_effect
        return abs(value) >= self.min_effect


@dataclass(frozen=True)
class Hypothesis:
    claim: str
    question: ResearchQuestion
    predictions: tuple[Prediction, ...]

    def __post_init__(self):
        object.__setattr__(self, 'claim', _text(self.claim, 'claim'))
        if not isinstance(self.question, ResearchQuestion):
            raise ValueError('question debe ser ResearchQuestion')
        if not isinstance(self.predictions, (tuple, list)) or not self.predictions:
            raise ValueError('predictions debe contener al menos una predicción')
        predictions = tuple(self.predictions)
        if not all(isinstance(p, Prediction) for p in predictions):
            raise ValueError('cada predicción debe ser Prediction')
        object.__setattr__(self, 'predictions', predictions)

    def checks(self):
        """Enumera efectos candidatos y su compatibilidad, sin evaluar incertidumbre."""
        return [[(x, p.supports(x)) for x in p.possible_effects] for p in self.predictions]

    def markdown(self, day):
        """Documento fechado; hash de contenido canónico, no sello temporal externo."""
        if not isinstance(day, str):
            raise ValueError('day debe ser una fecha ISO')
        try:
            parsed = date.fromisoformat(day)
        except ValueError as exc:
            raise ValueError('day debe ser una fecha ISO válida') from exc
        if parsed.isoformat() != day:
            raise ValueError('day debe tener formato AAAA-MM-DD')
        payload = {'date': day, 'hypothesis': asdict(self)}
        canonical = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)
        digest = hashlib.sha256(canonical.encode('utf-8')).hexdigest()
        q = self.question
        lines = [f'# Plan de hipótesis ({day})', '', f'Pregunta: {q.question}',
                 f'Población: {q.population}', f'Intervención: {q.intervention}',
                 f'Comparación: {q.comparator}', f'Hipótesis: {self.claim}', '']
        for i, p in enumerate(self.predictions, 1):
            lines.extend([f'## Predicción {i}', f'Métrica: {p.metric}',
                          f'Dirección: {p.direction}; magnitud mínima: {p.min_effect}',
                          f'Condición refutadora: {p.refutation}',
                          f'Efectos candidatos: {list(p.possible_effects)}', ''])
        lines.append(f'SHA-256 del contenido canónico: {digest}')
        return '\n'.join(lines)

@dataclass(frozen=True)
class Evidence:
    id: str
    location: str
    description: str
    scope: tuple[str, ...]

    def __post_init__(self):
        for name in ('id', 'location', 'description'):
            object.__setattr__(self, name, _text(getattr(self, name), name))
        if not isinstance(self.scope, (list, tuple)) or not self.scope:
            raise ValueError('scope debe enumerar condiciones no vacías')
        object.__setattr__(self, 'scope', tuple(_text(x, 'scope') for x in self.scope))


@dataclass(frozen=True)
class Claim:
    id: str
    text: str
    scope: tuple[str, ...]
    evidence_ids: tuple[str, ...] = ()
    unsupported_reason: str = ''

    def __post_init__(self):
        for name in ('id', 'text'):
            object.__setattr__(self, name, _text(getattr(self, name), name))
        if not isinstance(self.scope, (list, tuple)) or not self.scope:
            raise ValueError('scope debe enumerar condiciones no vacías')
        object.__setattr__(self, 'scope', tuple(_text(x, 'scope') for x in self.scope))
        if not isinstance(self.evidence_ids, (list, tuple)):
            raise ValueError('evidence_ids debe ser una lista o tupla')
        object.__setattr__(self, 'evidence_ids', tuple(_text(x, 'evidence_id') for x in self.evidence_ids))
        if not isinstance(self.unsupported_reason, str):
            raise ValueError('unsupported_reason debe ser texto')
        if not self.evidence_ids and not self.unsupported_reason.strip():
            raise ValueError('sin evidencia debe declararse el motivo')


@dataclass(frozen=True)
class ClaimEvidenceMap:
    claims: tuple[Claim, ...]
    evidence: tuple[Evidence, ...]

    def __post_init__(self):
        if not all(isinstance(x, Claim) for x in self.claims) or not all(isinstance(x, Evidence) for x in self.evidence):
            raise ValueError('tipos de afirmación o evidencia inválidos')
        cids = [x.id for x in self.claims]; eids = [x.id for x in self.evidence]
        if len(set(cids)) != len(cids) or len(set(eids)) != len(eids):
            raise ValueError('identificadores duplicados')
        if any(ref not in eids for claim in self.claims for ref in claim.evidence_ids):
            raise ValueError('referencia de evidencia desconocida')
        object.__setattr__(self, 'claims', tuple(self.claims))
        object.__setattr__(self, 'evidence', tuple(self.evidence))

    def unsupported(self):
        return [c.id for c in self.claims if not c.evidence_ids]

    def coverage_report(self):
        """Condiciones explícitas por las que no hay evidencia enlazada.

        Cada elemento de scope es un caso concreto; la unión de evidencias
        enlazadas debe cubrir los casos declarados. No verifica causalidad.
        """
        evidence = {e.id:e for e in self.evidence}
        report = {}
        for c in self.claims:
            covered = {case for ref in c.evidence_ids for case in evidence[ref].scope}
            report[c.id] = {'without_evidence': not c.evidence_ids,
                            'uncovered_scope': sorted(set(c.scope) - covered)}
        return report


@dataclass(frozen=True)
class ReadingCard:
    title: str
    citation: str
    question: str
    contribution: str
    limitations: str
    claim_map: ClaimEvidenceMap

    def __post_init__(self):
        for name in ('title','citation','question','contribution','limitations'):
            object.__setattr__(self, name, _text(getattr(self, name), name))
        if not isinstance(self.claim_map, ClaimEvidenceMap):
            raise ValueError('claim_map inválido')

    def to_markdown(self):
        def clean(value): return value.replace('\n',' ').replace('|','\\|')
        lines = [f'# {self.title}', '', f'Fuente: {self.citation}', '',
                 f'Pregunta: {self.question}', '', f'Contribución: {self.contribution}', '',
                 f'Límites: {self.limitations}', '', '| Afirmación | Evidencia | Alcance sin cubrir |', '|---|---|---|']
        report = self.claim_map.coverage_report()
        evidence = {e.id:e for e in self.claim_map.evidence}
        for c in self.claim_map.claims:
            refs = '; '.join(evidence[r].location for r in c.evidence_ids) or c.unsupported_reason
            missing = ', '.join(report[c.id]['uncovered_scope']) or 'ninguno declarado'
            lines.append(f'| {clean(c.text)} | {clean(refs)} | {clean(missing)} |')
        return '\n'.join(lines)

    def literature_row(self):
        return {'title':self.title, 'citation':self.citation, 'question':self.question,
                'contribution':self.contribution, 'limitations':self.limitations,
                'unsupported_claims':self.claim_map.unsupported()}

@dataclass(frozen=True)
class ExperimentPlan:
    question: str
    hypothesis: str
    unit: str
    factors: tuple[str, ...]
    blocks: tuple[str, ...]
    metrics: tuple[str, ...]
    analysis: str
    seeds: tuple[int, ...]
    decision: str
    date: str

    def __post_init__(self):
        for name in ('question','hypothesis','unit','analysis','decision'):
            object.__setattr__(self,name,_text(getattr(self,name),name))
        for name in ('factors','blocks','metrics'):
            values=getattr(self,name)
            if not isinstance(values,(list,tuple)) or not values:
                raise ValueError(f'{name} necesita una lista no vacía')
            object.__setattr__(self,name,tuple(_text(v,name) for v in values))
        if not isinstance(self.seeds,(list,tuple)) or not self.seeds or any(isinstance(s,bool) or not isinstance(s,int) for s in self.seeds):
            raise ValueError('seeds debe contener enteros')
        if len(set(self.seeds)) != len(self.seeds): raise ValueError('semillas repetidas')
        object.__setattr__(self,'seeds',tuple(self.seeds))
        try: parsed=date.fromisoformat(self.date)
        except (ValueError,TypeError) as exc: raise ValueError('fecha ISO inválida') from exc
        if parsed.isoformat()!=self.date: raise ValueError('fecha debe ser AAAA-MM-DD')

    def markdown(self):
        payload=asdict(self); canonical=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
        digest=hashlib.sha256(canonical.encode('utf8')).hexdigest()
        lines=[f'# Plan experimental ({self.date})',f'Pregunta: {self.question}',f'Hipótesis: {self.hypothesis}',f'Unidad: {self.unit}',
               f'Factores: {", ".join(self.factors)}',f'Bloques: {", ".join(self.blocks)}',f'Métricas: {", ".join(self.metrics)}',
               f'Análisis: {self.analysis}',f'Semillas: {", ".join(map(str,self.seeds))}',f'Decisión: {self.decision}',
               f'SHA-256 del contenido canónico: {digest}']
        return '\n\n'.join(lines)


def seeds_for_se(sd, target_se):
    """Tamaño aproximado para SE de una media con unidades independientes."""
    sd=_finite(sd,'sd');target_se=_finite(target_se,'target_se')
    if sd<0 or target_se<=0: raise ValueError('sd no negativa y target_se positivo')
    return max(1,math.ceil((sd/target_se)**2))


def variance_components(results):
    """ANOVA anidado equilibrado partición > semilla; varianzas truncadas en cero."""
    import numpy as np
    x=np.asarray(results,dtype=float)
    if x.ndim!=2 or min(x.shape)<2 or not np.isfinite(x).all(): raise ValueError('matriz finita de al menos 2 x 2')
    a,b=x.shape; means=x.mean(axis=1);grand=x.mean()
    ms_between=b*np.sum((means-grand)**2)/(a-1)
    ms_within=np.sum((x-means[:,None])**2)/(a*(b-1))
    raw=(ms_between-ms_within)/b
    return {'partition':float(max(0,raw)), 'within':float(ms_within),
            'partition_raw':float(raw),'between_ms':float(ms_between)}


def shapley_components(values):
    """Tabla de valores por máscara binaria; atribución exacta de Shapley."""
    import numpy as np
    values=np.asarray(values,dtype=float)
    if values.ndim!=1 or len(values)<2 or not np.isfinite(values).all() or len(values)&(len(values)-1):
        raise ValueError('tabla finita de longitud potencia de dos')
    k=len(values).bit_length()-1; result=np.zeros(k)
    for i in range(k):
        bit=1<<i
        for mask in range(len(values)):
            if mask&bit:continue
            size=mask.bit_count();weight=1/(k*math.comb(k-1,size))
            result[i]+=weight*(values[mask|bit]-values[mask])
    return result


def fractional_factorial(k, generators):
    """Columnas finales son productos de columnas base con índices desde cero.

    Devuelve matriz ±1 y grupos de alias (máscara, signo relativo). Incluye
    el intercepto máscara 0; no separa efectos que compartan columna.
    """
    import numpy as np
    if isinstance(k,bool) or not isinstance(k,int) or k<1 or k>10:raise ValueError('k debe estar entre 1 y 10')
    if not isinstance(generators,(tuple,list)):raise ValueError('generadores inválidos')
    base=k-len(generators)
    if base<1:raise ValueError('se necesita al menos una columna base')
    for gen in generators:
        if not isinstance(gen,(tuple,list)) or not gen or len(set(gen))!=len(gen) or any(isinstance(i,bool) or not isinstance(i,int) or i<0 or i>=base for i in gen):
            raise ValueError('cada generador usa índices base distintos')
    design=np.array([[1 if row & (1<<i) else -1 for i in range(base)] for row in range(1<<base)],dtype=int)
    if generators:design=np.column_stack([design]+[np.prod(design[:,list(gen)],axis=1) for gen in generators])
    groups={}
    for mask in range(1<<k):
        cols=[i for i in range(k) if mask&(1<<i)]
        column=np.prod(design[:,cols],axis=1) if cols else np.ones(len(design),dtype=int)
        sign=int(column[0]);key=tuple((column*sign).tolist());groups.setdefault(key,[]).append((mask,sign))
    return design,list(groups.values())


def bootstrap_shapley(table, repetitions=1000, seed=31):
    """Remuestrea columnas de semillas emparejadas en todas las coaliciones."""
    import numpy as np
    x=np.asarray(table,dtype=float)
    if x.ndim!=2 or x.shape[1]<2 or not np.isfinite(x).all() or repetitions<1:raise ValueError('tabla o repeticiones inválidas')
    point=shapley_components(x.mean(axis=1));rng=np.random.default_rng(seed)
    samples=np.array([shapley_components(x[:,rng.integers(0,x.shape[1],size=x.shape[1])].mean(axis=1)) for _ in range(repetitions)])
    return point,np.quantile(samples,[.025,.975],axis=0)

# Errores estándar y planificación de evaluaciones (m31-l11).
def naive_se(scores):
    """Error estándar de una media de observaciones independientes (ddof=1)."""
    x=np.asarray(scores,dtype=float)
    if x.ndim!=1 or len(x)<2 or not np.isfinite(x).all(): raise ValueError('se requieren al menos dos observaciones finitas')
    return float(np.std(x,ddof=1)/np.sqrt(len(x)))

def clustered_se(scores, cluster_ids):
    """Sandwich de intercepto, corrección G/(G-1); grupos independientes."""
    x=np.asarray(scores,dtype=float); ids=np.asarray(cluster_ids)
    if x.ndim!=1 or ids.ndim!=1 or len(x)!=len(ids) or not np.isfinite(x).all(): raise ValueError('datos incompatibles')
    _,inverse=np.unique(ids,return_inverse=True); g=int(inverse.max()+1) if len(inverse) else 0
    if g<2: raise ValueError('se requieren al menos dos grupos')
    sums=np.bincount(inverse,weights=x-x.mean(),minlength=g)
    return float(np.sqrt(g/(g-1)*np.sum(sums*sums))/len(x))

def paired_se(a,b):
    """Error de la diferencia media entre puntuaciones emparejadas."""
    a=np.asarray(a,dtype=float);b=np.asarray(b,dtype=float)
    if a.shape!=b.shape: raise ValueError('cada resultado necesita pareja')
    return naive_se(a-b)

def wilson_interval(successes,n,alpha=.05):
    from statistics import NormalDist
    if not isinstance(n,int) or isinstance(n,bool) or n<1 or not isinstance(successes,int) or isinstance(successes,bool) or not 0<=successes<=n or not 0<alpha<1: raise ValueError('conteos o alpha inválidos')
    z=NormalDist().inv_cdf(1-alpha/2);p=successes/n;den=1+z*z/n
    center=(p+z*z/(2*n))/den; half=z*np.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return float(max(0,center-half)),float(min(1,center+half))

def minimum_detectable_difference(p,n,alpha=.05,power=.8,rho=0):
    """Aproximación normal bilateral para dos proporciones similares, n por modelo."""
    from statistics import NormalDist
    if not 0<p<1 or not isinstance(n,int) or isinstance(n,bool) or n<1 or not 0<alpha<1 or not .5<power<1: raise ValueError('parámetros inválidos')
    lower=-min(p/(1-p),(1-p)/p)
    if not lower<=rho<1: raise ValueError('correlación binaria incompatible con p')
    z=NormalDist();return float((z.inv_cdf(1-alpha/2)+z.inv_cdf(power))*np.sqrt(2*p*(1-p)*(1-rho)/n))
