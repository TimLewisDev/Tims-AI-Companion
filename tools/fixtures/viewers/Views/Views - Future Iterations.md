# How settings are saved: Future Iterations

Work that came up during planning and was deliberately left out. It goes with
[[Views - Tech Plan]].

## 1. Import settings from an older version

- **Description:** Read an older version's settings file and carry its values over.
- **Rationale:** People who update keep what they chose.
- **Expected benefits:** No setting is lost on an update.
- **Risks/tradeoffs:** The older file has no version field, so its shape has to be guessed.
- **Estimated impact:** Small: one reader and its tests.
- **Why excluded:** S1

## 2. Sync settings between machines

- **Description:** Keep the settings file the same on every machine the person uses.
- **Rationale:** Asked for once, by one person.
- **Expected benefits:** One set of choices everywhere.
- **Risks/tradeoffs:** Needs somewhere to keep the file, and a rule for two changes at once.
- **Estimated impact:** Large.
- **Why excluded:** S2, P3
