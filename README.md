# Company internal management app: docs pack (Node + React + PostgreSQL)

Docs for building the app with an AI agent (opencode, Copilot, etc.) or by hand. Each module has its own small file, so nobody has to read everything every time.

**Stack:** TypeScript, Node 22, Express 5, React + Vite, PostgreSQL 16, Drizzle ORM, Zod, pnpm monorepo.

## Start
```bash
# prerequisites: Node 22 LTS, pnpm, PostgreSQL 16 (or Docker), git, gh
gh repo create company-app --private --clone && cd company-app
# copy AGENTS.md, DECISIONS.md, .github/ and docs/ from this pack into the repo root
git add . && git commit -m "docs: add build docs"
opencode
```

## Prompt template (paste one per module)
> Read AGENTS.md and docs/00-core-rules.md, then only the docs AGENTS.md lists for **M1**. Build only M1. Ask me if anything is unclear. Stop when M1's "Done when" checks pass and summarize.

Replace M1 with M0, M2, M3... in order. Review and merge each branch before the next module.

## Contents
- `AGENTS.md`: rules and the "which docs to read" table
- `DECISIONS.md`: decision log (stack choices already recorded)
- `docs/00-core-rules.md`: scope, money, dates, architecture rules, definition of done
- `docs/01-stack-setup.md`: packages, monorepo layout, env, security, hosting
- `docs/ref/`: shared references (data-model, api-conventions, permissions, GST maths, numbering, PDF/email/Excel, design system, open questions)
- `docs/modules/`: M0 to M6, one file each (data, API, UI, rules, done-when)
