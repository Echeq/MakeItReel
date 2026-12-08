# Open-source map

One page for a new contributor: what each OSS file is for and in what order to
read it. The project is MIT-licensed; renders are published outside the repo.

## Read in this order

1. [README.md](../README.md) — what MakeItReel is, the packs and their honest
   status, install and the 13-check gate. `/stickman2D3D` and `/stickman2D`
   are complete; `/breakdown` is usable with conditions (generic objects only,
   no brands or logos); every other pack is in development.
2. [CONTRIBUTING.md](../CONTRIBUTING.md) — setup, the gate rule, how to add a
   pack, the asset policy and the commit style.
3. [THIRD-PARTY.md](../THIRD-PARTY.md) — runtime licences (including Remotion's
   two-tier terms) and the replicated-style provenance.
4. [docs/PUBLISHING.md](PUBLISHING.md) and [docs/DEMOS.md](DEMOS.md) — what is
   tracked or ignored, how to rebuild the local envs, where renders live.

## File map

| File | What it is | When you need it |
| --- | --- | --- |
| [LICENSE](../LICENSE) | MIT, copyright 2026 MakeItReel contributors | Redistribution, forks |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Rules for a mergeable change | Before your first PR |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Contributor Covenant 2.1, short form | Before participating |
| [SECURITY.md](../SECURITY.md) | Private reporting, scope, no-secrets rule | When you find a vulnerability |
| [CHANGELOG.md](../CHANGELOG.md) | Keep a Changelog, starting at 0.1.0 | Checking a release |
| [THIRD-PARTY.md](../THIRD-PARTY.md) | Dependency licences and style provenance | Shipping a fork or product |
| [.github/PULL_REQUEST_TEMPLATE.md](../.github/PULL_REQUEST_TEMPLATE.md) | Checklist every PR fills in | Opening a PR |
| [.github/ISSUE_TEMPLATE/](../.github/ISSUE_TEMPLATE/) | Bug and feature issue forms | Reporting or proposing |

## The three rules people miss

- A change that breaks the shared engine or the pack gate is not merged, even
  if the stills look right.
- Assets are CC0 only, and no video is committed.
- Every artifact is written in English.

Questions go to a GitHub Discussion or an issue; conduct reports go to the Code
of Conduct address; vulnerabilities go through a private advisory.
