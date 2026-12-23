import React, { useRef, useState } from "react";

/** Start of each part, in seconds. Matches film/plan.json. */
const PARTS: Array<[number, string, string]> = [
  [0, "The problem", "Every resume says expert"],
  [27.5, "Add your work", "Kabir uploads real proof"],
  [37, "Get it checked", "Faculty verify the level"],
  [47.5, "Close the gaps", "65% to 100% in 12 hours of study"],
  [69.5, "Get placed", "The agent drafts, a person approves"],
  [81, "The final fight", "Proof against empty claims"]
];

export function StoryFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(-1);
  const current = PARTS.reduce((found, [at], i) => (now >= at ? i : found), -1);
  const jump = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at;
    setNow(at);
    void v.play().catch(() => undefined);
  };

  return (
    <section className="space-y-6" aria-labelledby="film-title">
      <h2 id="film-title" className="section-title">Watch one student go from claim to offer</h2>
      <div className="tile !p-0 grid lg:grid-cols-[1fr_300px] overflow-hidden">
        <video
          ref={video}
          controls
          playsInline
          preload="metadata"
          poster="/film/verve-anime.jpg"
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          className="w-full aspect-video bg-[#14122e] self-center"
          aria-label="Anime film in Hinglish with captions: how Kabir gets placed through VERVE"
        >
          <source src="/film/verve-anime.mp4" type="video/mp4" />
        </video>
        <ol className="border-t lg:border-t-0 lg:border-l border-[var(--verve-border)] divide-y divide-[var(--verve-border)] flex flex-col">
          {PARTS.map(([at, title, text], i) => (
            <li key={title} className="flex-1 flex">
              <button
                onClick={() => jump(at)}
                aria-current={i === current ? "true" : undefined}
                className={`w-full text-left px-5 py-3 flex items-center gap-4 hover:bg-[var(--verve-surface-elevated)] ${i === current ? "bg-[var(--verve-surface-elevated)]" : ""}`}
              >
                <span className={`tabular-nums text-sm w-9 ${i === current ? "text-[var(--verve-primary)] font-bold" : "text-[var(--verve-text-muted)]"}`}>{Math.floor(at / 60)}:{String(Math.floor(at % 60)).padStart(2, "0")}</span>
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="block text-sm text-[var(--verve-text-muted)]">{text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
