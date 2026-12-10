# Ideas to brainstorm

Ideas parked for a later brainstorming session. Nothing here is decided. Each entry ends with the questions to settle when we pick it up.

*Added 2026-12-09.*

## Battle system alternatives

**Status (2026-12-10):** later, as a separate project. Battles stay auto-resolved; the baggage train is passed into battles as a placeholder for a future system.

Battles today are planned as auto-resolved battle lines (Milestone 2b). The parent spec keeps battle resolution behind one interface, `resolveBattle(input) → result` (`2026-12-08-campaign-design.md` §5.1), so either idea below could replace the auto-resolve module without touching the campaign rules.

### Battles as a deck-building card game (Slay the Spire style)

- Each army is a deck. Units, generals and equipment add cards; losses and fatigue remove or weaken them.
- A battle is a series of turns where the player plays cards from a hand against the enemy's intentions.

Questions:
- What is a card: a unit, an order, or a tactic? How do campaign choices (recruiting, terrain, walls, supply) change the deck?
- Does the player play every battle, or only the ones they choose, with auto-resolve for the rest?
- How long should one battle take? With many battles per campaign, minutes matter.
- How do casualties and routed units carry back to the campaign map?

### Battles on a tactical hex map (Battle Brothers style)

- Units stand on a small hex battlefield and act in turns. Facing, terrain, zones of control and morale decide fights.
- Persistent soldiers who gain experience, take injuries and die.

Questions:
- Is a piece on the board one unit of hundreds of men, or one soldier?
- How does the battlefield come from the campaign hex (terrain, walls, a river)?
- Same as above: which battles are played by hand, and how long does one take?
- Does it replace the battle lines of 2b, or sit beside them as an optional mode?

## Setting: 15th century instead of Rome

**Status (2026-12-10):** the setting stays Rome for now; switching later is mostly data. The campaign model (supply, raiding, sieges, camp followers) is being designed for Milestone 3 in `superpowers/specs/2026-12-09-milestone-3-supply-sieges-design.md`.

The core idea: in the 15th century commanders avoided pitched battles. One afternoon could destroy an army, kill a king, or bankrupt a realm through ransoms. Wars were won through logistics, economic attrition and control of strongpoints instead.

### Pitched battles as rare, all-or-nothing gambles

- One defeat could wipe out a king's nobility, empty the treasury through ransoms, or leave a realm defenceless.
- Leaders such as Henry V and Charles VII fought open battles mainly when cornered or when they held a large tactical advantage.
- Outcomes were unpredictable: weather, mud (Agincourt), or a sudden cavalry flank could rout a stronger force within hours.

### Raids and sieges as the main ways to win

- **Chevauchée (mounted raids):** burn crops, wreck mills and loot towns instead of fighting soldiers. This drains the enemy's tax base, breaks civilian morale, and makes local lords submit without a big fight.
- **Strongpoints:** land is held from castles and walled towns. A region is not conquered until its fortresses fall, so sieges are the main way to gain permanent territory.
- **Foraging and supply:** armies could not carry months of food on bad roads. Campaigns followed navigable rivers, ports and farmland that had not been plundered yet.

### Camp followers

- Armies had no supply corps, so they relied on a large tail of civilians, often more numerous than the soldiers.
- Merchants, sutlers, blacksmiths, carpenters, laundresses and families travelled with the baggage train. They bought loot, sold food, repaired armour, dug siege trenches and tended the wounded.

### Questions

- How much of the current design carries over? Several 15th-century pillars are now non-goals or later milestones: multi-turn sieges (non-goal in Milestone 2), supply and foraging (Milestone 3), and raiding (Milestone 4 AI).
- How does the game make a pitched battle feel like a real gamble? Possible levers: nobles captured and ransomed, a monarch who can die, and long-lasting loss of prestige or treasury.
- Is raiding a stance or order on the map (devastate a province: its tax and food drop, its lord's loyalty falls)?
- Should the baggage train be a visible part of each army, with a size, speed and supplies, that can be attacked or captured?
- How does supply work on the hex map: rivers and ports as supply routes, and plundered hexes that stay empty for some seasons?
- Which region and war? The Hundred Years' War in France, the Wars of the Roses, Italian condottieri wars, the Burgundian wars, or a fictional realm with these rules.
- Does this replace Rome, or become a second scenario on the same engine?
- Would card or tactical battles (above) suit this setting better, because each battle is rare and decisive?

## Baggage train carries a war chest

*Added 2026-12-10.* For after Milestone 3a.

- When an army sets off, the player puts an amount of gold into its baggage train.
- The army spends that gold on the road: buying supplies, hiring support people (camp followers) and hiring mercenaries, without going back to a city it owns.
- When the army loses a battle, a share of the gold is taken by the enemy.

Questions:
- Does the war chest replace refilling from the treasury, or sit beside it (refill at home from the treasury, buy on the road from the chest)?
- Where can an army buy supplies or hire away from home: from any town it passes, from sutlers, from neutral towns only?
- What share is taken on a loss, and does a failed assault count as a loss (today a failed assault keeps the train)?
- How do mercenaries work: units hired for a time, with no recruitment from population?
