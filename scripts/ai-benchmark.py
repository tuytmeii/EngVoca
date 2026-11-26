"""
Benchmark cac model Ollama voi bo prompt cua app.
Dung:  python scripts/ai-benchmark.py qwen2.5:3b gemma2:2b llama3.2:3b
Ket qua ghi UTF-8 vao docs/plans/ai-benchmark/results-<model>.json va report.md
(khong in tieng Viet ra console de tranh loi font PowerShell).
"""
import json
import re
import statistics
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BENCH_DIR = ROOT / "docs" / "plans" / "ai-benchmark"
OLLAMA = "http://localhost:11434"
TIMEOUT_S = 120


def chat(model, messages, max_tokens=600, temperature=0.7):
    body = json.dumps({
        "model": model,
        "messages": messages,
        "stream": False,
        "keep_alive": "10m",
        "options": {"num_ctx": 2048, "temperature": temperature, "num_predict": max_tokens},
    }).encode("utf-8")
    req = urllib.request.Request(
        OLLAMA + "/api/chat", data=body, headers={"Content-Type": "application/json"}
    )
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
        data = json.loads(r.read().decode("utf-8"))
    wall = time.time() - t0
    return data, wall


def has_vietnamese(text):
    return bool(re.search(r"[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]", text.lower()))


def auto_checks(p, text):
    """Kiem tra tu dong. Tra ve dict cac tieu chi dat/khong dat."""
    t = text.strip()
    lower = t.lower()
    lines = [l for l in t.split("\n") if l.strip()]
    exp = p.get("expect", {})
    checks = {}

    checks["not_empty"] = len(t) >= 20
    checks["min_lines"] = len(lines) >= exp.get("min_lines", 1)

    if exp.get("contains_word") and p.get("word"):
        checks["contains_word"] = p["word"].lower() in lower
    if exp.get("contains_words"):
        checks["contains_words"] = all(w in lower for w in exp["contains_words"])

    feat = p["feature"]
    if feat in ("synonyms", "usage", "evaluate"):
        checks["has_vietnamese"] = has_vietnamese(t)
    if feat == "examples":
        checks["has_separator"] = sum(1 for l in lines if ("—" in l or " - " in l or "–" in l)) >= 2
    if feat == "story":
        checks["bold_words"] = t.count("**") >= 4
        checks["has_vietnamese"] = has_vietnamese(t)
    if feat == "chat":
        # chat phai tra loi tieng Anh la chinh, khong qua dai
        checks["short_enough"] = len(t) <= 900
        if p["id"] in ("ch1", "ch2", "ch3", "ch4"):
            checks["has_correction"] = "correction" in lower or "💡" in t
        if p["id"] == "ch5":
            checks["encourages_english"] = "english" in lower

    # lap noi dung
    if len(lines) >= 4:
        checks["no_repetition"] = len(set(lines)) / len(lines) >= 0.5
    return checks


def run_model(model, prompts, system_vi):
    print(f"== {model}: warm-up ==")
    try:
        chat(model, [{"role": "user", "content": "hi"}], max_tokens=5)
    except Exception as e:
        print("warm-up failed:", e)
        return None

    results = []
    for i, p in enumerate(prompts, 1):
        sys_msg = p.get("system", system_vi)
        messages = [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": p["prompt"]},
        ]
        try:
            data, wall = chat(model, messages)
            text = data.get("message", {}).get("content", "")
            ev = data.get("eval_count", 0)
            ev_ns = data.get("eval_duration", 0) or 1
            tps = ev / (ev_ns / 1e9) if ev else 0
            checks = auto_checks(p, text)
            ok = all(checks.values())
            results.append({
                "id": p["id"], "feature": p["feature"], "seconds": round(wall, 2),
                "tokens": ev, "tok_per_s": round(tps, 1), "chars": len(text),
                "format_ok": ok, "checks": checks, "output": text, "manual_score": None,
            })
            print(f"[{i}/{len(prompts)}] {p['id']:5s} {wall:5.1f}s {ev:4d} tok  format_ok={ok}")
        except Exception as e:
            results.append({
                "id": p["id"], "feature": p["feature"], "seconds": None, "tokens": 0,
                "tok_per_s": 0, "chars": 0, "format_ok": False, "checks": {},
                "output": "", "error": str(e), "manual_score": None,
            })
            print(f"[{i}/{len(prompts)}] {p['id']:5s} ERROR {e}")
    return results


def summarize(model, results):
    secs = [r["seconds"] for r in results if r["seconds"] is not None]
    toks = [r["tokens"] for r in results if r["tokens"]]
    tps = [r["tok_per_s"] for r in results if r["tok_per_s"]]
    ok = sum(1 for r in results if r["format_ok"])
    by_feat = {}
    for r in results:
        d = by_feat.setdefault(r["feature"], {"n": 0, "ok": 0, "secs": []})
        d["n"] += 1
        d["ok"] += 1 if r["format_ok"] else 0
        if r["seconds"] is not None:
            d["secs"].append(r["seconds"])
    return {
        "model": model,
        "n": len(results),
        "format_ok_pct": round(100 * ok / len(results), 1) if results else 0,
        "avg_seconds": round(statistics.mean(secs), 2) if secs else None,
        "p95_seconds": round(sorted(secs)[max(0, int(len(secs) * 0.95) - 1)], 2) if secs else None,
        "avg_tokens": round(statistics.mean(toks)) if toks else 0,
        "avg_tok_per_s": round(statistics.mean(tps), 1) if tps else 0,
        "by_feature": {
            f: {
                "format_ok": f"{d['ok']}/{d['n']}",
                "avg_seconds": round(statistics.mean(d["secs"]), 2) if d["secs"] else None,
            }
            for f, d in by_feat.items()
        },
    }


def write_report(summaries, all_results, prompts):
    lines = ["# AI Benchmark Report", "", f"Generated: {time.strftime('%Y-%m-%d %H:%M')}", ""]
    lines += ["## Tong ket", "",
              "| Model | Dung format | TB (s) | P95 (s) | TB token | token/s |",
              "|---|---|---|---|---|---|"]
    for s in summaries:
        lines.append(
            f"| {s['model']} | {s['format_ok_pct']}% | {s['avg_seconds']} | {s['p95_seconds']} | {s['avg_tokens']} | {s['avg_tok_per_s']} |"
        )
    lines += ["", "Tieu chi: TB < 8s (~300 token); >= 80% dung format; tieng Viet chap nhan duoc (cham tay).", ""]

    lines += ["## Theo tinh nang", ""]
    feats = sorted({p["feature"] for p in prompts})
    lines.append("| Tinh nang | " + " | ".join(s["model"] for s in summaries) + " |")
    lines.append("|---|" + "---|" * len(summaries))
    for f in feats:
        row = [f]
        for s in summaries:
            d = s["by_feature"].get(f, {})
            row.append(f"{d.get('format_ok','-')} / {d.get('avg_seconds','-')}s")
        lines.append("| " + " | ".join(row) + " |")

    lines += ["", "## Output chi tiet (de cham tay 1-5)", ""]
    by_id = {p["id"]: p for p in prompts}
    for p in prompts:
        lines += [f"### {p['id']} ({p['feature']})", "", f"> {p['prompt']}", ""]
        for model, results in all_results.items():
            r = next((x for x in results if x["id"] == p["id"]), None)
            if not r:
                continue
            failed = [k for k, v in r["checks"].items() if not v]
            lines.append(f"**{model}** — {r['seconds']}s, {r['tokens']} tok, format_ok={r['format_ok']}"
                         + (f", fail={failed}" if failed else "") + "  | diem tay: _/5")
            lines += ["", "```", r["output"].strip(), "```", ""]
    (BENCH_DIR / "report.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    models = sys.argv[1:] or ["qwen2.5:3b"]
    spec = json.loads((BENCH_DIR / "prompts.json").read_text(encoding="utf-8"))
    prompts, system_vi = spec["prompts"], spec["system_vi"]

    summaries, all_results = [], {}
    for m in models:
        res = run_model(m, prompts, system_vi)
        if res is None:
            continue
        all_results[m] = res
        summaries.append(summarize(m, res))
        out = BENCH_DIR / f"results-{m.replace(':', '_')}.json"
        out.write_text(json.dumps({"summary": summaries[-1], "results": res}, ensure_ascii=False, indent=2), encoding="utf-8")

    if summaries:
        write_report(summaries, all_results, prompts)
        print("\n== SUMMARY ==")
        for s in summaries:
            print(f"{s['model']:14s} format_ok={s['format_ok_pct']}%  avg={s['avg_seconds']}s  p95={s['p95_seconds']}s  {s['avg_tok_per_s']} tok/s")
        print("Report:", BENCH_DIR / "report.md")


if __name__ == "__main__":
    main()
