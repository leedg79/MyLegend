"""Generated national competition schedule based on V44 calendar34 formats.
Country labels are game data. Draws/qualifications are provisional, not historical records.
No player call-up or international personal stats until actual selection is integrated.
"""
from datetime import date,timedelta
from calendar32 import slots
from season import round_robin
COUNTRIES={
 'EU': 'France|Germany|Spain|England|Portugal|Italy|Netherlands|Belgium|Croatia|Switzerland|Denmark|Poland|Austria|Sweden|Czech Republic|Serbia|Ukraine|Norway|Scotland|Turkey|Wales|Ireland|Greece|Romania|Hungary|Slovakia|Slovenia|Finland|Iceland|Bosnia and Herzegovina|Albania|Georgia'.split('|'),
 'AS': 'South Korea|Japan|Iran|Australia|Saudi Arabia|Qatar|Iraq|United Arab Emirates|Uzbekistan|China|Oman|Jordan|Bahrain|Syria|Vietnam|Thailand|Indonesia|India|Malaysia|Philippines|Kuwait|Lebanon|Palestine|North Korea'.split('|'),
 'SA': 'Brazil|Argentina|Uruguay|Colombia|Chile|Peru|Ecuador|Paraguay|Bolivia|Venezuela|Guyana|Suriname'.split('|'),
 'AF': 'Senegal|Morocco|Nigeria|Egypt|Algeria|Tunisia|Ghana|Cameroon|Ivory Coast|Mali|South Africa|Burkina Faso|DR Congo|Guinea|Cape Verde|Zambia|Angola|Gabon|Uganda|Kenya|Tanzania|Benin|Mozambique|Zimbabwe'.split('|'),
 'NA': 'Mexico|United States|Costa Rica|Canada|Panama|Jamaica|Honduras|El Salvador|Guatemala|Haiti|Trinidad and Tobago|Curaçao|Cuba|Nicaragua|Dominican Republic|Bermuda'.split('|'),
 'OC': 'New Zealand|New Caledonia|Tahiti|Fiji|Solomon Islands|Vanuatu|Papua New Guinea|Samoa'.split('|')}
# Guyana/Suriname are CONCACAF in real football. V44 used a 12-team South American proxy;
# retain the 10 CONMEBOL + two invited entrants format, not a claim about real confederations.
def country_name(t):
    parts=t.split('-')
    if len(parts)==3 and parts[0] in ('NT','U21','U23') and parts[1] in COUNTRIES and parts[2].isdigit():
        i=int(parts[2]);v=COUNTRIES[parts[1]]
        if i<len(v):return v[i]+(' '+parts[0] if parts[0]!='NT' else '')
    return t

def build_national(y):
    from competitions import add,draw,round_dates
    s={'year':y,'members':{},'fixtures':[],'cups':{},'groups':{},'splits':{},'events':[]}
    pool=lambda r:[f'NT-{r}-{i}' for i in range(len(COUNTRIES[r]))]
    # Same March/September/November window scheme used by V44 calendar32/34.
    for i,m in enumerate((3,9,11)):
        a=date(y,m,1);ds=slots(a,a+timedelta(days=14))[:4]
        for r in COUNTRIES:
            ts=pool(r);rr=round_robin(ts);code='UNL' if r=='EU' and m in (9,11) and y%2==0 else 'A'
            round_dates(s,code,ts,ds,'window',rounds=[rr[(i*4+j)%len(rr)] for j in range(4)])
    summer=(date(y,6,1),date(y,7,15));winter=(date(y,1,1),date(y,2,15))
    def comp(code,ts,window):
        ds=slots(*window);groups=[ts[i:i+4] for i in range(0,len(ts),4)]
        power=1<<(len(ts)//2-1).bit_length();n=power.bit_length()-1
        s['groups'][code]={'groups':groups,'days':[str(x) for x in ds[3:3+n]],'done':False,'two':False}
        for g in groups:
            start=len(s['fixtures']);round_dates(s,code,g,ds[:3],'group',rounds=round_robin(g)[:3])
            for f in s['fixtures'][start:]:f['neutral']=True
    if y%4==2:
        allocation=[('EU',12),('AS',4),('SA',6),('AF',5),('NA',4),('OC',1)] if y<2026 else [('EU',16),('AS',8),('SA',6),('AF',9),('NA',8),('OC',1)]
        comp('WORLD',[t for r,n in allocation for t in pool(r)[:n]],summer)
    if y%4==0:comp('EURO',pool('EU')[:24],summer)
    if y%4==3:comp('ASIAN',pool('AS'),winter)
    if y in (2019,2021) or y>=2024 and y%4==0:comp('COPA',pool('SA')+pool('NA')[:4],summer)
    if y%2==1:
        comp('AFCON',pool('AF'),winter)
        comp('GOLD',pool('NA'),(date(y,7,16),date(y,8,31)) if y in (2019,2021) else summer)
        comp('U21_FINAL',[f'U21-EU-{i}' for i in range(12 if y==2019 else 16)],summer)
        draw(s,'UNL_FINAL',pool('EU')[:4],slots(*summer)[:2])
    if y%4==0:comp('OLYMPIC',[f'U23-{r}-{i}' for r,n in [('EU',4),('AS',3),('SA',2),('AF',3),('NA',2),('OC',2)] for i in range(n)],(date(y,7,15),date(y,8,31)))
    if y%2==0:comp('U23_FINAL',[f'U23-AS-{i}' for i in range(16)],winter)
    if y%4==2:s['events'].append({'code':'ASIAN_GAMES','start':str(date(y,8,15)),'end':str(date(y,9,2)),'mode':'event_only'})
    return s
