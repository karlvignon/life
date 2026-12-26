# Hybrid Feature Architecture Examples by Game Genre

## Important scope note

The following are **reference designs** for recognizable game genres and franchises. They are not claims about the actual private codebases of Diablo, DOOM, or Ticket to Ride. Use them to reason about feature boundaries and system composition.

Each example deliberately combines several implementation models.

---

## 1. Hack-and-slash ARPG: Diablo-like

### Gameplay shape
A real-time action RPG with one player character, many enemies, loot, abilities, status effects, and dense combat interactions.

### Feature A: Player locomotion and targeting
Responsibilities:
- Read movement and aim input.
- Resolve click-to-move or direct movement intent.
- Select a target when required.
- Apply movement and facing.

Likely models:
- Player Controller / Actor for the hero.
- Movement component or dedicated movement feature.
- State machine for locomotion modes.
- Targeting feature with queries and explicit target-selection rules.

Integration:
- Input sends `MoveTo` or `SetAimTarget` commands.
- Movement owns velocity and position.
- Targeting publishes `TargetChanged`.
- Combat and abilities query the selected target but do not own targeting state.

### Feature B: Abilities and status effects
Responsibilities:
- Define skills and their requirements.
- Validate resource costs, cooldowns, range, and character state.
- Execute multi-stage abilities.
- Apply buffs, debuffs, crowd control, and periodic effects.

Likely models:
- Data-driven spell definitions.
- Ability framework or OOP ability instances for execution lifecycle.
- FSM / ability task model for casting, interruption, and completion.
- ECS may process large numbers of short-lived projectiles or many timed effects.
- Actor-based presentation for important spell effects.

Integration:
```text
Input -> Ability Request
      -> Ability validates cost/cooldown/state
      -> Resource feature spends resource
      -> Ability starts
      -> Projectile / area effect is created
      -> Collision or overlap reports a hit
      -> Combat calculates damage
      -> Health owner applies damage
      -> Status Effects applies modifiers
      -> Events update UI, audio, VFX, quests
```

Ownership:
- Ability owns activation lifecycle and cooldown.
- Resource feature owns mana/energy.
- Combat owns damage calculation.
- Health owns current health and death.
- Status Effects owns active effect instances and their stacking/expiration rules.

### Feature C: Loot and inventory
Responsibilities:
- Generate drops from data-driven loot tables.
- Represent world pickups.
- Validate pickup and inventory capacity.
- Equip items and update character stats.

Likely models:
- Data-driven item definitions.
- Actor for a visible pickup or ECS for large quantities of simple drops.
- OOP/domain model for inventory slots and item instances.
- Events for `ItemPickedUp`, `ItemEquipped`, and `LootGenerated`.

Integration:
- Death event triggers loot generation.
- Loot feature spawns pickup representation.
- Interaction feature sends pickup command.
- Inventory validates and owns item transfer.
- Equipment feature updates derived attributes through explicit modifiers.
- UI reacts to inventory events.

### Why hybrid fits
A unique hero and complex ability lifecycle benefit from object/ability abstractions. Large populations of enemies, projectiles, or effects may benefit from ECS. Loot definitions are data-driven. UI and audio react to domain events.

---

## 2. First-person shooter: DOOM-like

### Gameplay shape
A first-person action game with responsive player movement, weapons, projectiles or hitscan attacks, enemy AI, damage, pickups, and encounter scripting.

### Feature A: Player controller, movement, and camera
Responsibilities:
- Translate keyboard/gamepad/mouse input into movement and look intent.
- Apply movement, collision, and movement modes.
- Control camera recoil, bob, and view effects.

Likely models:
- Player Controller + Character/Pawn or equivalent engine object.
- Actor Components for movement and camera responsibilities.
- FSM for grounded, airborne, climbing, stunned, or other modes.
- Reactive presentation for camera effects.

Integration:
- Input emits movement/look commands.
- Movement owns physical movement state.
- Weapon feature reads aim direction and requests firing.
- Camera reacts to accepted firing/recoil events but does not own weapon rules.

### Feature B: Weapons and damage
Responsibilities:
- Weapon selection and firing modes.
- Fire rate, ammo, reload, cooldown, spread, recoil.
- Hitscan traces or projectile spawning.
- Damage, armor, hit reactions, and death.

Likely models:
- OOP/Actor weapon instances with reusable components.
- FSM for weapon states: ready, firing, reloading, cooling down.
- Data-driven weapon definitions.
- ECS for large populations of simple projectiles, if profiling justifies it.
- Event-driven presentation for muzzle flash, sound, impact, and UI.

Integration:
```text
Input -> Weapon Command
      -> Weapon validates state/ammo/fire rate
      -> Hitscan Query OR Projectile Spawn
      -> Hit Result
      -> Combat Damage Command
      -> Health / Armor owner applies result
      -> DamageApplied / ActorDied events
      -> Hit VFX, sound, HUD, AI reaction, encounter logic
```

Ownership:
- Weapon owns ammo and weapon firing state.
- Combat owns damage rules.
- Health/Armor feature owns target durability values.
- Enemy AI owns tactical intent, not the damage result.

### Feature C: Enemy AI and encounters
Responsibilities:
- Perceive player and environment.
- Choose attack, reposition, retreat, or investigate.
- Execute movement and attacks.
- Coordinate enemy waves, arenas, and encounter progression.

Likely models:
- Behavior Tree, StateTree, or Utility AI for decisions.
- Blackboard for current target and tactical facts.
- Movement and combat features for action execution.
- Event-driven encounter director for wave progression.
- ECS for distant or numerous low-detail enemies, with Actor representation for nearby combatants when appropriate.

Integration:
- Perception updates world facts.
- AI selects an intent.
- AI sends movement or ability/weapon commands.
- Those features validate and execute.
- Death and objective events update encounter state.
- Encounter director spawns the next wave or unlocks progression.

### Why hybrid fits
The player weapon needs precise state and immediate feedback; enemy decisions fit behavior/state models; high-count low-detail entities may fit ECS; encounter progression is a domain orchestrator driven by events.

---

## 3. Digital board game: Ticket to Ride-like

### Gameplay shape
A turn-based board game with a board graph, player hands, routes or pieces, legal actions, scoring, turn order, and a clear match lifecycle.

### Feature A: Match rules and turn lifecycle
Responsibilities:
- Track setup, active turn, action resolution, end-game trigger, and final scoring.
- Enforce turn ownership and legal action windows.
- Determine victory and match completion.

Likely models:
- OOP/domain model for Match and Player state.
- FSM for match phases and turn phases.
- Command validation for every player action.
- Deterministic state transitions where possible.

Integration:
- UI sends a command such as `ClaimRoute`.
- Match/Turn feature validates that it is the active player's turn and the action window permits it.
- The relevant domain feature validates the action's own rules.
- Match state commits the transition and publishes an event.
- UI updates from the new authoritative state.

### Feature B: Board graph and route claiming
Responsibilities:
- Represent cities/nodes and connections/edges.
- Validate whether a route can be claimed.
- Track ownership, cost, occupancy, and route connectivity.
- Update derived connectivity or scoring information.

Likely models:
- Graph data structures for the board.
- Data-driven board definition.
- Domain services or OOP model for route rules.
- Command/query separation.
- No ECS is normally needed for a small turn-based board state.

Integration:
```text
Player selects route
  -> ClaimRoute command
      -> Turn feature checks active player
      -> Route feature checks ownership, cost, availability
      -> Resource/Card feature validates and consumes cards
      -> Board state assigns route owner
      -> Scoring feature updates derived score
      -> RouteClaimed event
          -> UI animates route
          -> Quest/objective feature updates (if present)
          -> Match feature checks end-game conditions
```

Ownership:
- Turn feature owns whose turn it is.
- Route feature owns route occupancy and route rules.
- Hand/resource feature owns cards.
- Scoring feature owns score calculation or a derived score cache.
- UI owns only selection and presentation state.

### Feature C: Cards, objectives, and scoring
Responsibilities:
- Draw and hold cards.
- Validate card spending.
- Track destination objectives or missions.
- Calculate points and end-game bonuses.

Likely models:
- OOP/domain entities for player hands and objective instances.
- Data-driven card and objective definitions.
- Event-driven updates for card draw, route claim, and objective completion.
- Deterministic scoring function that can be unit tested.

Integration:
- RouteClaimed event updates objective progress.
- Card feature records consumed cards.
- Scoring queries board connectivity and completed objectives.
- Match feature asks scoring for final results at the correct phase.
- UI displays results without implementing scoring rules itself.

### Why hybrid fits
The domain is discrete and turn-based, so explicit commands, deterministic rules, state machines, and graph algorithms are more useful than ECS. UI, animation, and audio remain presentation systems. This is a useful reminder: a hybrid architecture does not require ECS to be present in every game—or at all.

---

## 4. Cross-example lessons

| Concern | Hack-and-slash | FPS | Digital board game |
|---|---|---|---|
| Main simulation | Real-time, many entities | Real-time, responsive combat | Discrete turns |
| Strong fit for OOP/Actors | Hero, loot, weapons | Player, weapons, interactables | Match/player domain objects |
| Strong fit for ECS | Crowds, projectiles, mass effects | Distant crowds/projectiles | Usually limited value |
| Decision model | Behavior Tree / StateTree / Utility AI | Behavior Tree / StateTree | Turn rules / legal action model |
| Data-driven content | Skills, items, enemies | Weapons, enemies, encounters | Cards, boards, objectives |
| Event-driven uses | Combat reactions, loot, quests | Damage, encounter progression | Route claims, objectives, scoring |
| Critical invariant | One owner per gameplay value | One owner per gameplay value | Deterministic legal state transitions |

## 5. Design lesson

Choose architecture from the shape of the problem:
- Many similar objects and repeated updates: consider ECS/DOD.
- Few important objects with rich identity: consider OOP/Actors.
- Complex modes and transitions: consider FSM/StateTree.
- Reactive decision-making: consider Behavior Trees.
- Turn-based rules: consider explicit domain commands and deterministic state transitions.
- Many independent reactions to a completed fact: consider domain events.
- Designer-tuned content: consider data-driven definitions.

Do not infer a game's internal architecture from its genre or visible behavior.
