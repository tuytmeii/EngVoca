import json, re, time, urllib.request, statistics
from pathlib import Path
OUT = Path(r'f:\ENG\docs\plans\ai-benchmark')
MODEL = 'qwen2.5:3b'
SYS = 'Bạn là trợ lý học tiếng Anh cho người Việt. Trả lời bằng tiếng Việt trừ phần ví dụ tiếng Anh.'
WORDS = [
 ('bank','n','ngân hàng',['ngân hàng','bank']),
 ('book','v','đặt chỗ, đặt trước',['đặt','book']),
 ('light','adj','nhẹ',['nhẹ','light']),
 ('match','n','trận đấu',['trận','đấu','match']),
 ('present','v','trình bày, thuyết trình',['trình bày','thuyết trình','present']),
 ('well','n','giếng nước',['giếng','well']),
 ('improve','v','cải thiện',['cải thiện','improve']),
 ('begin','v','bắt đầu',['bắt đầu','begin']),
]
def chat(prompt):
    body = json.dumps({'model':MODEL,'messages':[{'role':'system','content':SYS},{'role':'user','content':prompt}],'stream':False,'keep_alive':'10m','options':{'num_ctx':2048,'temperature':0.4,'num_predict':400}}).encode('utf-8')
    req = urllib.request.Request('http://localhost:11434/api/chat', data=body, headers={'Content-Type':'application/json'})
    t=time.time()
    with urllib.request.urlopen(req, timeout=120) as r: d=json.loads(r.read().decode('utf-8'))
    return d['message']['content'], time.time()-t
def old_prompt(feat, w, pos, mean):
    if feat=='examples':
        return f'Bạn là một giáo viên tiếng Anh chuyên nghiệp. Hãy tạo 3 câu ví dụ thực tế bằng tiếng Anh sử dụng từ "{w}" (nghĩa: {mean}).\n\nYêu cầu:\n- Mỗi câu phải tự nhiên, dễ hiểu.\n- Kèm bản dịch tiếng Việt cho mỗi câu.\n- In đậm từ "{w}" bằng **...**\n\nFormat:\n1. [Câu tiếng Anh]\n   → [Bản dịch tiếng Việt]'
    if feat=='synonyms':
        return f'Bạn là một giáo viên tiếng Anh. Hãy giải thích ngắn gọn sự khác biệt giữa từ "{w}" với 2-3 từ đồng nghĩa phổ biến nhất của nó.\n\nYêu cầu:\n- Giải thích bằng tiếng Việt.\n- Cho 1 ví dụ ngắn cho mỗi từ.\n- Không quá 150 từ.'
    return f'Bạn là một giáo viên tiếng Anh. Hãy giải thích cách sử dụng từ "{w}" trong ngữ pháp tiếng Anh.\n\nYêu cầu:\n- Từ này thường đi với giới từ gì?\n- Các cấu trúc ngữ pháp phổ biến.\n- Lỗi sai thường gặp.\n- Tiếng Việt, tối đa 150 từ.\n- 1-2 ví dụ.'
def new_prompt(feat, w, pos, mean):
    ctx = f'{pos}, nghĩa: {mean}'
    if feat=='examples':
        return f'Bạn là giáo viên tiếng Anh. Từ "{w}" ({pos}), nghĩa: {mean}\n\nViết 3 câu ví dụ tiếng Anh NGẮN, tự nhiên, dùng đúng nghĩa và từ loại trên. In đậm từ "{w}" bằng **...**. Kèm bản dịch tiếng Việt.\n\nFormat (làm đúng như mẫu):\n1. She **adopted** a stray dog last week.\n   → Tuần trước cô ấy đã nhận nuôi một chú chó hoang.\n2. ...\n   → ...\n3. ...\n   → ...'
    if feat=='synonyms':
        return f'Bạn là giáo viên tiếng Anh. Từ "{w}" ({ctx}).\n\nNêu 2 từ đồng nghĩa phổ biến nhất của "{w}" và so sánh từng từ đó với "{w}" bằng tiếng Việt (khác nhau thế nào). Luôn phải có chính từ "{w}" trong so sánh và trong ví dụ. Tối đa 120 từ.\n\nFormat (làm đúng như mẫu):\n- **big** vs **large**: "big" thân mật, "large" trang trọng hơn.\n  • big: He has a big dream.\n  • large: A large number of people came.'
    return f'Bạn là giáo viên tiếng Anh. Từ "{w}" ({ctx}).\n\nGiải thích bằng tiếng Việt, tối đa 120 từ: (1) giới từ/cấu trúc hay đi kèm, (2) lỗi thường gặp, (3) 1-2 ví dụ.\n\nFormat (làm đúng như mẫu):\n**Cấu trúc:** depend **on** + noun\n**Lỗi hay gặp:** nói "depend of" là sai.\n**Ví dụ:** It depends on the weather.'
VI = re.compile(r'[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]')
def checks(feat, w, kws, text):
    t=text.strip(); low=t.lower(); lines=[l for l in t.split('\n') if l.strip()]
    c={'has_word': w in low, 'has_vi': bool(VI.search(low)), 'not_empty': len(t)>=40}
    if feat=='examples':
        c['bold_word']=('**' in t); c['has_translation']=sum(1 for l in lines if '→' in l)>=2
        c['meaning_ok']=any(k in low for k in kws if k!=w)
    if feat=='synonyms': c['has_vs']=('vs' in low or 'khác' in low)
    return c
print('warm-up'); chat('hi')
res=[]
for feat in ('examples','synonyms','usage'):
  for (w,pos,mean,kws) in WORDS:
    for ver,fn in (('old',old_prompt),('new',new_prompt)):
      try:
        text,sec=chat(fn(feat,w,pos,mean)); c=checks(feat,w,kws,text); ok=all(c.values())
      except Exception as e:
        text,sec,c,ok='',0,{},False
      res.append({'feature':feat,'word':w,'meaning':mean,'version':ver,'seconds':round(sec,2),'ok':ok,'checks':c,'output':text})
      print(feat,w,ver,round(sec,1),ok, flush=True)
J=OUT/'results-grounding-ab.json'; J.write_text(json.dumps(res,ensure_ascii=False,indent=1),encoding='utf-8')
L=['# Grounding A/B (qwen2.5:3b)','','Old = prompt truoc grounding (commit 387c9a8); New = prompt hien tai (meaning/pos + few-shot).','','| Tinh nang | Version | Dat tu dong | TB (s) |','|---|---|---|---|']
for feat in ('examples','synonyms','usage'):
  for ver in ('old','new'):
    rr=[r for r in res if r['feature']==feat and r['version']==ver]
    L.append(f"| {feat} | {ver} | {sum(r['ok'] for r in rr)}/{len(rr)} | {statistics.mean(r['seconds'] for r in rr):.2f} |")
L+=['','## Output chi tiet (cham tay: dung nghia? dung ngu phap?)','']
for r in res:
  L.append(f"### {r['feature']} / {r['word']} ({r['meaning']}) / {r['version']} - ok={r['ok']} - {r['seconds']}s\n\n```\n{r['output']}\n```\n")
(OUT/'grounding-ab-report.md').write_text('\n'.join(L),encoding='utf-8')
print('DONE')