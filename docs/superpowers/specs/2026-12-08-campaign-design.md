# Imperial campaign game — design

*2026-12-08 · status: draft for Pat's approval*

Marked **[Pat]** = decided by Pat. Marked **[call]** = proposed by Claude, open to correction. Everything else follows from those.

---

## 1. Intent

A grand-strategy game in the vein of Rome: Total War. The feeling to capture **[Pat]**: running a large empire and making the big strategic calls — which cities to target, exploring the map, sending armies across long distances. The player is an emperor first, a general second.

Why build it: Pat doesn't know yet whether this is a learning project or something to ship **[Pat]**. So the first goal is to find out whether the campaign is fun, cheaply, without closing doors.

## 2. Goals, non-goals, anti-goals

**Goals**
- A playable turn-based campaign on a simplified historical Mediterranean where distance is the core strategic problem.
- Cities and roads that visibly grow on the map over a campaign.
- One real rival (Carthage) that plays the same game the player does.
- Game rules cleanly separated from rendering, so the look or the battle system can be replaced later.

**Non-goals (for now)**
- Real-time battles **[Pat]** — battles auto-resolve. Possible later as a separate module.
- Naval warfare / fleets **[call]**.
- Multiplayer, mobile, modding tools.
- Historical accuracy beyond flavor.

**Anti-goals** (would make it a failure even if it works)
- Choosing a target is trivially "attack the nearest city." Every target should involve a trade-off (value vs. distance vs. unrest vs. defense).
- A large empire that plays itself — late game should still be about decisions, not clicking "end turn."
- Spreadsheet-only: if growth and roads aren't visible on the map, a core reason for the game is missing.

## 3. Constraints

- Solo developer working evenings, using Claude Code heavily.
- 2D art only; art must be producible by one person (or commissioned cheaply) **[Pat: style A]**.
- Desktop browser, mouse and keyboard **[call]**.

## 4. Approaches

### 4.1 Technology **[Pat: option 1]**
| Option | Trade-off |
|---|---|
| **TypeScript in the browser — PixiJS map, React UI** (chosen) | Uses Pat's existing skills; grand strategy is UI-heavy and the web is best at UI; fastest iteration; pure-TS rules are easy to test. Weakest path to real-time 3D battles later. |
| Godot 4 | Real engine, natural home for future battles; but learning an engine while designing the game, and clunkier for menu-heavy screens. |
| Unity | Best for huge real-time battles; heavy and slow to iterate, optimized for the part we've deferred. |

Rejected: Unreal (built for 3D action, far too heavy), custom engine (a project of its own).

### 4.2 Map look **[Pat: A — painted parchment]**
Alternatives shown: flat political/province map (most legible, least atmosphere) and tilted 3D terrain (closest to Rome, 3–5× the art and engine work).

### 4.3 Opponents **[Pat: option 2 — one real rival + passive world]**
Alternatives: full AI rivals from the start (most AI work before anything is playable), hotseat (no AI, needs two humans).

### 4.4 Map setting **[Pat: simplified historical Mediterranean]**
Alternatives: hand-made fictional map, procedurally generated map. Map is stored as data so either can be added later.

## 5. Design

### 5.1 Architecture **[call]**
```
/packages/sim     pure TypeScript game rules. No DOM, no rendering.
                  State is plain serializable data; commands in, new state out.
                  Deterministic with a seeded RNG → replays, tests, save = JSON.
/packages/client  PixiJS map renderer + React UI panels. Reads state, sends commands.
/data             map, provinces, cultures, units, buildings, traits — JSON.
```
- Vite + Vitest; tests live mostly in `sim`.
- Battle resolution sits behind one interface (`resolveBattle(input) → result`) so a real-time battle module could replace it later.
- Desktop packaging (Tauri) only if/when shipping.

### 5.2 Map and time **[call]**
- ~40–50 settlements grouped into provinces, Iberia to Asia Minor, North Africa included.
- The parchment art is a background image. Underneath it is a hidden **hex grid** for movement, fog and province ownership; provinces are regions of hexes; roads are paths of hexes between settlements **[call]**.
- **Movement is free across the map, but cheaper along roads [Pat].** Armies can go anywhere passable; roads lower the movement cost of the hexes they cross.
- **Four turns per year, one per season [Pat].** Seasons matter **[call]**: winter cuts movement and the food available from foraging; autumn (harvest) has the most food to forage; spring and summer are the campaigning seasons.
- **Fog of war, three states:** *unexplored* (blank or sketchy parchment, "here be dragons"), *explored* (terrain known, enemy info shown as last-seen), *in sight* (live). Armies and scouts reveal hexes.

### 5.3 Cities
- Each settlement has: population, growth rate, culture mix, public order, tax income, trade income, buildings, garrison.
- **Growth tiers:** village → town → city → large city → metropolis, by population thresholds. Each tier unlocks building slots and has its own, larger map icon (walls, harbor, forum appear as buildings are built) **[call]**.
- **Recruitment costs people [Pat].** Every unit has a population cost drawn from the city that recruits it. A city can't recruit units that would drop it below its tier's minimum population. Bigger cities → more and better units. Disbanding an army near a friendly city returns part of the population **[call]**.

### 5.4 Roads **[Pat: visible upgrade]**
- A road tier per route: none → dirt → paved → highway. Drawn as dashed → solid → heavy double-ruled ink.
- Each tier increases army movement along it and the trade value of the cities it connects **[call]**.
- Roads are built per province and cost money and a few turns.

### 5.5 Armies, distance, supply
- An army is up to N units led by a general (a family member or a hired captain) **[call]**.
- Movement points per turn; terrain costs; roads reduce cost (5.2).

**Supply [Pat]** — this is what makes long campaigns a real decision.
- Every army has a **baggage train** holding a limited stock of supplies.
- Each turn the army eats supplies. It **only starts losing men once the baggage train is empty**.
- Inside its own territory, or on a road connected to its network, an army refills the baggage train **[call: how fast, and whether refilling costs money]**.
- **Foraging and requisition [Pat]:** an army can give up its turn (no movement) to take supplies from the surrounding area.
  - Each hex holds a local food stock, set by terrain, the season, and how populated the area is **[call]**.
  - Foraging takes from the hexes around the army and leaves them **depleted**: foraging there again yields less until the stock regrows over the following seasons **[call: regrowth rate]**.
  - Foraging **hurts the population** of nearby settlements: their population falls and growth slows, and — if they're your own or a city you plan to take — public order drops **[call: the unrest effect]**.
  - The result: an army that lives off the land can keep going, but it leaves a scar on the map, and retreating through land it already stripped is dangerous.
- Bigger baggage trains slow the army down **[call]**, so carrying more supplies is itself a trade-off.

### 5.6 Unrest and cultural friction **[Pat]**
Public order in each city = base
− culture difference between the population and the owner
− distance from the capital
− overcrowding
+ garrison size
+ governor traits
+ buildings (temples, arenas).

Below thresholds: income loss → riots → revolt (the city becomes rebel-held). Culture slowly shifts toward the owner over time and through buildings **[call]**.

### 5.7 Trade **[Pat]**
- Settlements connected by roads (or both coastal with ports) form trade routes; route value depends on both cities' size and resources and on road tier **[call]**.
- **Blockade:** an enemy army standing on a route, or besieging either end, cuts that route's income for as long as it stays.

### 5.8 Families and characters **[Pat]**
- The ruling family is a tree: characters are born, age, marry (automatic, simplified), adopt, and die. An heir is designated.
- Characters have four stats **[call]**: command, management, influence, loyalty.
- **Traits** are gained from what characters do: winning or losing battles, governing a city well or badly, sitting in a luxurious city for too long, fighting far from home. Traits change stats and can chain (e.g., "Drinker" → "Drunkard").
- A general who is far from home with low loyalty can rebel — tying family politics to distance.

### 5.9 Battles (auto-resolve) **[Pat: hold real-time]**
- The player picks a pre-battle stance: attack, hold, or withdraw **[call]**.
- The battle runs as a short simulation in rounds. Each unit has strength, defense, charge, missile, morale, speed, and flags such as *causes fear*.
- **Morale and routing [Pat]:** morale drops from casualties, being outnumbered or flanked (cavalry and numerical superiority), and fearsome units (elephants, chariots, berserkers). Units break and rout; routing units take extra losses and can spread panic to neighbors.
- Result: a battle report screen showing casualties, routed units, and traits gained.

### 5.10 Units **[Pat: unique units with their own strengths, weaknesses and special abilities]**
- Each culture has its own roster; no two factions field the same army **[call]**.
- **Strengths and weaknesses** come from stats plus matchups **[call]**: spears beat cavalry charges, cavalry runs down archers and flanks, archers wear down slow heavy infantry, heavy infantry grinds through light troops. Auto-resolve pairs units each round, so matchups decide outcomes rather than raw totals.
- **Special abilities** are rules attached to a unit **[call: initial set]**, e.g.:
  - *Testudo* (Roman legionaries): nearly immune to missiles, but slower and weaker in melee while in it.
  - *Phalanx* (Greek hoplites, pikemen): devastating from the front, vulnerable if flanked.
  - *Warcry* (Gallic warbands): big attack bonus in the first round, then tires.
  - *Causes fear* (war elephants, chariots): lowers nearby enemy morale; elephants can *run amok* and hurt their own side.
  - *Fire arrows*, *skirmish* (pulls back from melee), *hidden in forest*.
- In data, an ability is a named modifier with conditions (round, enemy type, terrain, being flanked) so new ones can be added without code changes where possible **[call]**.
- Abilities are reported in the battle report ("The phalanx held the center; Gallic cavalry broke through on the left") so they read as story, not just numbers **[call]**.

### 5.11 Opponents **[Pat: option 2]**
- **Carthage** runs a full AI faction: chooses targets by value vs. distance vs. defense, recruits, builds roads, attacks, and responds to threats. Uses the same commands as the player.
- **Everyone else** (Greek cities, Gauls, Iberians, Egyptians…) is passive: cities defend themselves and occasionally raid neighbors, but don't expand. Any of them can be promoted to a full AI faction later.

### 5.12 Winning **[call]**
Hold Rome, take Carthage, and control 25 settlements. A sandbox mode keeps playing afterward.

## 6. Build order **[call]**
Each milestone ends with something playable.
1. **Map:** parchment background, hex grid, settlements, provinces, fog of war, moving one army, end turn, save/load.
2. **Cities and war:** population growth, tiers and icons, recruitment from population, auto-resolve battles with morale, capturing cities.
3. **Empire pressures:** unrest and culture, roads and their visible tiers, baggage trains, foraging and depleted land, trade routes and blockades.
4. **The rival:** Carthage's AI, plus passive factions' raids.
5. **Dynasty:** family tree, aging and death, traits, general loyalty and rebellion.

## 7. Left to the builder
- All balancing numbers (growth rates, thresholds, costs).
- Hex size and exact map extents.
- UI layout of city, army, and family screens.
- Placeholder art until real parchment art exists.

## 8. Open
- Whether this becomes something to ship — revisit after milestone 3.
