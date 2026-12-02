# VERVE — Algorithms & Hybrid Intelligence Stack

VERVE does not rely on a single black-box AI model. Critical business rules run in deterministic, unit-tested code (**0 AI tokens**), interpretable graph and ranking algorithms power matching and learning paths, and hosted LLMs handle strictly schema-validated language tasks.

---

## 1. Master Algorithm Map

| Platform Module | Algorithm / Data Structure | Purpose & Key Upgrade |
| :--- | :--- | :--- |
| **Verified Skill Graph** | Directed Acyclic Graph (DAG) + Exponential Half-Life Decay | Models skill hierarchies (`Python → Data → Pandas`) and prerequisites. Replaces hard 1-year expiry cliffs with smooth confidence decay refreshed by new verified activity. |
| **Taxonomy & JD Mapping** | Alias Dictionary + `pgvector` HNSW Cosine Similarity | Maps raw resume/JD terms to canonical ESCO / O*NET / NSQF IDs without confusing `Java` and `JavaScript`. |
| **Eligibility Engine** | Deterministic AST / Predicate Rule Evaluator | Evaluates versioned rules (CGPA, branch, backlogs, verified skills) with 100% reproducibility and exact fail-reason codes. Zero LLM involvement. |
| **Candidate-Role Matching** | Hard Floor + Capped Weighted Coverage + 2-Part Score | Enforces must-have skill floors, applies evidence-tier multipliers, and outputs `(Verified Match %, Evidence Completeness %)` so unassessed skills are never confused with failed tests. |
| **Gap-Bridging Engine** | 0/1 Precedence-Constrained Knapsack + Topological Sort | Selects the mathematically optimal set of tasks/mini-projects that maximize match gain within the student's available hours before a drive, respecting DAG prerequisites. |
| **3-Round Mock Drive** | Parametric Aptitude Templates + Multi-Signal Coding Rubric | Generates 30 unique aptitude questions per student via parameterized templates; grades coding via hidden tests (50%), stress tests (25%), AST complexity (15%), and 2-min code walkthrough (10%). |
| **Industry Gap Profiler** | EWMA Trend Velocity + Batch Vulnerability Index | Tracks 90-day live JD skill growth and alerts T&P Officers where rising industry demand meets low batch verification. |
| **Predictive Mentoring** | Weighted Risk Heuristic → Logistic Regression / XGBoost + SHAP | Forecasts early mentoring needs 6 months pre-season with plain-language SHAP drivers routed to T&P HITL approval. |
| **Drive Auto-Allocation** | Conflict-Graph CSP (OR-Tools CP-SAT) | Assigns clash-free drive slots from recruiter emails while minimizing same-day eligible student overlap across drives. |
| **Fairness Monitor** | Four-Fifths (80%) Rule + Fisher's Exact Test | Flags selection disparities across gender, category, or branch only when both Impact Ratio $< 0.80$ AND $p < 0.05$, avoiding small-sample false alarms. |
| **Audit Trail** | SHA-256 Cryptographic Hash Chaining | Links verification events, eligibility decisions, and HITL approvals into an append-only, tamper-evident ledger verifiable in $O(N)$ time. |

---

## 2. Core Mathematical Formulas

### A. Exponential Half-Life Skill Decay
$$\text{Confidence}(t) = C_0 \cdot e^{-\lambda_s \Delta t}$$
- $\lambda_s$ is the decay constant based on skill volatility (fast-moving frameworks decay faster than foundational SQL/DSA).
- Any new verified signal resets $\Delta t = 0$. When $\text{Confidence}(t)$ drops below policy threshold (e.g., `0.60`), status transitions to `EXPIRED / NEEDS_REFRESH`.

### B. Capped Weighted Skill Match (Eligible Candidates Only)
$$\text{coverage}_i = \min\left(\frac{\text{student\_verified\_level}_i}{\text{role\_required\_level}_i}, \; 1\right)$$

$$\text{Weighted Match (\%)} = 100 \times \frac{\sum_{i=1}^{n} (w_i \times \text{coverage}_i)}{\sum_{i=1}^{n} w_i}$$
- **Evidence-Tier Multipliers:** Live Coding Test = `1.0`, Mentor Attested = `0.9`, MCQ Assessed = `0.75`, Declared (Unverified) = `0.0`.
- **Important:** This is a relative skill-coverage indicator, **never** a probability of being hired.

### C. Batch Vulnerability Index (Industry Skill-Gap Profiler)
$$\text{Vulnerability}_s = \text{DemandShare}_s \times (1 + \text{GrowthVelocity}_s) \times (1 - \text{BatchVerifiedRate}_s)$$

### D. Four-Fifths Disparate Impact Ratio (Fairness Check)
$$\text{Impact Ratio} = \frac{SR_{\text{group}}}{SR_{\text{highest\_group}}}$$
- **High-Severity Alert:** Triggered when $\text{Impact Ratio} < 0.80$ **and** Fisher's Exact Test $p < 0.05$.

---

## 3. Explicitly Prohibited Algorithms
- **No Custom LLMs Trained from Scratch:** Use hosted LLM APIs with strict JSON schemas and small task-specific ML (`scikit-learn`) only after sufficient labeled, student-split pilot data exists.
- **No Facial Expression or Voice Emotion Classifiers:** Pseudo-scientific and prohibited for inferring personality or employability.
- **No AI-Generated-Code Detection Classifiers:** Unreliable false-positive rates; verify authorship via hidden tests, commit-history coherence, and live walkthroughs.
- **No Unexplainable Black-Box Rankers:** Every score must expose its contributing skills, evidence links, and weights.