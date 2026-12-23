import React from "react";

interface AboutUsPageProps {
  onNavigate: (route: "/" | "/login" | "/register" | "/privacy" | "/terms" | "/security", registerType?: "student" | "college") => void;
}

const STEPS = [
  { title: "A student submits evidence", body: "A project link, a lab file or a certificate. A skill without evidence cannot be sent for review." },
  { title: "Faculty review it", body: "They open the evidence and either verify the skill or ask for more." },
  { title: "The college approves a job", body: "Recruiters post roles. The placement officer decides which branches and years can apply." },
  { title: "Rules check eligibility", body: "The same rules run for everyone, and each result lists the reasons behind it." },
  { title: "The recruiter decides", body: "They see checked skills, move candidates through each stage and make the offer." }
];

const WEIGHTS = [
  { label: "Live coding", weight: 100 },
  { label: "Reviewed project", weight: 90 },
  { label: "Lab submission", weight: 85 },
  { label: "Unchecked claim", weight: 0 }
];

export default function AboutUsPage({ onNavigate }: AboutUsPageProps) {
  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-10">
      <div className="bento">
        <section className="tile c7 !p-7 sm:!p-10 space-y-5">
          <h1 className="font-bold text-4xl sm:text-5xl leading-[1.05] !tracking-[-0.03em]">Resumes describe work. We wanted to see it.</h1>
          <p className="text-lg text-[var(--verve-text-muted)] leading-relaxed max-w-[56ch]">
            Students build real things in labs, projects and competitions, then squeeze them into a page of bullet points nobody can check. VERVE keeps the work attached to the skill, all the way to the interview.
          </p>
        </section>

        <section className="tile c5 space-y-5">
          <div>
            <h2 className="font-bold text-xl">Better evidence counts for more</h2>
            <p className="text-sm text-[var(--verve-text-muted)] mt-1">How much of a skill’s level counts towards a match</p>
          </div>
          <div className="space-y-4">
            {WEIGHTS.map((w) => (
              <div key={w.label}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-semibold">{w.label}</span>
                  <span>{w.weight}%</span>
                </div>
                <div className="meter"><span style={{ width: `${w.weight}%` }} /></div>
              </div>
            ))}
          </div>
        </section>

        <section className="tile space-y-6 !p-7">
          <h2 className="font-bold text-2xl">From a lab file to a job offer</h2>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="well space-y-2">
                <span className="block text-2xl font-bold text-indigo-600">{i + 1}</span>
                <h3 className="font-bold leading-snug">{s.title}</h3>
                <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="tile c4 space-y-2">
          <h2 className="font-bold text-lg">Fixed rules, not a black box</h2>
          <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">Eligibility and match scores come from written rules. The same record always gives the same answer.</p>
        </section>
        <section className="tile c4 space-y-2">
          <h2 className="font-bold text-lg">Built around consent</h2>
          <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">Designed with India’s DPDP Act in mind: consent records, data download and erasure requests.</p>
          <button onClick={() => onNavigate("/privacy")} className="text-sm font-semibold text-indigo-600 hover:underline">Read the privacy policy</button>
        </section>
        <section className="tile tile-ink c4 flex flex-col justify-between gap-5">
          <h2 className="font-bold text-2xl leading-tight">Bring VERVE to your campus</h2>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => onNavigate("/register", "college")} className="btn btn-light">Register your college</button>
            <button onClick={() => onNavigate("/login")} className="btn border-white/40 text-white hover:bg-white/10">Sign in</button>
          </div>
        </section>
      </div>
    </main>
  );
}
