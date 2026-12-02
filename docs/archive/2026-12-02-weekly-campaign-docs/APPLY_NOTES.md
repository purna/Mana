# Apply these documentation updates to purna/Mana

1. Replace `docs/SOURCE_OF_TRUTH.md` with the supplied file.
2. Add `docs/IMPLEMENTATION_PLAN.md`.
3. Append the contents of `v3/FEATURES.md.addendum` to the end of the existing `v3/FEATURES.md` (do not replace the existing tracker).
4. Replace `v3/README.md`, `v3/IMPROVEMENTS.md` and the repository-root `README.md` with the supplied versions.
5. These are documentation/design changes only. They do not implement the weekly simulation in code. Keep new feature rows marked Planned until implemented and tested.
6. Do not replace the current Three.js/WebGL world with the old tilemap renderer. Keep camp placement, workforce management and Moses play as connected interfaces. Military Muster remains separate from civilian work assignment.
