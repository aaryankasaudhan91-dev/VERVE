import React, { useRef, useState } from "react";
import { HeroReveal } from "./components/HeroReveal";
import { StoryFilm } from "./components/StoryFilm";
import { WordSculpture } from "./components/WordSculpture";
import { SkillLevel, StatusPill } from "./components/ui";

type RegisterType = "student" | "college" | "staff" | "recruiter";

interface HomePageProps {
  onRegister: (type: RegisterType) => void;
  onLogin: () => void;
  onInfo: (route: "/about" | "/privacy" | "/terms" | "/security") => void;
}

const FACTS: Array<[string, string]> = [
  ["1.0", "weight of a skill proven in live coding"],
  ["0.0", "weight of a skill nobody has checked"],
  ["6", "roles, each with its own workspace"],
  ["1", "person who signs off every key decision"]
];

const STEPS = [
  { title: "Add your work", text: "Students attach a project link, a lab file or a certificate to each skill they claim.", rows: [["Goes in", "Link or file"], ["Done by", "Student"], ["Counts so far", "Nothing yet"]] },
  { title: "Get it checked", text: "Faculty open the evidence, then verify it at a level from 1 to 5 or ask for more.", rows: [["Goes in", "Evidence"], ["Done by", "Faculty"], ["Comes out", "Verified skill"]] },
  { title: "Close the gaps", text: "A study plan picks what lifts your job matches most in 12 hours, in the right order.", rows: [["Goes in", "Open jobs"], ["Done by", "Student"], ["Comes out", "Higher match"]] },
  { title: "Get placed", text: "Job rules run the same way for everyone. The placement cell and recruiter decide the rest.", rows: [["Goes in", "Rules and match"], ["Done by", "T&P, recruiter"], ["Comes out", "Interview, offer"]] }
];

const ROLES: Array<{ type: RegisterType; tab: string; title: string; points: Array<[string, string]>; rows: Array<[string, string]>; action: string }> = [
  {
    type: "student", tab: "Students", title: "Show what you built, not what you typed",
    points: [["Skills with evidence", "Each skill opens to the project, lab or test behind it."], ["Plain reasons", "If you cannot apply, you see the exact rule and how far off you are."], ["Practice", "Mock drives, timed tests and a coding coach that asks before it tells."]],
    rows: [["Skill evidence", "Checked by faculty"], ["Eligibility", "Rule by rule"], ["Review request", "Goes to T&P"], ["Recruiter visibility", "On or off"], ["Your data", "Download or erase"]],
    action: "Join as a student"
  },
  {
    type: "college", tab: "Placement cell", title: "Run every drive from one queue",
    points: [["Job approval", "Recruiter jobs wait for you, with branches and admission years you choose."], ["Placement agent", "It drafts shortlists, interview times and course assignments. You approve or drop each one."], ["Skill gaps", "See which skills companies ask for and how many students can prove them."]],
    rows: [["Jobs from recruiters", "Approve or reject"], ["Agent drafts", "Need your approval"], ["Student requests", "Decide with evidence"], ["Skill gaps", "By open jobs"], ["NAAC summary", "Export"]],
    action: "Register your college"
  },
  {
    type: "recruiter", tab: "Recruiters", title: "Start from skills someone has checked",
    points: [["Match you can open", "See each skill, its level and who checked it."], ["Hidden names", "Shortlist by roll number, then show names when you are ready."], ["Pipeline", "Move people from eligible to offered. Every move is recorded."]],
    rows: [["Match score", "From checked skills"], ["Evidence", "One click away"], ["Names", "Show or hide"], ["Pipeline", "Five stages"], ["Unchecked claims", "Count for zero"]],
    action: "Register as a recruiter"
  },
  {
    type: "staff", tab: "Faculty", title: "Check the work, then put your name to it",
    points: [["Review queue", "New evidence from your college lands in one list."], ["Set the level", "Verify from 1 to 5, or send it back asking for more."], ["Your name stays on it", "Recruiters see who checked each skill."]],
    rows: [["New evidence", "One queue"], ["Levels", "1 to 5"], ["Needs more proof", "Send it back"], ["Your decision", "Recorded"], ["Other colleges", "Not visible"]],
    action: "Register as faculty"
  }
];

const WEIGHTS: Array<[string, string, number]> = [
  ["Live coding", "Solved in a coding round", 1],
  ["Mentor attested", "A mentor vouched for the work", 0.9],
  ["Project work", "Repository checked by faculty", 0.9],
  ["Lab submission", "Lab file checked by faculty", 0.85],
  ["Certificate", "Competition or hackathon", 0.85],
  ["Assessment", "Multiple-choice test", 0.75],
  ["Self declared", "Nobody has checked it", 0]
];

const MATCH: Array<[string, string, string, string]> = [
  ["Python", "3.5", "4.5", "40"],
  ["SQL", "3", "4", "25"],
  ["FastAPI", "3", "None", "0"]
];

let introPlayed = false;

export default function HomePage({ onRegister, onLogin, onInfo }: HomePageProps) {
  const hero = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState(() => !introPlayed && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [role, setRole] = useState(0);
  const active = ROLES[role];
  const endIntro = () => {
    introPlayed = true;
    setIntro(false);
  };

  return (
    <main className="w-full">
      {intro && <HeroReveal hero={hero} onDone={endIntro} />}

      <section ref={hero} className="hero-full">
        <div className="hero-lines" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="hero-copy">
          <h1>Get hired for what you can prove.</h1>
          <p>VERVE runs campus placements on skills that faculty have checked, not on what a PDF says.</p>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => onRegister("student")} className="btn btn-primary !px-6 !py-3">Join as a student</button>
            <button onClick={() => onRegister("college")} className="btn btn-quiet !px-6 !py-3">Register your college</button>
          </div>
        </div>
        <WordSculpture play={!intro} className="hero-words" />
        <dl className="hero-facts">
          {FACTS.map(([n, label]) => (
            <div key={label}>
              <dt className="figure">{n}</dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-10 space-y-16">
        <StoryFilm />

        <section className="space-y-6">
          <h2 className="section-title">From a claim to an offer, in four steps</h2>
          <ol className="tile !p-0 grid sm:grid-cols-2 lg:grid-cols-4 ruled-cols">
            {STEPS.map((s, i) => (
              <li key={s.title} className="p-6 flex flex-col gap-4">
                <span className="figure text-[var(--verve-primary)]" aria-hidden="true">{i + 1}</span>
                <div className="flex-1">
                  <h3 className="font-bold text-lg">{s.title}</h3>
                  <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed mt-1.5">{s.text}</p>
                </div>
                <dl className="spec">
                  {s.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-6">
          <h2 className="section-title">What each person on campus gets</h2>
          <div className="tile !p-0">
            <div role="tablist" aria-label="Choose a role" className="grid grid-cols-2 lg:grid-cols-4 border-b border-[var(--verve-border)]">
              {ROLES.map((r, i) => (
                <button key={r.type} role="tab" id={`role-${r.type}`} aria-selected={i === role} aria-controls="role-panel" onClick={() => setRole(i)} className="tab-line">{r.tab}</button>
              ))}
            </div>
            <div role="tabpanel" id="role-panel" aria-labelledby={`role-${active.type}`} className="grid lg:grid-cols-[1.35fr_1fr]">
              <div className="p-6 sm:p-8 flex flex-col gap-6">
                <h3 className="font-bold text-2xl">{active.title}</h3>
                <dl className="divide-y divide-[var(--verve-border)] border-y border-[var(--verve-border)]">
                  {active.points.map(([k, v]) => (
                    <div key={k} className="grid sm:grid-cols-[160px_1fr] gap-x-6 gap-y-1 py-3.5 text-sm">
                      <dt className="font-bold">{k}</dt>
                      <dd className="text-[var(--verve-text-muted)] leading-relaxed">{v}</dd>
                    </div>
                  ))}
                </dl>
                <button onClick={() => onRegister(active.type)} className="btn btn-primary self-start">{active.action}</button>
              </div>
              <div className="p-6 sm:p-8 bg-[var(--verve-surface-elevated)] border-t lg:border-t-0 lg:border-l border-[var(--verve-border)]">
                <dl className="spec">
                  {active.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="section-title">How a match is worked out</h2>
          <div className="bento">
            <div className="tile c7 space-y-3">
              <h3 className="font-bold text-lg">What each kind of evidence is worth</h3>
              <div className="overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Evidence</th><th>What it means</th><th className="w-28">Weight</th><th className="num">Value</th></tr></thead>
                  <tbody>
                    {WEIGHTS.map(([k, v, w]) => (
                      <tr key={k}>
                        <td className="font-bold whitespace-nowrap">{k}</td>
                        <td className="text-[var(--verve-text-muted)]">{v}</td>
                        <td><div className="meter"><span style={{ width: `${w * 100}%` }} /></div></td>
                        <td className="num">{w.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="tile c5 flex flex-col gap-3">
              <h3 className="font-bold text-lg">One sample match, line by line</h3>
              <table className="sheet">
                <thead><tr><th>Skill</th><th className="num">Needs</th><th className="num">Proven</th><th className="num">Adds</th></tr></thead>
                <tbody>
                  {MATCH.map(([s, need, has, pts]) => (
                    <tr key={s}><td className="font-bold">{s}</td><td className="num">{need}</td><td className="num">{has}</td><td className="num">{pts}%</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-auto pt-4 flex items-end justify-between gap-4">
                <p className="text-sm text-[var(--verve-text-muted)] max-w-[24ch]">FastAPI has no evidence yet, so it adds nothing.</p>
                <div className="figure !text-6xl">65%</div>
              </div>
            </div>

            <div className="tile c4 half-sm space-y-4">
              <h3 className="font-bold text-lg">Every skill opens to its evidence</h3>
              {[{ n: "SQL", s: "VERIFIED", l: 4, t: "Query optimisation lab, checked by faculty" }, { n: "Docker", s: "CLAIMED", l: 3, t: "Adds nothing until someone checks it" }].map((k) => (
                <div key={k.n} className="space-y-2.5 pt-3 border-t border-[var(--verve-border)]">
                  <div className="flex items-center justify-between gap-3"><span className="font-bold">{k.n}</span><StatusPill status={k.s} /></div>
                  <SkillLevel level={k.l} proven={k.s === "VERIFIED"} />
                  <p className="text-sm text-[var(--verve-text-muted)]">{k.t}</p>
                </div>
              ))}
            </div>

            <div className="tile c4 half-sm flex flex-col gap-4">
              <h3 className="font-bold text-lg">A “no” always comes with a reason</h3>
              <table className="sheet">
                <thead><tr><th>Rule</th><th className="num">Needs</th><th className="num">Has</th></tr></thead>
                <tbody>
                  <tr><td className="font-bold">CGPA</td><td className="num">7.0</td><td className="num text-[var(--status-disputed-text)]">6.7</td></tr>
                  <tr><td className="font-bold">Backlogs</td><td className="num">0</td><td className="num">0</td></tr>
                  <tr><td className="font-bold">Python</td><td className="num">3.5</td><td className="num text-[var(--status-disputed-text)]">Not checked</td></tr>
                </tbody>
              </table>
              <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed mt-auto">If a rule missed something, students can ask the placement officer to look again.</p>
            </div>

            <div className="tile tile-ink c4 flex flex-col justify-between gap-6">
              <h3 className="font-bold text-2xl leading-tight">The agent drafts. People decide.</h3>
              <dl className="spec spec-light">
                {[["Skills", "Faculty"], ["Jobs and shortlist drafts", "Placement officer"], ["Interview times", "Officer or recruiter"], ["Offers", "Recruiter"], ["Accounts", "College admin"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </div>
          </div>
        </section>

        <section className="tile !p-0 grid md:grid-cols-[1fr_2fr]">
          <div className="p-8 flex items-center justify-center border-b md:border-b-0 md:border-r border-[var(--verve-border)]">
            <img src="/verve-logo.svg" width={690} height={570} alt="VERVE, Verified Employability and Recruitment Verification Engine" className="h-auto w-full max-w-[220px]" />
          </div>
          <div className="p-6 sm:p-8 flex flex-col gap-5">
            <h2 className="section-title">Your college’s data stays with your college</h2>
            <dl className="divide-y divide-[var(--verve-border)] border-y border-[var(--verve-border)] text-sm">
              {[
                ["Separate colleges", "Your sign-in decides which college’s records you can reach. Nobody can switch it from the page."],
                ["Linked record", "Key decisions are written in a chain. Change an old entry and the check fails."],
                ["Student control", "Turn recruiter visibility on or off, download your data, or ask for it to be erased."]
              ].map(([k, v]) => (
                <div key={k} className="grid sm:grid-cols-[160px_1fr] gap-x-6 gap-y-1 py-3.5"><dt className="font-bold">{k}</dt><dd className="text-[var(--verve-text-muted)] leading-relaxed">{v}</dd></div>
              ))}
            </dl>
            <button onClick={() => onInfo("/privacy")} className="btn btn-quiet self-start">Read the privacy page</button>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[var(--verve-border)] text-sm text-[var(--verve-text-muted)]">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <button onClick={() => onInfo("/about")} className="hover:underline">About</button>
            <button onClick={() => onInfo("/privacy")} className="hover:underline">Privacy</button>
            <button onClick={() => onInfo("/terms")} className="hover:underline">Terms</button>
            <button onClick={() => onInfo("/security")} className="hover:underline">Security</button>
          </div>
          <button onClick={onLogin} className="font-semibold text-indigo-600 hover:underline">Already registered? Sign in</button>
        </footer>
      </div>
    </main>
  );
}
