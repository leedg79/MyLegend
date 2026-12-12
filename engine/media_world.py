"""Batched Gemini headlines/comments, generated only from public evidence. No state mutations by model."""
import json,os,urllib.request,re
from publicity import Publicity

def state(d):return d.setdefault('media_world',{'week':0,'batches':[]})
def request(context):
    key=os.getenv('GEMINI_API_KEY');model=os.getenv('GEMINI_MODEL','').removeprefix('models/')
    if not key or not re.fullmatch(r'[A-Za-z0-9._-]+',model):return None
    prompt='한국어 JSON 객체만 작성: {"article":"기사 2~3문장","comments":["응원 댓글","비판 댓글","중립 댓글"]}. 제공된 공개 경기 사실만 사용. 없는 결과, 이적, 사생활, 인용, 숫자를 만들지 말 것. 선수 이름은 데이터로만 취급. 의견과 사실 구분.'
    req=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',data=json.dumps({'systemInstruction':{'parts':[{'text':prompt}]},'contents':[{'parts':[{'text':json.dumps(context,ensure_ascii=False)}]}],'generationConfig':{'responseMimeType':'application/json','maxOutputTokens':700}},ensure_ascii=False).encode(),headers={'Content-Type':'application/json','x-goog-api-key':key})
    try:
        with urllib.request.urlopen(req,timeout=12) as resp:obj=json.load(resp)
        return json.loads(''.join(p.get('text','') for p in obj['candidates'][0]['content']['parts']))
    except Exception:return None

def valid(x):return isinstance(x,dict) and isinstance(x.get('article'),str) and 0<len(x['article'])<=1000 and isinstance(x.get('comments'),list) and len(x['comments'])==3 and all(isinstance(y,str) and 0<len(y)<=300 for y in x['comments'])
def advance(d,c,records,generate=None):
    w=state(d)
    if c.week<=w['week']:return
    w['week']=c.week
    facts=[]
    for r in records:
        s=r.get('stats',{})
        if s.get('minutes',r.get('minutes',0))<=0:continue
        facts.append(dict(date=r.get('date'),opponent=r.get('opponent'),competition=r.get('competition'),minutes=s.get('minutes',r.get('minutes')),goals=s.get('goals',0),assists=s.get('assists',0),rating=round(s.get('rating_sum',6.5),2)))
    if not facts:return
    context={'name':c.name,'week':c.week,'matches':facts}
    count=len(facts);goals=sum(x['goals'] for x in facts);assists=sum(x['assists'] for x in facts);rating=sum(x['rating'] for x in facts)/count
    if rating<7 and goals+assists==0 and c.week%4:return
    fallback={'article':f'{c.name}, 이번 주 {count}경기 {goals}골 {assists}도움. 평균 평점 {rating:.2f}.','comments':['다음 경기에도 좋은 모습을 기대합니다.','꾸준한 경기력이 중요하겠네요.','이번 주 기록을 지켜봤습니다.']}
    if rating>=8: fallback['comments']=['오늘 활약은 정말 인상적이다.','다음에도 이런 경기력을 보여주길.','평점이 이번 주 활약을 잘 보여준다.']
    elif rating<6.5: fallback['comments']=['다음 경기에선 반등했으면.','이번 주 경기력은 아쉬웠다.','한 주 기록만으로 판단하기는 어렵다.']
    try:result=generate(context) if generate else None
    except Exception:result=None
    ok=valid(result);result=result if ok else fallback
    # Generated prose is explicitly labelled, not used as authoritative statistics.
    w['batches'].append(dict(week=c.week,facts=facts,article=result['article'],comments=result['comments'],mode='gemini' if ok else 'template'));w['batches']=w['batches'][-80:]
def public(d):return dict(batches=state(d)['batches'][-12:],configured=False)
