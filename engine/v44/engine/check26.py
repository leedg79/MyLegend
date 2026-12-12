from career import Career
from engine import FIELDS
import json
from collections import Counter
results=[]
for slot,label in [(2,'CB'),(6,'CM'),(9,'ST')]:
 for boost in (False,True):
  c=Career(slot=slot); start=c.attributes.copy(); focus={'CB':'tackle','CM':'kick','ST':'shooting'}[label]
  for i in range(38):
   c.play(1+i%19,seed=82000+i)
   c.training({'stamina':1,'recovery':1,'pace':1},team=True)
   c.train(focus,boost=boost)
  results.append(dict(role=label,boost=boost,matches=c.played,focus=focus,focus_value=c.attributes[focus],gains={k:c.attributes[k]-start[k] for k in FIELDS},tp=c.training_points,axp=c.axp))
print(json.dumps(results,indent=2));open('growth_validation.json','w').write(json.dumps(results,indent=2))
