# VERVE — Humanized Design System (Light-First, Dark Mode & Multicolor Semantic)

**Design Philosophy:** VERVE rejects dark neon "AI sci-fi" clichés in favor of a calm, campus-ready workspace built for real people. **Light Theme** is the default for first-time visitors, NAAC/NIRF reports, and 1-click resume generation, paired with a balanced **Dark Theme** toggle for late-night coding and review sessions.

---

## 1. Brand & Surface Color Tokens (Option 1: Emerald Trust & Warm Slate)

| Role | Light Theme (Default) | Dark Theme | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Brand** | `#0F766E` *(Deep Emerald)* | `#14B8A6` *(Calm Teal)* | Primary buttons, VERVE logo accents, active nav, verified CTAs |
| **Primary Hover** | `#0D9488` *(Teal-600)* | `#2DD4BF` *(Teal-400)* | Button hover states, focus rings, active links |
| **Primary Subtle Fill** | `#F0FDFA` *(Teal-50)* | `rgba(20, 184, 166, 0.14)` | Selected sidebar item, subtle highlights |
| **Secondary Accent** | `#4338CA` *(Warm Indigo)* | `#818CF8` *(Soft Indigo)* | AI-assisted insights, gap roadmaps, JD trends, mock rubrics |
| **Page Background** | `#F8FAFC` *(Warm Alabaster)* | `#0B1120` *(Midnight Slate)* | Main application canvas |
| **Card Surface** | `#FFFFFF` *(Pure White)* | `#111827` *(Slate-900)* | Cards, modals, tables, drawers |
| **Elevated Surface** | `#F1F5F9` *(Slate-100)* | `#1E293B` *(Slate-800)* | Inputs, table headers, secondary panels |
| **Border / Divider** | `#E2E8F0` *(Slate-200)* | `#1F2937` *(Slate-800)* | Crisp card outlines and table dividers |
| **Primary Text** | `#0F172A` *(Slate-900)* | `#F8FAFC` *(Slate-50)* | Headings and primary copy |
| **Muted Text** | `#475569` *(Slate-600)* | `#94A3B8` *(Slate-400)* | Subtitles, timestamps, helper copy |

> **Color Intent Rule:** **Deep Emerald / Calm Teal** always anchors verified proof and human actions; **Warm Indigo / Soft Indigo** visually distinguishes AI-assisted suggestions from verified facts.

---

## 2. Multicolor Semantic Status Palette (Skill Graph & Workflow)
Status badges use soft, non-stigmatizing pastel tints in Light Mode and low-opacity tinted fills in Dark Mode:

| State | Light (Bg / Text / Border) | Dark (Bg / Text / Border) | Humanized Meaning |
| :--- | :--- | :--- | :--- |
| **Verified / Eligible** | `#ECFDF5` / `#065F46` / `#A7F3D0` | `rgba(16,185,129,0.14)` / `#6EE7B7` / `rgba(16,185,129,0.30)` | Proven by evidence; meets all drive rules |
| **Assessed / In Progress** | `#EFF6FF` / `#1E40AF` / `#BFDBFE` | `rgba(59,130,246,0.14)` / `#93C5FD` / `rgba(59,130,246,0.30)` | Assessment completed; active learning growth |
| **Pending HITL / Submitted** | `#FFFBEB` / `#92400E` / `#FDE68A` | `rgba(245,158,11,0.14)` / `#FCD34D` / `rgba(245,158,11,0.30)` | Awaiting evaluator or T&P Officer sign-off |
| **Declared (Unverified)** | `#F1F5F9` / `#334155` / `#CBD5E1` | `rgba(148,163,184,0.14)` / `#CBD5E1` / `rgba(148,163,184,0.25)` | Self-added — needs quick check or project proof |
| **Expired / Needs Refresh** | `#FFF7ED` / `#9A3412` / `#FED7AA` | `rgba(249,115,22,0.14)` / `#FDBA74` / `rgba(249,115,22,0.30)` | Gentle nudge to refresh older skill evidence |
| **Disputed / Ineligible** | `#FEF2F2` / `#9F1239` / `#FECDD3` | `rgba(244,63,94,0.14)` / `#FDA4AF` / `rgba(244,63,94,0.30)` | Soft rose — always paired with reason + appeal link |

---

## 3. Ready-to-Use CSS Variables (`tokens.css`)

```css
:root {
  --verve-primary: #0f766e;
  --verve-primary-hover: #0d9488;
  --verve-primary-subtle: #f0fdfa;
  --verve-secondary: #4338ca;

  --verve-bg: #f8fafc;
  --verve-surface: #ffffff;
  --verve-surface-elevated: #f1f5f9;
  --verve-border: #e2e8f0;

  --verve-text: #0f172a;
  --verve-text-muted: #475569;

  --status-verified-bg: #ecfdf5;
  --status-verified-text: #065f46;
  --status-verified-border: #a7f3d0;

  --status-assessed-bg: #eff6ff;
  --status-assessed-text: #1e40af;
  --status-assessed-border: #bfdbfe;

  --status-pending-bg: #fffbeb;
  --status-pending-text: #92400e;
  --status-pending-border: #fde68a;

  --status-declared-bg: #f1f5f9;
  --status-declared-text: #334155;
  --status-declared-border: #cbd5e1;

  --status-expired-bg: #fff7ed;
  --status-expired-text: #9a3412;
  --status-expired-border: #fed7aa;

  --status-disputed-bg: #fef2f2;
  --status-disputed-text: #9f1239;
  --status-disputed-border: #fecdd3;
}

.dark {
  --verve-primary: #14b8a6;
  --verve-primary-hover: #2dd4bf;
  --verve-primary-subtle: rgba(20, 184, 166, 0.14);
  --verve-secondary: #818cf8;

  --verve-bg: #0b1120;
  --verve-surface: #111827;
  --verve-surface-elevated: #1e293b;
  --verve-border: #1f2937;

  --verve-text: #f8fafc;
  --verve-text-muted: #94a3b8;

  --status-verified-bg: rgba(16, 185, 129, 0.14);
  --status-verified-text: #6ee7b7;
  --status-verified-border: rgba(16, 185, 129, 0.3);

  --status-assessed-bg: rgba(59, 130, 246, 0.14);
  --status-assessed-text: #93c5fd;
  --status-assessed-border: rgba(59, 130, 246, 0.3);

  --status-pending-bg: rgba(245, 158, 11, 0.14);
  --status-pending-text: #fcd34d;
  --status-pending-border: rgba(245, 158, 11, 0.3);

  --status-declared-bg: rgba(148, 163, 184, 0.14);
  --status-declared-text: #cbd5e1;
  --status-declared-border: rgba(148, 163, 184, 0.25);

  --status-expired-bg: rgba(249, 115, 22, 0.14);
  --status-expired-text: #fdba74;
  --status-expired-border: rgba(249, 115, 22, 0.3);

  --status-disputed-bg: rgba(244, 63, 94, 0.14);
  --status-disputed-text: #fda4af;
  --status-disputed-border: rgba(244, 63, 94, 0.3);
}
```

---

## 4. Humanized Microcopy & Empathy Rules
- **No Robotic Error Codes:** Replace `RULE_FAIL_CGPA` with *"Not eligible for this drive yet — requires 7.0 CGPA (your record shows 6.8). Think this is outdated? Request a T&P review."*
- **No Stigma Labels:** Never stamp "AT-RISK" on a student screen. Present predictive mentoring lists to T&P Officers as *"Suggested Early Mentoring List"* with human approval controls.
- **Real Human Touchpoints:** Show the actual name and initials of the T&P Officer or Faculty Evaluator on feedback and approval cards.
- **Accessibility:** Provide text-based alternatives for voice mock interviews and respect reduced-motion preferences.