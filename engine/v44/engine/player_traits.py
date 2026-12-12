"""Gameplay traits are game abstractions, not factual personality diagnoses."""
from random import Random
from hashlib import sha256
from role_growth import role_key
POS={
'GK':['one_on_one','quick_recovery','big_match','iron_stamina','long_distribution'],
'CB':['aerial','interceptor','strong_duel','big_match','quick_recovery'],
'FB':['early_cross','speed_burst','iron_stamina','interceptor','quick_recovery'],
'DM':['interceptor','long_distribution','strong_duel','iron_stamina','big_match'],
'CM':['killer_pass','one_touch','long_distribution','iron_stamina','big_match'],
'AM':['killer_pass','one_touch','long_shot','close_control','big_match'],
'WG':['speed_burst','close_control','early_cross','finesse','cut_inside'],
'ST':['clinical','first_time','finesse','aerial','big_match']}
NEG=['inconsistent','pressure_sensitive','injury_prone','poor_focus']
NEUTRAL=['loyal']
# Situation-specific probability deltas, not permanent skill or OVR modifications.
EFFECTS={'one_on_one':{'save':.025},'big_match':{'shot':.015,'pass':.01},'long_distribution':{'long_pass':.025},'aerial':{'header':.035},'interceptor':{'tackle':.025},'strong_duel':{'tackle':.025},'early_cross':{'cross':.03},'speed_burst':{'dribble':.025},'killer_pass':{'pass':.025},'one_touch':{'pass':.02},'long_shot':{'shot':.02},'close_control':{'dribble':.035},'finesse':{'shot':.025},'cut_inside':{'dribble':.02},'clinical':{'shot':.035},'first_time':{'shot':.02},'inconsistent':{'pass':-.025,'shot':-.025,'dribble':-.025},'pressure_sensitive':{'pass':-.04,'shot':-.03},'poor_focus':{'tackle':-.03,'pass':-.025}}
def assign(pid,role,ovr,age,reputation,real):
    rng=Random(int.from_bytes(sha256(('trait:'+pid).encode()).digest()[:8],'big'))
    n=(int(rng.random()<.12) if ovr<=80 else rng.randint(1,2) if ovr<=85 else rng.randint(2,3) if ovr<=90 else rng.randint(3,5))
    out=rng.sample(POS[role_key(role)],n)
    # User-designated fictional career behavior, not a factual personality claim.
    if pid=='fifa-200104' and 80<ovr<=90 and out:out[-1]='loyal'
    if not real and age>=24 and 81<=ovr<=90 and ovr-reputation>=8 and out:out[-1]=rng.choice(NEG+NEUTRAL)
    return tuple(out)
def delta(player,action,pressure=0,big_match=False):
    total=0
    for trait in getattr(player,'traits',()):
        if trait=='big_match' and not big_match:continue
        if trait=='inconsistent' and not getattr(player,'trait_bad_day',True):continue
        if trait=='pressure_sensitive' and pressure<.65:continue
        total+=EFFECTS.get(trait,{}).get(action,0)
    return max(-.08,min(.08,total))
