import numpy as np
from p01validation import purge,PurgedKFold,CombinatorialPurgedCV,paths_six_two,walk_forward,nested_ridge
def test_overlap_and_embargo():
    starts=np.array([0,3,6,9,12,15]);ends=starts+3
    assert purge([0,1,2,4,5],[3],starts,ends,3).tolist()==[0,1]
def test_cpcv_paths_and_purge():
    starts=np.arange(60);ends=starts+2
    cv=CombinatorialPurgedCV(starts,ends,6,2,2); splits=list(cv.split(starts))
    assert len(splits)==15 and len(paths_six_two())==5
    assert len({pair for path in paths_six_two() for pair in path})==15
    for path in paths_six_two(): assert sorted(v for pair in path for v in pair)==list(range(6))
    for train,test in splits:
        assert all(not (starts[i]<=ends[j] and ends[i]>=starts[j]) for i in train for j in test)
def test_walk_forward_and_nested():
    rng=np.random.default_rng(4);x=rng.normal(size=(200,2));y=x[:,0]+rng.normal(size=200);ends=np.arange(200)+2
    pairs=list(walk_forward(200,120,20,window=60))
    assert all(len(tr)<=60 and tr.max()<te.min() for tr,te in pairs)
    pred,choices=nested_ridge(x,y,ends);assert len(choices)==4 and np.isnan(pred[:120]).all() and np.isfinite(pred[120:]).all()
