# Milestone 2 — cities and war: design

*2026-12-08 · status: draft for Pat's approval · parent: `2026-12-08-campaign-design.md` §5.3, §5.9, §5.10, §6 milestone 2*

**[Pat]** = decided by Pat. **[call]** = proposed by Claude, open to correction.

## 1. Intent

Milestone 1 gave a map you can walk around. This milestone makes it a game: cities grow, Rome spends people and money to raise armies, and armies fight and take cities. Pat will judge it by three things **[Pat: "all 3"]**: battles feel right, choosing which city to hit next is a real decision, and watching Rome grow is satisfying.

## 2. Goals, non-goals, anti-goals

**Goals**
- Rome starts small and conquers Italy, city by city, through a loop that is fun on its own: grow, recruit, march, fight, capture.
- Battles whose outcomes come from unit matchups, positions and morale, and that report themselves as a story.
- Cities that visibly change size on the map.
- A way to tune battle balance without playing by hand (a command-line battle tester).

**Non-goals**
- Enemy field armies, raids, and Carthage's AI (milestone 4). Independents only defend.
- Unrest, culture, roads building, supply, foraging, trade (milestone 3). Buildings beyond the walls and tier icon.
- Generals and families (milestone 5). Armies have plain names.
- Sicily, Carthage and any naval travel. The straits crossing is a later milestone.
- Multi-turn sieges. An assault is one battle against the garrison.

**Anti-goals**
- Choosing a target is trivially "hit the nearest city". Cities must differ in value (size, culture, walls, garrison) and distance.
- Armies snowball with no cost. Upkeep must bite.
- The report is just numbers. Events must read as story.

**Known gap:** with no enemy armies, nothing threatens Rome in this milestone except an empty treasury. Milestone 4 closes it. Not fixing here.

## 3. Constraints

- Everything in the parent spec §3 and §5.1 stands: `sim` stays pure and deterministic, state is plain JSON, commands in and new state out, no DOM in `sim`.
- No `Math.random()` or `Date` in `sim`; battles use a seeded generator whose state lives in `GameState`.
- The save format changes, so `version` becomes 2. Version-1 saves are rejected with the existing "unsupported version" error **[call]**.
- Placeholder art only: city icons are drawn with Pixi shapes.

## 4. Approaches

**Battle simulation [Pat: option 1, battle lines]**

| Option | Trade-off |
|---|---|
| **Battle lines** (chosen) | Each side deploys left wing, centre, right wing and a reserve. Each round units fight what faces them; a winning wing flanks the enemy centre. Gives flanking, neighbour panic and a readable story. More rules than the others. |
| Melee with no positions | Simple, but flanking and neighbour panic become meaningless and the report is a list of numbers. |
| Single strength formula | Cheapest. No matchups, no story. Fails the point of the milestone. |

**Split [call]:** two plans, each ending playable. **2a** cities and economy (new Italy, growth and tiers, treasury and upkeep, recruiting, city panel, army panel). **2b** war (units and abilities, battle simulation, tester, stance and report screens, capturing cities). 2a is playable as a builder; 2b makes it a game.

## 5. Design

### 5.1 The new Italy **[call]**
Data only. `settlements.json` and the scenario change; the map terrain mostly stays.
- **Rome:** Roma plus 3 Latin towns (new settlements near Roma), all `romans`.
- **Etruscans** (`etruscans`, culture `etruscan`): Arretium plus 2 new towns north of Roma.
- **Italic tribes** (`samnites`, culture `italic`): Capua plus 2–3 new hill towns inland.
- **Greek cities** (`greek_cities`): Neapolis, Tarentum, Rhegium.
- **Gauls** (`gauls`, culture `gallic`): 2–3 new towns in the Po valley; Ariminum on the border.
- **Messapians** (`messapians`, culture `italic`): Brundisium.
- Sicily and Carthage settlements stay on the map, unreachable.
- Total about 22–25 settlements in Italy. Exact coordinates, names and populations are the builder's.
- All non-Roman Italian factions are passive: `isPlayer: false`, no AI.

### 5.2 Cities **[call unless marked]**
- Tiers by population: village, town, city, large city, metropolis. Thresholds are the builder's; starting suggestion 0 / 2,000 / 6,000 / 12,000 / 20,000. A tier's lower bound is the city's minimum population for recruiting.
- Population grows each season by a rate that depends on season (faster spring and summer, slowest winter) and on how close the city is to the next tier's ceiling. It never shrinks except by recruiting or war.
- **Icons:** each tier has its own icon, larger with each step; tiers from town up have a wall ring, drawn bolder at higher tiers. Icon changes on tier-up.
- **Garrison:** each city holds units. Independent cities start with a garrison scaled to their tier and culture. Rome's garrison is whatever Rome recruited there.
- **Capture:** the city changes owner, keeps about 85% of its population (tier recomputed), garrison destroyed, walls kept. Cities of another culture can be recruited from, but only with the owner's own culture's units.

### 5.3 Treasury and recruitment **[Pat: population plus money]**
- One treasury for Rome. Starting amount, income and costs are the builder's tuning; suggestion: start 3,000 denarii.
- **Income:** each season, each Roman city pays tax proportional to population; autumn pays more.
- **Upkeep:** each season, each unit costs gold. If the treasury would go negative, units desert (about 10% of the men of each unit per season it stays negative) until it is positive.
- **Recruiting:** in a Roman city, spend gold and population to add a unit to an army standing there (or form a new one). Cost per unit is defined in unit data. A city cannot recruit if its population would fall below its tier's minimum. Higher-tier units need a minimum city tier.
- An army holds up to 8 units **[call]**.
- **Disbanding** near a friendly city returns half the men to its population **[call, per parent spec §5.3]**.

### 5.4 Units **[Pat: unique rosters; call for the details]**
- Rosters: Romans about 4 unit types; Italic, Greek, Gallic and Etruscan about 3 each.
- Stats: men, strength, defense, charge, missile, morale, speed, flags (e.g. `causesFear`). Costs: gold, men, upkeep, minimum city tier.
- Matchups (spec §5.10): spears beat cavalry charges, cavalry runs down archers and flanks, archers wear down slow heavy infantry, heavy infantry grinds light troops.
- Abilities are data: a named modifier with conditions (round, enemy type, terrain, flanked). Initial set: *testudo* (Roman legionaries), *phalanx* (Greek hoplites), *warcry* (Gallic warbands), and one hill-themed ability for Italic troops. More are possible without code where the condition language allows.
- Exact stats, costs and unit names are the builder's; Claude's job is to make the matchups produce interesting battles, and to check that with the tester.

### 5.5 Battles **[Pat: lines; call for the rules]**
- **Inputs:** two armies (a city garrison counts as an army, with a wall defense bonus by tier), the player's stance, terrain at the battle hex, seeded generator.
- **Deployment:** each side sorts its units into left wing, centre, right wing and reserve by role (cavalry on wings, heavy infantry in the centre, missile troops behind the centre, the rest as the reserve). Builder defines the sort.
- **Rounds:** each round, units in a slot fight the opposing slot: damage from strength, matchup modifiers, charge in the first rounds, missiles at range, abilities. Units lose men.
- **Morale:** drops from casualties, being outnumbered, being flanked, and enemy `causesFear`. A unit that breaks routs: it takes extra losses and lowers morale of its neighbours in the line.
- **Flanking:** when a wing has no unit opposite it, or beats it, its survivors attack the adjacent centre from the side, with a morale and damage penalty on the target.
- **End:** one side has no fighting units (broken or dead), or after 12 rounds the defender holds.
- **Stance** (before the battle, for the player as attacker): *attack* (+first-round bonus, higher casualties both sides), *hold* (lower casualties both sides, no bonus, cap of rounds is the same), *withdraw* (abort, nothing lost, the army stays on its hex).
- **Aftermath:** survivors stay with their army; the loser's army, if any, retreats one hex toward where it came from; routed survivors return at half strength.
- **Report:** casualties per unit, which units routed, the abilities that mattered, and a few lines of text built from battle events ("Gallic cavalry broke through on the left"). Shown on a report screen.
- **Deterministic:** same inputs and seed give the same result. `GameState` holds the generator state; each battle advances it.
- **Interface:** `resolveBattle(input) → result` as in the parent spec §5.1, so a real-time module could replace it.

### 5.6 Battle tester **[call]**
A command-line tool in `packages/sim` that takes two armies (from unit ids and counts), a number of runs, and a base seed, and prints win rates, average casualties, and how often each ability triggered. Used while tuning units. Not part of the game build.

### 5.7 Taking a city **[call]**
Ordering an army onto an enemy city's hex is an assault. The move stops at the hex next to it; then the player is asked for a stance and the battle resolves. If the attacker wins, the army enters the city, the city is captured, and movement ends. If it loses or withdraws, the army stays on its hex.

### 5.8 Client **[call]**
- **HUD:** adds the treasury and this season's net income.
- **City panel:** click a settlement you can see. Shows name, culture, owner, population and tier, garrison, tax, and (if yours) a recruit list with costs and greyed-out reasons.
- **Army panel:** click an army. Shows its units and their men, with disband.
- **Stance dialog:** when ordering an assault. Shows both sides' rough strength (visible only if the player can see the garrison; otherwise "unknown").
- **Battle report screen** as in 5.5.
- **City icons** per tier as in 5.2.
- UI copy is sentence case, as in Milestone 1.

## 6. Left to the builder
- Every number: tier thresholds, growth, tax, costs, upkeep, unit stats, ability values, the deployment sort, wall bonuses, garrison sizes, number of rounds.
- Names and coordinates of the new settlements and unit names.
- Panel layout and how icons are drawn.
- Whether the battle tester reads a file or takes flags.

## 7. Open
- Is the player ever at risk before milestone 4? Not addressed here; see the known gap in §2.
- Whether captured cities need a garrison in this milestone to be kept; today nothing can retake them.
