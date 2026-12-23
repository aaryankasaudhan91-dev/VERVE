"""Turn script.json into plan.json: when each scene and caption starts. Uses voice clip lengths when voice/ has them."""
import json, pathlib, wave
here = pathlib.Path(__file__).parent
at, plan = 0.0, []
for s in json.loads((here / "script.json").read_text("utf-8")):
    clips = [here / "voice" / f"{s['id']}_{i}.wav" for i in range(len(s["say"]))]
    if all(c.exists() for c in clips):
        lens = [w.getnframes() / w.getframerate() for w in (wave.open(str(c)) for c in clips)]
        d = max(s["d"], sum(lens) + 0.4 * len(lens) + 0.5)
    else:
        d = s["d"]; words = [len(x.split()) + 2 for x in s["say"]]; lens = [(d - 0.7 - 0.2 * len(words)) * w / sum(words) for w in words]
    cues, t = [], at + 0.35
    for i, (text, n) in enumerate(zip(s["say"], lens)):
        if i and clips[0].exists(): t = max(t, at + d * 0.5)  # the second line lands with the action at mid-scene
        cues.append({"text": text, "at": round(t, 3), "end": round(t + n + 0.15, 3)}); t += n + 0.4 if clips[0].exists() else n + 0.2
    plan.append({"id": s["id"], "at": round(at, 3), "d": round(d, 3), "cues": cues}); at += d
(here / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), "utf-8")
print(f"{at:.1f} s")
