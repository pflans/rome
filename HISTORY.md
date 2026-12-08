# History

## 2026-12-08: Milestone 1, campaign map

- Built the plan in `docs/superpowers/plans/2026-12-08-milestone-1-map.md`, all 8 tasks, executed inline (the user chose inline execution). pnpm monorepo: `packages/sim` (pure TypeScript rules), `packages/client` (PixiJS map plus React HUD), map content in `data/`.
- Sim: axial hex math, map parsing with provinces assigned by multi-source BFS, seasons (spring 270 BC start), A* movement with terrain, road and winter costs, per-step fog of war, save/load. 52 sim tests and 7 client tests.
- Map is 54×72 hexes of about 18 km, not the planned ~70×50: Italy plus Tunisia is taller than it is wide. Terrain was generated once from rough coastline polygons by a throwaway script, and the data files are now the source of truth. The Strait of Messina is kept open, so Sicily and Carthage can't be reached by land.
- Messana counts as Carthaginian, following the plan's grouping. The rebels faction holds no settlements yet.
- Checked by hand in headless Chrome over the DevTools protocol, because the browser extension wasn't connected. Covered: selecting, path preview, unreachable sea, marching on the Via Appia, season cycle, save, reload and load, a corrupt save, and the pan and zoom limits.
- The final review was a self-review. It found that a save that is valid JSON but has the wrong shape got through. Fixed, with a test.
- Open: the spec `docs/superpowers/specs/2026-12-08-campaign-design.md` was never in the repo. Rulings were made against the plan alone.
