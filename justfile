# app — orchestrator.
# Keep targets in sync with .github/workflows/ci.yml and AGENTS.md Commands:
# a change to one lands with the other two in the same commit.
set shell := ["bash", "-cu"]

# One-time bootstrap. Nothing to install yet (repo is scaffold-only, 2026-11-23).
# When package.json lands, rewrite to the package manager's frozen install.
setup:
    @echo "setup: nothing to install yet (scaffold-only repo, 2026-11-23)"

# Run the app in dev mode. NOT WIRED: fails loudly until first code lands.
dev:
    @echo "dev: no app to run yet — land package.json in the first epic, then rewrite this target" >&2; exit 1

# Start backing services. NOT APPLICABLE yet.
up:
    @echo "up: no backing services yet — rewrite when infra lands" >&2; exit 1

# ALL gates, every stack. Same steps and order as CI. Nonzero on first failure.
# Today's only gate: scaffold presence. Add lint/typecheck/test when code lands.
spec:
    @set -euo pipefail; \
    echo "== gate: scaffold-present =="; \
    for f in AGENTS.md \
             docs/agents/workflow.md \
             docs/agents/issue-tracker.md \
             docs/agents/triage-labels.md \
             docs/agents/domain.md \
             .scratch/phase-1/roadmap.md; do \
        if [ ! -f "$f" ]; then echo "MISSING: $f"; exit 1; fi; \
    done; \
    echo "spec: green (gate today: scaffold presence only)"
