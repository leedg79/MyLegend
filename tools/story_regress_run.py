"""Normal-career regression helper: load a save, advance 3 weeks, write the result.

Run from an engine/ directory with PYTHONHASHSEED=0. The relationship noise (relation_perf._noise) is unseeded on
purpose in the game; it is seeded here only so two code versions can be compared byte for byte.
    cd engine && PYTHONHASHSEED=0 python3 ../tools/story_regress_run.py IN.json OUT.json
"""
import sys,json,os;sys.path[:0]=['.','v44/engine']
import web_bridge as wb, relation_perf
relation_perf._noise.seed(12345)     # V36 relationship noise is unseeded on purpose; fix it only for comparison
st,txt,_=wb.import_save(open(sys.argv[1]).read())
for i in range(3): st,txt,_=wb.post('advance','{}')
open(sys.argv[2],'w').write(wb._text)
