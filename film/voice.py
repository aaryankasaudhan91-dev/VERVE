"""Record the narration with Sarvam, one clip per caption, into voice/. The key is read by the server from ~/.sarvam/credentials.
Run with the Python inside ~/.sarvam/venv. Then: python plan.py, python music.py, node render.mjs film ../frontend/public/film/verve-anime.mp4 sound.wav"""
import asyncio, os, pathlib, sys, tempfile
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

HERE = pathlib.Path(__file__).parent
SPEAKER = sys.argv[1] if len(sys.argv) > 1 else "shubh"
# Devanagari, because Sarvam pronounces native script better than roman text.
LINES = {
    "night": ["Placement season की रात.", "हज़ारों students, और सबके हाथ में एक resume."],
    "demon": ["हर resume चिल्लाता है: Expert! Guru! Ten on ten!", "पर check किसने किया? किसी ने नहीं."],
    "kabir": ["यह है कबीर. Final year, C S E. उसने सच में काम किया है.", "पर Verve में बिना check वाली skill की value है zero."],
    "upload": ["Step one: कबीर अपना असली काम upload करता है.", "Python का project, S Q L की lab file. सिर्फ़ बातें नहीं, proof."],
    "sensei": ["Step two: Faculty हर proof खोलकर check करते हैं.", "क्या काम सही है? तो level मिलता है, एक से पाँच तक, उनके नाम के साथ."],
    "gap": ["Step three: Job को चाहिए Python, S Q L और Fast A P I. Match: पैंसठ percent.", "Fast A P I का proof नहीं है, इसलिए उसके points zero."],
    "train": ["Verve, बारह घंटे का study plan बनाता है, सही order में.", "कबीर सीखता है, project बनाता है, faculty फिर check करते हैं."],
    "agent": ["Step four: Placement agent shortlist का draft लाता है.", "पर agent सिर्फ़ draft करता है. Final decision placement officer का."],
    "battle": ["अब झूठे claims के सामने खड़ी है proof की तलवार!", "जो prove नहीं हो सकता, वो टिक नहीं सकता."],
    "dawn": ["Interview होता है. Recruiter offer देता है.", "कबीर को job मिली, उसके काम की वजह से."],
    "end": ["Verve. जो prove कर सकते हो, उसी से job पाओ."],
}

async def main():
    out = HERE / "voice"; out.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        srv = StdioServerParameters(command=str(pathlib.Path(sys.executable).with_name("sarvam-mcp.exe")), env={**os.environ, "SARVAM_MCP_BASE_PATH": tmp})
        async with stdio_client(srv, errlog=open(os.devnull, "w")) as (r, w), ClientSession(r, w) as s:
            await s.initialize()
            for scene, lines in LINES.items():
                for i, text in enumerate(lines):
                    dest = out / f"{scene}_{i}.wav"
                    if dest.exists(): continue
                    before = set(pathlib.Path(tmp).rglob("*.wav"))
                    res = await s.call_tool("sarvam_tools_tts_speak", {"text": text, "target_language_code": "hi-IN", "speaker": SPEAKER, "speech_sample_rate": 44100, "pace": 1.0})
                    new = set(pathlib.Path(tmp).rglob("*.wav")) - before
                    if not new: sys.exit(f"Sarvam made no audio for {scene}: {str(res.content)[:300]}")
                    dest.write_bytes(new.pop().read_bytes()); print(dest.name, flush=True)

asyncio.run(main())
