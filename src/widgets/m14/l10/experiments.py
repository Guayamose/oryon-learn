"""Casino y detector sintético de pares CpG; ejecutar tras hmm.py."""
pi=np.array([.5,.5])
A=np.array([[.95,.05],[.10,.90]])
B=np.array([[1/6]*6,[.1,.1,.1,.1,.1,.5]])
z,y=simulate(pi,A,B,200,seed=7)
f,g,xi,ll=smooth(pi,A,B,y)
path,score=viterbi(pi,A,B,y)
print('Casino: log evidencia, accuracy filtrado/suavizado/Viterbi',
      ll,np.mean((f[:,1]>.5)==z),np.mean((g[:,1]>.5)==z),np.mean(path==z))

# Cada observación es un par NO solapado: 0..15 codifica (primera,segunda)
# con A,C,G,T en ese orden. CG tiene índice 1*4+2 = 6.
base_bg=np.array([.3,.2,.2,.3]);base_island=np.array([.15,.35,.35,.15])
bg=np.outer(base_bg,base_bg).ravel()
island=np.outer(base_island,base_island).ravel();island[6]*=3;island/=island.sum()
pairB=np.vstack([bg,island]);pairA=np.array([[.98,.02],[.05,.95]])
true,observed=simulate(pi,pairA,pairB,600,seed=29)
_,post,_,pair_ll=smooth(pi,pairA,pairB,observed)
chosen=(post[:,1]>.5).astype(int)
tp=np.sum((chosen==1)&(true==1));fp=np.sum((chosen==1)&(true==0));fn=np.sum((chosen==0)&(true==1))
print('CpG sintético: P(CG) fondo/isla',pairB[:,6])
print('600 pares, log evidencia y acierto',pair_ll,np.mean(chosen==true))
print('VP, FP, FN; precisión y sensibilidad',tp,fp,fn,tp/(tp+fp),tp/(tp+fn))
