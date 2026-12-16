# History

## 2026-12-16: Battle system prototypes

- Brainstorming a hand-played battle system. Nothing is decided and no design doc is approved.
- User decisions so far: try several ideas before choosing, aiming for the most fun that keeps tactical depth; camp followers are cards, not units on the field.
- Built eight throwaway prototypes (lanes, spire, ranks, three fronts, chessboard, command dice, autobattler, delayed orders). See `spikes/battle-cards/README.md`.
- Open: the user has not yet compared them. Balance was tuned against simple bots only.

## 2026-12-10: Milestone 3b, sieges

- Pat's changes to the 3b design: attacking a city offers Attack, Siege or Withdraw; Hold is removed everywhere (battles always use the former Attack bonuses); a besieged city is shown on the map. Plan: `docs/superpowers/plans/2026-12-10-milestone-3b-sieges.md` (5 tasks, inline).
- Sim: siege state on the city (`siege`, `siegeFood`, `wallDamage`, all optional, so saves stay version 4). A city's siege food is half the food on and around it plus 1 per 500 people; it eats 1 per 1,000 people plus 1 per 100 garrison men a season. Once the food is gone the garrison loses 10% a season, and a starving city with its garrison under half strength surrenders. Walls lose a quarter point a season, plus half a point per sappers group. Progress stays on the city when a siege ends; food refills and walls repair slowly. Assaults face the damaged walls, and a starving garrison fights at 70% morale. Foraging or ravaging the ring shortens the city's food. Besieged cities don't grow or refill their garrison.
- Client: the attack dialog (Attack, Siege, Withdraw; for your own siege, progress with Attack and Lift siege), turn news in the HUD (starving, surrendered, lifted), the siege ring with tents, and "Besieging {city}" in the army panel. Checked by hand in headless Chromium: Legio I besieged Caere from next to Roma (so it kept refilling); Caere started starving on turn 4 and surrendered on turn 11; Save and Load kept the siege; Lift siege worked.
- Final review (fresh reviewer): two fixes. Disbanding the besieging army, losing it in an assault, or withdrawing now ends its siege at once; before, the siege lingered until end of turn and couldn't be lifted. The city panel of a besieged city shows the siege (seasons, food, wall damage), as the spec asked.
- Open: sieges are slow (Caere took 11 seasons with no sappers and no raiding first); all numbers are first guesses.

## 2026-12-10: Hosting in Portainer

- Added a Dockerfile (tests and typecheck run inside the build, then nginx serves the built client), `docker-compose.yml` for a Portainer Git repository stack with `pull_policy: build`, and GitHub Actions CI that tests and test-builds the image. Portainer polls `main` every 5 minutes and rebuilds on change; setup steps are in `docs/deploy.md`.
- Not verified here: this machine has no Docker, so the first real image build is the CI run on GitHub and the first Portainer deploy.

## 2026-12-10: Milestone 3a, supply and raiding

- Brainstormed with Pat: the game takes a 15th-century model of war (supply, raiding, sieges, rare decisive battles) while the setting stays Rome for now. Pat's reason: Rome: Total War already covers Rome, and the 15th century is less explored, with richer units. Switching setting later should be mostly data, so rules name effects, never Roman things. Design: `docs/superpowers/specs/2026-12-09-milestone-3-supply-sieges-design.md`, split into 3a supply and raiding (this plan), 3b sieges, 3c empire pressures.
- Pat's decisions: sieges run two clocks, food against walls; siege progress stays with the city; raiding weakens but never takes a city; a ravaged mark stays with a city after capture; camp followers are hired kinds; card or tactical battles come later, with the baggage train as a placeholder in battles; ravaged land shows smoke and foraged land a bare fruit tree. Parked in `docs/ideas.md`: a war chest carried in the baggage train.
- Built `docs/superpowers/plans/2026-12-10-milestone-3a-supply-raiding.md` (7 tasks, inline). Sim: food on every land hex (regrows a quarter of its cap a season, none in winter), baggage trains (20 food, an army eats 1 per 100 men a season, 10% of men starve per season when empty), automatic refill next to home at 5 gold a food within what the treasury can pay, Forage and Ravage orders, scars on stripped hexes, ravaged and foraged marks on cities, four camp follower kinds from `data/supply/supply.json`, surgeons after assaults, and the train passed into battles. Save format version 4.
- Client: food and followers in the army panel with Forage, Ravage and Dismiss; hiring and ravaged status in the city panel; HUD supply warnings; smoke and bare-tree icons. Checked by hand in headless Chromium: hired sutlers (capacity 30, movement 22), marched away, ate 8 a season, foraged back to full with bare trees on the map, starved after four more seasons (750 to 675 men); ravaged Etruscan land for loot with smoke on the map, and Caere showed "Ravaged: 4 more seasons"; Save and Load still work.
- Final review (fresh reviewer): three fixes. An army at home buys the food it is short of before eating, so a newly recruited army no longer loses 10% of its men in its own city on its first turn. Smiths no longer heal an army that starved that season. The army panel shows the food bought last season, and the treasury forecast now subtracts food the armies at home will buy.
- Open: all supply numbers are first guesses (Legio I lasts only 2 seasons away from home); the HUD stays quiet for armies next to their own city, even if the treasury can't pay for food.

## 2026-12-09: Milestone 2b, war

- Built `docs/superpowers/plans/2026-12-09-milestone-2b-war.md` (7 tasks, executed inline), from the Milestone 2 design. Milestone 2 is complete.
- User decision: Withdraw falls back away from the city with the movement left (the spec said the army stays put). Ideas parked for later in `docs/ideas.md`: card-game or tactical-hex battles, and a 15th-century setting.
- Sim: seeded generator in the state (save format version 3), units with class, stats and data-driven abilities (testudo, phalanx, warcry, hill fighters), `resolveBattle` with deployed lines, missiles then melee, flanking, morale, rout and panic, up to 12 rounds. Battle report with story lines. Assault and withdraw commands; moves stop next to enemy cities and never pass through them; winning captures the city at 85% population.
- Battle tester: `pnpm --filter sim battle --attacker … --defender …`, plus balance tests for the matchups and target choice.
- Tuning changed more than unit stats: kill rate cut from 4 to 1.25, wider damage rolls, random starting morale per unit, light infantry joins the centre, and garrisons got one more unit per tier. Without these, battles ended in one or two rounds and every matchup went 0% or 100%.
- Client: stance dialog, battle report screen, cities coloured by owner, path preview stops next to enemy cities. Checked by hand in headless Chromium: Legio I took Caere (5 rounds, report and capture shown, Roman recruits offered there), Withdraw fell back, Esc closed the dialog without moving, Enter did not end the turn during the dialog, Save and Load still work. Losing an assault and losing a whole army were checked only by sim tests.
- Final review (fresh reviewer): three fixes. The report no longer credits an ability when only its drawback applied (testudo's melee penalty used to print the testudo line in every battle). The HUD now says why an assault can't start (e.g. "No movement left"). Independent garrisons refill to full strength each season, so a city can't be worn down by assaulting it turn after turn, which the spec rules out as a multi-turn siege.
- Open: all numbers are first guesses tuned against six balance targets; nothing retakes captured cities yet (Milestone 4).

## 2026-12-08: Milestone 2a, cities and economy

- Built `docs/superpowers/plans/2026-12-08-milestone-2a-cities-economy.md` (7 tasks, executed inline), from the Milestone 2 design (`docs/superpowers/specs/2026-12-08-milestone-2-cities-war-design.md`). Milestone 2b (battles, capturing cities) is the next plan.
- User decisions: Rome starts small and conquers Italy; recruiting costs population plus money; battles will use deployed lines.
- Sim: five city tiers by population, seasonal growth toward a 30,000 cap, tax and upkeep, desertion when the treasury runs dry, recruit and disband commands, garrisons for independent cities. Save format is now version 2 (version-1 saves are rejected).
- Data: 25 settlements, 8 factions, a 16-unit roster across five cultures. Roma starts at 24,000 so the tier-minimum rule leaves room to recruit.
- Client: icons grow with tier (wall ring from town up), treasury line, city panel with recruit buttons, army panel with disband. Checked by hand in headless Chrome: recruit until gold runs out, disband returns half the men, a city out of sight reports "Out of sight".
- Open: all numbers (tax, costs, growth) are first guesses; units have no combat stats yet (2b).

## 2026-12-08: Milestone 1, campaign map

- Built the plan in `docs/superpowers/plans/2026-12-08-milestone-1-map.md`, all 8 tasks, executed inline (the user chose inline execution). pnpm monorepo: `packages/sim` (pure TypeScript rules), `packages/client` (PixiJS map plus React HUD), map content in `data/`.
- Sim: axial hex math, map parsing with provinces assigned by multi-source BFS, seasons (spring 270 BC start), A* movement with terrain, road and winter costs, per-step fog of war, save/load. 52 sim tests and 7 client tests.
- Map is 54×72 hexes of about 18 km, not the planned ~70×50: Italy plus Tunisia is taller than it is wide. Terrain was generated once from rough coastline polygons by a throwaway script, and the data files are now the source of truth. The Strait of Messina is kept open, so Sicily and Carthage can't be reached by land.
- Messana counts as Carthaginian, following the plan's grouping. The rebels faction holds no settlements yet.
- Checked by hand in headless Chrome over the DevTools protocol, because the browser extension wasn't connected. Covered: selecting, path preview, unreachable sea, marching on the Via Appia, season cycle, save, reload and load, a corrupt save, and the pan and zoom limits.
- The final review was a self-review. It found that a save that is valid JSON but has the wrong shape got through. Fixed, with a test.
- Open: the spec `docs/superpowers/specs/2026-12-08-campaign-design.md` was never in the repo. Rulings were made against the plan alone.
