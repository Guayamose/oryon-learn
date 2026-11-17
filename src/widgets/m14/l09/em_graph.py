"""EM para una red binaria: usa BayesNet y Factor de las lecciones 2 y 4."""
import itertools
import numpy as np


class GraphEM(BayesNet):
    def factors(self):
        factors=[]
        for node in self.nodes:
            parents=tuple(self.parents[node]);table=np.zeros((2,)*(len(parents)+1))
            for state in itertools.product((0,1),repeat=len(parents)):
                q=self.probs[node][state]
                table[state+(0,)]=1-q;table[state+(1,)]=q
            factors.append(Factor(parents+(node,),table))
        return factors

    def expected_counts(self, patterns):
        """patterns es lista de (evidencia observada, frecuencia)."""
        counts={node:np.zeros((2,)*(len(self.parents[node])+1)) for node in self.nodes}
        factors=self.factors();loglik=0.
        for evidence,frequency in patterns:
            _,weight,_,_=variable_elimination(factors,(),evidence)
            loglik+=frequency*np.log(weight)
            for node in self.nodes:
                family=tuple(self.parents[node])+(node,)
                hidden=tuple(v for v in family if v not in evidence)
                marginal,_,_,_=variable_elimination(factors,hidden,evidence)
                for assignment in itertools.product((0,1),repeat=len(hidden)):
                    state={**evidence,**dict(zip(hidden,assignment))}
                    index=tuple(state[v] for v in family)
                    counts[node][index]+=frequency*marginal.values[assignment]
        return counts,loglik

    def m_step(self, counts, pseudo=0.):
        if pseudo<0:raise ValueError('pseudo debe ser no negativo')
        for node in self.nodes:
            for state in itertools.product((0,1),repeat=len(self.parents[node])):
                n0,n1=counts[node][state]
                if n0+n1+2*pseudo>0:
                    self.probs[node][state]=(n1+pseudo)/(n0+n1+2*pseudo)

    def fit_em(self,patterns,steps=30,pseudo=0.):
        history=[]
        for _ in range(steps):
            counts,ll=self.expected_counts(patterns)
            penalty=pseudo*sum(np.log(q)+np.log1p(-q) for node in self.nodes for q in self.probs[node].values()) if pseudo else 0.
            history.append((ll,ll+penalty))
            self.m_step(counts,pseudo)
        _,ll=self.expected_counts(patterns)
        penalty=pseudo*sum(np.log(q)+np.log1p(-q) for node in self.nodes for q in self.probs[node].values()) if pseudo else 0.
        history.append((ll,ll+penalty))
        return np.asarray(history)


def compress_patterns(rows, observed):
    """Agrupa filas observadas idénticas sin utilizar sus valores ocultos."""
    counts={}
    for row in rows:
        key=tuple(row[v] for v in observed);counts[key]=counts.get(key,0)+1
    return [(dict(zip(observed,key)),n) for key,n in counts.items()]
