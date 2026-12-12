"""Comparar PLR propio con DoubleML y EconML sobre la misma muestra."""
import warnings
import numpy as np
from lightgbm import LGBMRegressor
from sklearn.model_selection import KFold
from doubleml import DoubleMLData, DoubleMLPLR
from econml.dml import LinearDML
from dml import dml_plr
from plr_coverage import generate

with warnings.catch_warnings():
    warnings.filterwarnings('ignore',message='X does not have valid feature names.*',category=UserWarning)
    y,t,x=generate(201,600,'linear')
    learner=LGBMRegressor(n_estimators=60,max_depth=3,num_leaves=8,learning_rate=.08,verbosity=-1,n_jobs=1,random_state=201)
    own,se=dml_plr(y,t,x,learner,k=2,seed=201)
    folds=list(KFold(n_splits=2,shuffle=True,random_state=201).split(x))
    obj=DoubleMLPLR(DoubleMLData.from_arrays(x,y,t),ml_l=learner,ml_m=learner,n_folds=2)
    obj.set_sample_splitting(folds);obj.fit()
    print('propio',own,se,'DoubleML',obj.coef[0],obj.se[0])
    assert np.allclose([own,se],[obj.coef[0],obj.se[0]],rtol=1e-9,atol=1e-9)
    econ=LinearDML(model_y=learner,model_t=learner,cv=folds,random_state=201)
    econ.fit(y,t,W=x)
    print('EconML LinearDML efecto constante',np.asarray(econ.effect()).item(),'su ajuste final incluye intercepto')
