"""VERVE adapter connecting the VERVE c1..c8 harness to Google Research Harness2."""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
HARNESS2_ROOT = REPO_ROOT / "harness2"
if str(HARNESS2_ROOT) not in sys.path:
    sys.path.insert(0, str(HARNESS2_ROOT))

from harness2.core import schedule, tree  # noqa: E402
from harness2.core.proposer import Proposer, Reply  # noqa: E402
from harness2.core.spec import BenchPrompts, BenchSpec, ChannelSpec  # noqa: E402
from harness2.substrate.opencode import OPENCODE_SURFACE, OpencodeSubstrate  # noqa: E402


class VerveBuildAdapter:
    """Connects VERVE's c1..c8 harness tree and deterministic checks into harness2."""

    def __init__(self, workspace_root: Path | None = None):
        self.root = (workspace_root or REPO_ROOT).resolve()
        self.harness_root = self.root / "verve_harness"
        self.substrate = OpencodeSubstrate()
        channel = ChannelSpec("opencode", "local/verve-validator")
        self.spec = BenchSpec(
            name="verve",
            runs_root=self.harness_root / "runs",
            install_mode="workspace_agents_md",
            prompts=BenchPrompts(
                work="build and verify the multi-tenant VERVE employability web platform using Stitch MCP for UI",
                domain_word="module",
                deliverable_word="verification_report",
            ),
            channels={"proposer": channel, "selector": channel},
        )

    def tasks(self, split: str = "all") -> list[str]:
        return ["verve-harness-validation"]

    def domain_of(self, task_id: str) -> str:
        return "verve_platform"

    def task_prompt(self, task_id: str) -> str:
        return (
            "Validate the VERVE c1..c8 harness tree against OPENCODE_SURFACE and verify "
            "the Stitch-only frontend and deterministic core constraints."
        )

    def task_files(self, task_id: str) -> Path | None:
        return self.root / "tools"

    def base_harness(self) -> Path:
        return self.harness_root / "base"

    def validate_tree(self, harness: tree.Tree) -> None:
        if "skills/verve_stitch_frontend/SKILL.md" not in harness:
            raise ValueError("VERVE harness requires skills/verve_stitch_frontend/SKILL.md")
        if "skills/verve_deterministic_core/SKILL.md" not in harness:
            raise ValueError("VERVE harness requires skills/verve_deterministic_core/SKILL.md")
        if "scripts/validate_verve_build.py" not in harness:
            raise ValueError("VERVE harness requires scripts/validate_verve_build.py")

    def execute(
        self, task_id: str, harness_dir: Path | None, run_id: str, *, timeout: int | None = None
    ) -> Path:
        run_dir = self.harness_root / "executions" / run_id
        run_dir.mkdir(parents=True, exist_ok=True)
        active = harness_dir or self.base_harness()
        loaded = tree.read_tree(self.substrate.surface(), active)
        tree.validate(self.substrate.surface(), loaded)
        self.validate_tree(loaded)
        report = {
            "task_id": task_id,
            "surface": self.substrate.surface().name,
            "components": sorted(loaded.keys()),
            "skills": tree.skill_names(self.substrate.surface(), loaded),
            "status": "VALIDATED",
        }
        (run_dir / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        (run_dir / "trajectory.md").write_text(
            "[ACTION] Validate VERVE c1..c8 harness tree via harness2.core.tree\n"
            f"[OBSERVATION] Validated {len(loaded)} components and skills: {', '.join(report['skills'])}\n",
            encoding="utf-8",
        )
        return run_dir

    def delivered(self, run_dir: Path) -> bool:
        return (run_dir / "report.json").is_file()

    def trajectory(self, run_dir: Path, *, obs_trunc: int) -> str:
        return (run_dir / "trajectory.md").read_text(encoding="utf-8")[:obs_trunc]

    def deliverable_text(self, run_dir: Path) -> str:
        return (run_dir / "report.json").read_text(encoding="utf-8")

    def deliverable_files(self, run_dir: Path) -> dict[str, str]:
        return {"report.json": self.deliverable_text(run_dir)}


class VerveLocalProposer(Proposer):
    """Deterministic proposer for verifying the VERVE harness connection locally."""

    def call(self, mission, context_dir, label, **kwargs) -> Reply:
        context = Path(context_dir)
        if label.startswith("select."):
            chosen = sorted((context / "candidates").glob("*.md"))[0].stem
            text = f"<why>All VERVE harness invariants passed.</why>\n```choice\n{chosen}\n```"
            return Reply(label=label, text=text, ok=True, attempts=1, workspace=None)
        if label.startswith("experience."):
            return Reply(label=label, text="NO_ENTRY", ok=True, attempts=1, workspace=None)
        return Reply(
            label=label,
            text="<notes>KEEP_BASE: VERVE base harness tree passes all OPENCODE_SURFACE checks.</notes>",
            ok=True,
            attempts=1,
            workspace=context / "harness",
        )


def verify_and_connect() -> dict:
    adapter = VerveBuildAdapter()
    loaded = tree.read_tree(OPENCODE_SURFACE, adapter.base_harness())
    tree.validate(OPENCODE_SURFACE, loaded)
    adapter.validate_tree(loaded)
    prop = VerveLocalProposer(adapter.spec.channels["proposer"])
    return schedule.run_domain(
        "verve_platform",
        adapter.tasks(),
        1,
        adapter=adapter,
        prop=prop,
        runs_root=adapter.spec.runs_root,
        library_root=adapter.harness_root / "library",
    )


if __name__ == "__main__":
    summary = verify_and_connect()
    print(json.dumps(summary, indent=2, default=str))
