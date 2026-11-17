"""Corpus LDA sintético reproducible para m14-l09, l18 y l22."""
import numpy as np


def synthetic_lda(seed=2026, n_docs=250, n_words=60, n_topics=3,
                  n_vocab=12, alpha=.3, beta=.12):
    """Devuelve (conteos, theta, temas, asignaciones, palabras).

    Temas: (K,V); theta: (D,K); asignaciones y palabras: (D,N).
    Los temas y proporciones se generan de priors Dirichlet simétricos,
    cada palabra tiene su propio tema, y las filas de conteos suman N.
    """
    if min(n_docs,n_words,n_topics,n_vocab)<1 or alpha<=0 or beta<=0:
        raise ValueError('tamaños y concentraciones deben ser positivos')
    rng=np.random.default_rng(seed)
    topics=rng.dirichlet(np.full(n_vocab,beta),size=n_topics)
    theta=rng.dirichlet(np.full(n_topics,alpha),size=n_docs)
    assignments=np.empty((n_docs,n_words),dtype=int)
    words=np.empty_like(assignments)
    counts=np.zeros((n_docs,n_vocab),dtype=int)
    for d in range(n_docs):
        assignments[d]=rng.choice(n_topics,size=n_words,p=theta[d])
        for n,z in enumerate(assignments[d]):
            words[d,n]=rng.choice(n_vocab,p=topics[z])
        counts[d]=np.bincount(words[d],minlength=n_vocab)
    return counts,theta,topics,assignments,words
