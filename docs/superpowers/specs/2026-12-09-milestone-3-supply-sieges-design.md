# Milestone 3 — supply, raiding and sieges: design

*2026-12-09 · status: draft for Pat's approval · parent: `2026-12-08-campaign-design.md` §5.5, §6 milestone 3 · follows `2026-12-08-milestone-2-cities-war-design.md` · ideas: `docs/ideas.md`*

**[Pat]** = decided by Pat. **[call]** = proposed by Claude, open to correction.

## 1. Intent

Pat wants the game to use a 15th-century model of war instead of the Total War one. Rome: Total War already covers Rome; the 15th century is less explored and has richer units (knights, pike and shot, archers, crossbows, siege engines) **[Pat]**. In that model, commanders avoided pitched battles as all-or-nothing gambles. Wars were won by supply, raiding to wear down an enemy's economy, and sieges of strongpoints.

The setting stays Rome for now **[Pat: "C for now"]**. Switching to the 15th century later should be mostly data: unit names, factions, map, scenario **[Pat]**. So every rule in this milestone must be free of Roman names, and setting content lives in `/data`.

This milestone makes the campaign map the place where wars are fought: armies must be fed, can strip and burn land, and take cities by siege rather than only by assault.

## 2. Split

The original Milestone 3 ("empire pressures") plus the new model is too big for one plan. Three parts, each playable on its own, in this order **[call, Pat agreed to the order by continuing]**:

- **3a Supply and raiding:** food on the map, baggage trains, eating, foraging, ravaging, camp followers, the baggage train in battles.
- **3b Sieges:** siege state on a city, the food clock and the wall clock, surrender, assault after a siege.
- **3c Empire pressures:** unrest, culture, roads, trade, blockades (parent spec §5.4, §5.6, §5.7). Not designed here; it gets its own design later.

This document designs 3a and 3b. Each gets its own implementation plan.

## 3. Goals, non-goals, anti-goals

**Goals**
- Distance and food decide where armies can go and how long they can stay.
- Raiding is a real strategy: it weakens an enemy before a siege and drains its economy.
- Taking a city is usually a siege: a timing decision between two clocks (the city's food against its walls) while the besieger's own food runs down.
- Each army's camp followers make it fit a job (a siege army, a raiding army).

**Non-goals**
- Raiding never changes a city's owner **[Pat: "No"]**. Land falls only by siege or assault.
- Unrest, culture, trade, roads (3c). Ravaging and foraging will feed unrest in 3c; here they only touch food, tax and population.
- Enemy field armies, relief armies, battle risk for the player's armies (Milestone 4).
- A new battle system (card game or tactical hex) **[Pat: later]**. Battles stay auto-resolved behind `resolveBattle`.
- Surrounding a city with several armies. One army next to the city is enough to besiege it **[call]**.
- Switching the setting to the 15th century **[Pat: later]**.

**Anti-goals**
- Supply as bookkeeping. Food must create decisions (where to march, when to forage, how long a siege can last), not chores every turn.
- Sieges that are always "wait until it falls". Waiting must cost the besieger something real.
- Raiding as free money. It must ruin land the raider may later need.
- Rules that only make sense for Rome. Follower kinds, food yields and siege numbers live in data.

## 4. Constraints

- Everything in the parent spec §3 and §5.1 stands: `sim` stays pure and deterministic, state is plain JSON, commands in and new state out, no DOM, no `Math.random()` or `Date`.
- The save format changes; `version` becomes 4. Older saves are rejected with the existing error.
- Placeholder art only.
- UI copy is sentence case.

## 5. Approaches

**Where food lives [Pat: option 1]**

| Option | Trade-off |
|---|---|
| **Food per hex** (chosen) | Every land hex has a food stock. Foraging and ravaging strip the hexes around an army, which regrow over seasons; the siege food clock reads the ring around a city. Matches parent §5.5. Saves grow by tens of KB. |
| Food per province | Lighter, but coarse: foraging one corner drains the whole province, and "retreating through land you stripped" blurs. |
| Food per city radius | Ties siege food to the city, but open country between cities has no food, so armies away from towns can't forage. |

**Siege shape [Pat: option 3, both clocks]** — starving alone makes sieges a waiting game; siege works alone ignore supply. Both clocks running together make every siege a timing decision.

**Raiding [Pat: weakens only]** — the alternative, letting ravaged towns submit, would make raiding a path to conquest. Pat ruled it out.

**Camp followers [Pat: option 2, hired kinds]** — a single "tail size" number is simpler but gives no choice; followers that gather on their own are historical but uncontrollable.

## 6. Design — 3a Supply and raiding

### 6.1 Food on the map **[call unless marked]**
- Each land hex has `food` (current) and a cap set by terrain, raised near settlements (more people, more farms). Terrain yields are data.
- Each season, food regrows toward the cap; slowest in winter. A stripped hex takes several seasons to recover.
- The map can show depleted hexes as a tint.

### 6.2 Baggage train **[Pat: from parent §5.5; call for the details]**
- Every army has a baggage train: a food stock, a capacity, and its camp follower groups.
- Each turn the army eats food in proportion to its men. It only starts losing men once the train is empty **[Pat]**; then each unit loses a share of its men each turn.
- **Refilling:** at end of turn, an army on or next to one of its own cities refills its train automatically, buying food with gold **[call]**. It buys only what the treasury can pay for, so refilling never drives the treasury negative or triggers desertion. The city must not be under siege. The army panel shows what was bought.
- A bigger train slows the army: each follower group lowers movement **[Pat: "bigger baggage trains slow the army"]**.

### 6.3 Foraging **[Pat]**
- **Forage** order: the army gives up its turn (it can't have moved, and it can't move afterwards).
- It takes food from its own hex and the hexes next to it, up to the train's free space. Those hexes are depleted.
- Settlements next to foraged hexes lose some population and grow more slowly until the land recovers **[Pat]**. Their public-order effect waits for 3c.

### 6.4 Ravaging **[Pat: weakens only]**
- **Ravage** order: the army gives up its turn, like foraging. Only on land owned by another faction (by province).
- It strips food in a wider ring than foraging (two hexes) down to nothing, fills the train from it, and takes loot gold.
- Nearby settlements of the ravaged faction lose population at once, and are marked as ravaged for several seasons: they pay less tax and grow less until the mark runs out.
- **The damage stays with the city when it changes owner [Pat].** A city the player ravages and then captures pays reduced tax to the player until it recovers. This is what makes raiding a trade-off now, before enemy factions have economies (Milestone 4).
- A city whose surrounding land is ravaged also starts a siege with less food (see 7.2).
- Raiding never changes a city's owner **[Pat]**. In 3c, ravaged towns lose public order toward their owner **[call]**.

### 6.5 Camp followers **[Pat: hired kinds]**
- Hired with gold in a city the player owns, into an army standing there. Kinds are data; the initial set:
  - **Sutlers:** larger food capacity.
  - **Smiths:** units below full strength regain men each season.
  - **Sappers:** the siege wall clock runs faster.
  - **Surgeons:** fewer men lost after battles.
- Each group costs upkeep and lowers the army's movement.
- At most 4 groups per army; repeats are allowed, each extra group of a kind adds less **[call]**.
- Followers can be dismissed.

### 6.6 The baggage train in battles (placeholder) **[Pat: placeholder; call for the rule]**
- The battle input carries each side's train (followers and food). It does not fight.
- Until field battles exist, a train is lost only when its army is wiped out. A failed assault does not lose the train **[call]**.
- The report says so in a line ("The baggage train was taken").
- Surgeons are the one follower with a battle effect: they reduce losses after the battle is resolved.
- This keeps the train in the battle interface so a later battle system (card game or tactical hex) can use it.

## 7. Design — 3b Sieges

### 7.1 Starting and ending **[call unless marked]**
- **Attack or siege [Pat, 2026-12-10]:** ordering an army onto an enemy city opens the dialog with three choices: **Attack** (assault now, one battle), **Siege** (settle in and starve the city out), and **Withdraw** (fall back with the movement left). The battle stance *Hold* is dropped from the dialog **[Pat]**; Siege is the careful option.
- Choosing Siege needs an army next to the city with movement left. It starts a siege, and the army's movement for the turn ends. The army can't move while it besieges; moving lifts the siege.
- Ordering the besieging army onto the city again opens the dialog with the siege's progress and the choices **Attack** (assault the weakened city) or **Lift siege**.
- The siege lives on the city: the besieging army and turns elapsed. The city also carries its siege food stock and wall damage. All of it survives save and load.
- A siege ends when the city falls (assault or surrender), the army moves away or is destroyed, or the player lifts it.
- **Progress stays on the city [Pat].** When a siege ends without the city falling, wall damage and the reduced food stock remain. Walls repair a little each season and food refills slowly while the city is not besieged. A new siege, by the same army or another, starts from what is left. So an army can step away to refill its train and come back, or a second army can take over.
- While besieged, a city's garrison does not refill and its population does not grow. (Milestone 2's garrison refill applies only to cities not under siege.)

### 7.2 The food clock **[Pat: both clocks]**
- A city's siege food stock is set from its population and the food in the ring of hexes around it, the first time it is besieged; after that it carries over between sieges (7.1). Ravaged land gives a smaller stock, so the clock is shorter.
- Each turn the stock drains. When it reaches zero, the garrison starves: it loses men each turn and fights at lower morale.
- **Surrender:** a starving city whose garrison has fallen below a threshold surrenders. It is captured as in an assault (owner changes, population drops, garrison gone); the besieger enters it.

### 7.3 The wall clock **[Pat: both clocks]**
- Each turn of siege adds wall damage. Sappers speed it up; without sappers it is slow.
- Wall damage lowers the wall defense bonus in an assault, down to none.
- Siege engines as units are a later idea (they fit the 15th-century switch); here sappers stand in for them **[call]**.

### 7.4 The besieger's clock
- The besieging army eats from its train every turn, as anywhere else. It may forage or ravage while besieging (it isn't moving anyway) **[call]**. Food taken from the city's ring during a siege also comes off the city's food stock, so stripping the land shortens the food clock as well as feeding the besieger **[call]**.
- Its train can refill only from one of its own cities, so a long siege far from home needs sutlers or foraging.

### 7.5 Assault during a siege
- Assault keeps the Milestone 2 rule: one battle against the garrison. A siege only changes the inputs: lower walls, a weaker and possibly starving garrison.
- Assault is still allowed without a siege (a quick, costly attack).

## 8. Client **[call]**
- **Army panel:** train food and how many turns it lasts, follower groups, and buttons for Forage and Ravage, greyed out with the reason when not allowed. A besieging army says which city it besieges. Sieges start and end from the attack dialog (7.1), not from the army panel.
- **City panel:** hire camp followers (own cities); for a besieged city, the siege's turns, food left and wall damage.
- **Map:** depleted hexes show scars (smoke for ravaged land, a bare fruit tree for foraged land) **[Pat, replaces the tint]**. A besieged city shows that it is under siege **[Pat]**: a dashed dark-red ring of siege lines around its icon with small tents on it **[call for the look]**, and the ring fades in as the city's food runs low **[call]**.
- **Attack dialog:** Attack, Siege and Withdraw; for a city already under siege, the siege's turns, food left, wall damage and whether the garrison is starving, with Attack and Lift siege.
- **Battle report:** the baggage train line when a train is lost.
- **HUD:** a warning when an army's train will run out within two turns.

## 9. Left to the builder
- Every number: food caps and yields per terrain, regrowth, eating rate, starvation losses, refill price, forage and ravage amounts, loot, tax and growth penalties, follower costs, upkeep, movement penalties and diminishing returns, siege food stock formula, drain, starvation, surrender threshold, wall damage rates.
- How depleted hexes and sieges are drawn.
- Whether follower kinds live in their own data file or with units.
- Balance targets for the battle tester or a new campaign-level tester (e.g. "a siege of Capua by Legio I with two sapper groups falls within N turns").

## 10. Open
- 3c (unrest, culture, roads, trade, blockades) needs its own design; ravaging and foraging will feed its unrest.
- Battle risk for the player's armies, relief armies and losing the train in field battles wait for enemy armies in Milestone 4.
- The battle system (card game or tactical hex) is a later project; the train placeholder is its hook.
- The switch to a 15th-century setting is a later data change; siege engines and gunpowder units belong with it.
