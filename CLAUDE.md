@AGENTS.md

# Studio

The goal is a polished iOS and Android app for Israeli whist that does two things well: keep score when friends play with real cards, and play online. It is for players everywhere, in English. "Israeli whist" is only the name of the rules. One person owns it, and approves every step.

## How work runs

The main session is the orchestrator. If you were started as one of the agents below, skip this section and do only the task you were given.

1. **Phase gates.** Work on one phase at a time. Each ends with a short summary and the owner's approval. Approval of one phase doesn't cover the next.
2. **Spec before code.** Anything that changes rules, saved data, security, money or a main screen starts with a spec in `docs/`, marked `Status: Approved` by the owner. Small fixes only need an issue.
3. **Small steps.** One task, one issue, one PR, as in `CONTRIBUTING.md`. The owner merges and deploys.
4. **Use an agent when it helps:** wide research, or a part that can be done apart from the rest. Do small things yourself. Give an agent the question, the files to read, where to write, and what done looks like.
5. **Check what comes back.** Look at the file, the diff or the source before you repeat a claim to the owner.

| Agent | Owns | Writes to |
| --- | --- | --- |
| `market-researcher` | Competitors, players, prices | `market/` in `whist-plans` |
| `product-architect` | Specs: rules, data, screens, technical choices | `docs/02-product`, `docs/03-architecture` |
| `engineer` | Code and tests for an approved spec | The code |
| `ai-voice-lead` | Computer players, and later voice scoring | `docs/03-architecture` |
| `gtm-monetization` | Ads, purchases, store listings, launch | `docs/04-gtm`, `launch/` in `whist-plans` |

## Evidence

Mark a claim in `docs/` as **Checked** (with a link or a file), **Estimate** (with how it was made) or **Assumption**. A number without one of these can't be used for a decision.

This repo is public. Business plans (rivals, income, prices, launch) go in the owner's private `whist-plans` repo, which is normally cloned next to this one. Before writing anything about real players, or a weakness in the live app, ask the owner where it belongs.
