---
paths:
  - "src/firebase/**"
  - "src/services/**"
  - "functions/**"
  - "mock/**"
  - "firebase*.json"
---

# Firebase

- `docs/DATA_MODEL.md` says what is saved where. Update it in the same PR as the data.
- `mock/database.rules.json` is a copy of the published rules. The owner publishes changes in the Firebase console, so a PR that needs new rules says so under "After the deploy".
- Test a rule both ways: what must be allowed, and what must be refused.
- Listen to the smallest path that is enough, and stop listening when the screen closes. Players pay for downloads with battery, and the owner with money.
- Never read a whole list that grows with the number of players. Use a query with a limit.
- When two players can change the same value at once, use a transaction, or one update for all the paths.
- Existing leagues don't change shape by themselves. Read old data safely, and agree any migration with the owner first.
