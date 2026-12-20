import json, re, time, urllib.request, statistics, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('ab', r'f:\ENG\scripts\ai-grounding-ab.py')
src = Path(r'f:\ENG\scripts\ai-grounding-ab.py').read_text(encoding='utf-8')
head = src.split("print('warm-up')")[0]
ns = {}
exec(head, ns)
chat, WORDS, checks = ns['chat'], ns['WORDS'], ns['checks']
def new2(feat, w, pos, mean):
    ctx = f'{pos}, nghĩa: {mean}'
    if feat == 'examples':
        return f'Bạn là giáo viên tiếng Anh. Từ "{w}" ({pos}), nghĩa: {mean}\n\nViết 3 câu ví dụ tiếng Anh NGẮN, tự nhiên, dùng đúng nghĩa và từ loại trên. In đậm từ "{w}" bằng **...**. Kèm bản dịch tiếng Việt.\n\nKhông dùng câu nào ngoài từ "{w}". Mỗi câu phải chứa "{w}" đúng nghĩa trên.\n\nFormat:\n1. (câu tiếng Anh chứa **{w}**)\n   → (bản dịch tiếng Việt)\n2. (câu tiếng Anh chứa **{w}**)\n   → (bản dịch tiếng Việt)\n3. (câu tiếng Anh chứa **{w}**)\n   → (bản dịch tiếng Việt)'
    return f'Bạn là giáo viên tiếng Anh. Từ "{w}" ({ctx}).\n\nGiải thích cách dùng CHÍNH từ "{w}" bằng tiếng Việt, tối đa 120 từ. Chỉ nói về "{w}", tuyệt đối không giải thích từ khác. Nếu "{w}" không có giới từ đi kèm đặc biệt thì ghi "Không có giới từ đặc biệt".\n\nFormat:\n**Cấu trúc:** (giới từ/mẫu câu thường đi với "{w}")\n**Lỗi hay gặp:** (1 lỗi người Việt hay mắc khi dùng "{w}")\n**Ví dụ:** (1-2 câu tiếng Anh chứa "{w}", kèm dịch tiếng Việt)'
chat('hi')
res = []
for feat in ('examples', 'usage'):
    for (w, pos, mean, kws) in WORDS:
        try:
            text, sec = chat(new2(feat, w, pos, mean)); c = checks(feat, w, kws, text); ok = all(c.values())
        except Exception as e:
            text, sec, c, ok = '', 0, {}, False
        res.append({'feature': feat, 'word': w, 'meaning': mean, 'seconds': round(sec, 2), 'ok': ok, 'checks': c, 'output': text})
        print(feat, w, round(sec, 1), ok, flush=True)
OUT = Path(r'f:\ENG\docs\plans\ai-benchmark')
(OUT / 'results-grounding-v2.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
L = ['# Grounding v2 (qwen2.5:3b) - sau khi sua prompt usage/examples', '', '| Tinh nang | Dat tu dong | TB (s) |', '|---|---|---|']
for feat in ('examples', 'usage'):
    rr = [r for r in res if r['feature'] == feat]
    L.append(f"| {feat} | {sum(r['ok'] for r in rr)}/{len(rr)} | {statistics.mean(r['seconds'] for r in rr):.2f} |")
L += ['', '## Output chi tiet', '']
for r in res:
    L.append(f"### {r['feature']} / {r['word']} ({r['meaning']}) - ok={r['ok']} - {r['seconds']}s\n\n```\n{r['output']}\n```\n")
(OUT / 'grounding-v2-report.md').write_text('\n'.join(L), encoding='utf-8')
print('DONE')