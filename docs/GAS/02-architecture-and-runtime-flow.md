---
title: "GAS Software Architecture and Runtime Behavior"
document_type: "architecture-reference"
topic: "Unreal Engine Gameplay Ability System"
engine_version_basis: "UE 5.9 documentation"
keywords: ["ASC", "GameplayAbility", "GameplayEffectSpec", "AttributeSet", "GameplayTag", "GameplayCue", "AbilityTask", "replication", "prediction"]
---

# GAS Software Architecture and Runtime Behavior

## 1. Architectural overview

GAS is centered on an actor's **Ability System Component (ASC)**. The ASC coordinates the actor's abilities and gameplay state and provides the main API through which project code interacts with GAS.

A simplified relationship:

```text
Actor / Pawn / PlayerState
└── Ability System Component (ASC)
    ├── Granted Gameplay Abilities
    ├── Attribute Sets
    │   └── Gameplay Attributes
    ├── Active Gameplay Effects
    │   ├── Modifiers
    │   ├── Granted / ongoing tags
    │   └── Duration / periodic state
    ├── Gameplay Tags and tag queries
    ├── Gameplay Events
    └── Gameplay Cue handling

Gameplay Ability
├── Activation requirements and tags
├── Cost / cooldown policy
├── Ability Tasks
├── Targeting and project-specific logic
└── Applies Gameplay Effect Specs to targets

Gameplay Effect Definition
└── Runtime Gameplay Effect Spec
    ├── Context (instigator, causer, hit result, etc.)
    ├── Level and set-by-caller values
    └── Applied to target ASC
```

This is a conceptual view, not a complete object ownership diagram. Some objects are assets, some are runtime structs, and some are UObject instances managed by the engine.

## 2. Main runtime building blocks

### 2.1 Ability System Component — `UAbilitySystemComponent`

**Responsibility:** central runtime coordinator for one ability-system owner.

It manages or exposes:
- granted abilities and their activation;
- attributes registered through Attribute Sets;
- active Gameplay Effects;
- owned and matching Gameplay Tags;
- Gameplay Events;
- Gameplay Cue integration;
- replication and prediction-related state;
- effect application and removal APIs.

The ASC is usually attached to an actor that implements `IAbilitySystemInterface` or otherwise exposes the ASC to project code.

#### Owner Actor vs Avatar Actor

GAS distinguishes:
- **Owner Actor:** the actor that owns the ASC and often represents persistent ownership.
- **Avatar Actor:** the actor currently embodied or controlled by that ability system.

This distinction matters when the ASC lives on a `PlayerState` but the avatar is a respawnable `Character`.

A common setup:
- PlayerState owns the ASC and persistent attributes/abilities.
- Character is the current avatar.
- `InitAbilityActorInfo(OwnerActor, AvatarActor)` is called whenever the owner/avatar relationship is initialized or changes.

A project may instead place the ASC directly on a Character. Choose based on persistence, respawn, possession, replication, and game architecture. Do not copy a sample's placement without understanding its lifecycle.

### 2.2 Gameplay Ability — `UGameplayAbility`

**Responsibility:** define and execute an action that an actor can own and activate.

Examples:
- attack;
- jump;
- dash;
- cast spell;
- reload;
- activate shield;
- trigger a hit reaction;
- perform an interaction.

An ability commonly defines:
- activation policy and requirements;
- ability tags;
- tags that block activation;
- tags that cancel other abilities;
- cost and cooldown checks/application;
- network execution policy;
- instancing policy;
- activation, cancellation, and end behavior.

Abilities may be authored in C++ or Blueprint. Project-specific code decides how to grant them, bind input, select targets, and coordinate animation or movement.

**Lifecycle:** an ability is activated, performs its work (possibly across asynchronous Ability Tasks), and must eventually end or be canceled. Cleanup must be correct for both normal completion and interruption.

### 2.3 Gameplay Effect — `UGameplayEffect`

**Responsibility:** data-oriented definition of consequences applied to an actor.

A GE can configure:
- duration policy;
- modifiers to attributes;
- periodic execution;
- granted tags;
- application requirements and other effect components;
- stacking behavior;
- cues and other configured behavior, depending on engine version and project conventions.

Gameplay Effect assets are intended to be definitions, not mutable per-target runtime objects. Treat the definition as immutable during play.

Common duration policies:
- **Instant:** executes immediately; typically changes attribute base values.
- **Has Duration:** remains active for a configured duration.
- **Infinite:** remains active until explicitly removed or otherwise invalidated.

Periodic effects execute at a configured period while active. A periodic GE may also have a finite or infinite duration.

### 2.4 Gameplay Effect Spec — `FGameplayEffectSpec`

**Responsibility:** runtime application data built from a GE definition.

The spec can carry:
- effect level;
- effect context;
- source and target-related data;
- set-by-caller magnitudes;
- captured attribute values and other runtime calculation inputs.

Conceptual distinction:

```text
UGameplayEffect asset = reusable definition
FGameplayEffectSpec = configured runtime application
Active Gameplay Effect = applied persistent runtime state (when applicable)
```

A spec is created from a definition and then applied to a target ASC. It is not the same thing as the persistent active-effect record.

### 2.5 Active Gameplay Effect and handle

When a duration or infinite effect is applied, GAS tracks an active effect on the target ASC. The returned active-effect handle can be used to query or remove that particular application.

Do not confuse:
- a GE class/asset;
- a spec prepared for application;
- an active effect instance;
- a handle identifying an active effect.

An instant effect generally executes without remaining as an ongoing active effect in the same way a duration/infinite effect does.

### 2.6 Attribute Set — `UAttributeSet`

**Responsibility:** declare and supervise a related group of attributes.

Attributes are usually `FGameplayAttributeData` properties exposed through generated accessors. Attribute Sets are implemented in native C++.

Typical responsibilities:
- declare health, max health, mana, armor, attack, etc.;
- clamp or validate values;
- react before/after attribute changes;
- enforce invariants such as health not exceeding max health;
- route project-specific reactions such as death when health reaches zero.

Common hooks include `PreAttributeChange`, `PreAttributeBaseChange`, and `PostGameplayEffectExecute`. Exact use depends on the operation and engine version.

**Important:** do not put every gameplay rule in Attribute Set callbacks. Keep the Attribute Set focused on attribute invariants and consequences that genuinely belong to attribute mutation. Complex combat resolution may belong in an execution calculation or dedicated combat system.

### 2.7 Gameplay Attribute

An Attribute is a numerical property represented by GAS, for example:
- Health;
- MaxHealth;
- Mana;
- Stamina;
- AttackPower;
- Armor;
- MovementSpeed;
- FireResistance.

GAS distinguishes the underlying base value from the evaluated current value.

A useful conceptual model:

```text
BaseValue
  + active modifiers and aggregation rules
  = evaluated CurrentValue
```

This is not a promise that every attribute or modifier uses one simple arithmetic formula. GAS aggregation has operation and evaluation semantics that should be verified and tested for the target engine version.

### 2.8 Gameplay Tags

**Responsibility:** hierarchical identifiers for gameplay state, classification, requirements, and routing.

Examples:
- `State.Dead`
- `State.Stunned`
- `State.Silenced`
- `State.Movement.Sprinting`
- `Ability.Type.Melee`
- `Damage.Type.Fire`
- `Cooldown.Fireball`

Tags are not booleans stored in arbitrary actor fields. They form a shared vocabulary that can be queried by abilities, effects, events, and project systems.

Use tags for semantic state and rules. Avoid encoding rapidly changing numeric data into tags.

### 2.9 Gameplay Cue

**Responsibility:** presentation-oriented response to gameplay events or effect state.

Examples:
- poison particles while poisoned;
- a shield visual while a shield effect is active;
- a hit impact sound;
- a burst when a buff is applied;
- a looping aura while an effect remains active.

Gameplay Cues should not be the authority for applying damage, granting rewards, or changing competitive gameplay state. Keep gameplay consequences in authoritative gameplay systems; use cues for presentation.

### 2.10 Ability Task — `UAbilityTask`

**Responsibility:** asynchronous operation whose lifetime is associated with a Gameplay Ability.

Examples:
- wait for an animation montage event;
- wait for input release;
- wait for a gameplay event;
- wait for a target-data result;
- wait for a delay;
- coordinate movement or other project-specific asynchronous work.

Tasks must handle cancellation and cleanup. Avoid leaving delegates, timers, or spawned objects active after the parent ability ends.

### 2.11 Gameplay Event

A Gameplay Event is a tag-addressed event with payload data. It can be used to trigger abilities or communicate gameplay information without hard-coupling the sender to a specific ability class.

Example:
- a weapon hit sends `Event.Combat.Hit`;
- a matching ability reacts with a hit response;
- the event payload carries target, instigator, magnitude, or project-defined data.

Use events for meaningful gameplay occurrences, not as a replacement for every direct function call.

### 2.12 Gameplay Effect Execution Calculation

`UGameplayEffectExecutionCalculation` is appropriate for more involved effect resolution that needs to read captured source/target attributes and produce one or more output modifiers.

Example — damage resolution:
1. Read source attack power.
2. Read target armor and damage resistance.
3. Read damage type and set-by-caller magnitude.
4. Calculate mitigated damage.
5. Output a health modifier.

Use a simple GE modifier when the operation is straightforward. Use an execution calculation when the resolution is contextual, multi-input, or reusable.

Execution calculations have networking/prediction constraints; do not assume they run predictively on clients. Confirm the exact behavior in the engine version and design authoritative resolution accordingly.

## 3. Typical runtime flow: applying a buff

Example: a character activates a haste ability.

1. Input or another gameplay event asks the ASC to activate the ability.
2. GAS checks activation requirements, tags, and project-defined rules.
3. The ability optionally checks and applies its cost and cooldown.
4. The ability creates a Gameplay Effect Spec from the haste GE definition.
5. The ability configures the spec (level, context, set-by-caller values, if needed).
6. The spec is applied to the target ASC.
7. The target ASC evaluates the GE and its modifiers.
8. The active effect remains tracked for its duration.
9. The ASC exposes updated attribute values and relevant tag/effect state.
10. UI and presentation systems observe attribute/tag/effect changes and update.
11. When the effect expires or is removed, its ongoing contribution is removed and attributes are reevaluated.
12. The ability ends when its own action lifecycle is complete; the buff may outlive the ability.

The ability's lifetime and the effect's lifetime are separate. A 0.3-second casting ability can apply a 12-second buff.

## 4. Typical runtime flow: damage

Example: a projectile hits an enemy.

1. Projectile collision identifies a valid target.
2. The authoritative gameplay path identifies the source ASC and target ASC.
3. The source ability or combat system creates a damage GE spec.
4. The spec receives context (instigator, causer, hit result) and any dynamic values.
5. The spec is applied to the target ASC.
6. A simple modifier or execution calculation resolves the health change.
7. Attribute Set validation and post-execution logic run.
8. Health replication/observation updates relevant clients.
9. Death logic is triggered by the project's authoritative health/death policy.
10. Gameplay Cues or other presentation systems display impact and damage feedback.

Do not let client-only projectile visuals decide authoritative damage.

## 5. Gameplay Effect duration, periodic behavior, and stacking

### 5.1 Duration policies

| Policy | Typical use | Ongoing active state |
|---|---|---|
| Instant | Damage, heal, one-time resource change | No ongoing duration state |
| Has Duration | Poison, haste, stun, temporary shield | Yes, until expiry/removal |
| Infinite | Equipment passive, permanent aura while granted | Yes, until removed |

### 5.2 Periodic effects

A periodic effect applies an execution/modifier at intervals while active.

Examples:
- poison damage every second;
- regeneration every 0.5 seconds;
- burning damage every 2 seconds.

Define and test:
- whether an application executes immediately or waits for the first period;
- period and duration interaction;
- behavior on refresh or stacking;
- behavior when the target dies or becomes immune;
- whether the effect persists after source removal;
- authority and replication behavior.

Do not build an independent timer for a behavior already represented naturally by a periodic Gameplay Effect unless the feature needs semantics outside GE's model.

### 5.3 Stacking

Stacking is a gameplay rule, not just a technical setting.

Common desired policies:
- **Independent:** each application has its own duration and lifecycle.
- **Aggregate by target:** applications on the same target contribute to one stack-counted effect.
- **Refresh duration:** reapplication resets or extends the duration according to configured policy.
- **Replace:** a new application replaces an existing effect.
- **Reject:** an application is not accepted while an equivalent effect is active.

GAS has stacking configuration and related policies, but exact behavior depends on GE configuration and engine version. Write acceptance tests for the intended policy, including expiration order and source identity.

## 6. Effect context, source, target, and magnitudes

An effect often needs to know:
- who caused it;
- who is receiving it;
- which ability or object caused it;
- what hit result occurred;
- which damage type or custom metadata applies;
- what level or runtime magnitude should be used.

Use the effect context for contextual identity and hit/source information. Use set-by-caller magnitudes for runtime numeric values that are part of the effect's input contract. Use captured attributes and calculations for derived values.

Avoid global mutable state or hidden actor lookups when the data can be passed explicitly through context, spec, event payload, or a well-defined subsystem.

## 7. Multiplayer: authority, replication, and prediction

### 7.1 Authority

For competitive or consequential gameplay, the server should validate and own the final outcome.

Examples:
- server validates target and range;
- server confirms hit;
- server applies damage;
- server determines death;
- server grants loot or progression.

Client prediction can make supported actions feel responsive, but predicted state must be reconciled with server authority.

### 7.2 Replication mode

The ASC supports replication modes commonly described as:
- **Full:** replicate active Gameplay Effect details broadly; often useful for single-player/debugging or cases where all clients need details.
- **Mixed:** active effect details are primarily available to the owning client while tags/cues and relevant state are replicated according to GAS behavior; commonly used for player-controlled actors.
- **Minimal:** minimize active-effect detail replication; commonly used for AI/non-player actors.

This is a high-level rule of thumb, not a substitute for checking current engine behavior. Mixed mode has ownership assumptions; verify the owning actor/controller relationship in the project.

Attributes are replicated through their Attribute Set/property replication configuration, not simply because an ASC replication mode is selected.

### 7.3 Prediction

Prediction is a feature-specific design choice.

Before relying on prediction, answer:
- Is the ability configured for a supported network execution policy?
- Is the operation supported by GAS prediction?
- Is the client allowed to predict this consequence?
- How does the server validate it?
- What happens on rejection or correction?
- Does the operation use an execution calculation or other path with prediction limitations?

Never promise that all Gameplay Effects or all attribute changes are predicted automatically.

## 8. Initialization and lifecycle

A robust project must define:
- where the ASC lives;
- who owns it;
- which actor is the avatar;
- when `InitAbilityActorInfo` is called;
- when Attribute Sets are created/registered;
- when startup abilities are granted;
- when startup effects are applied;
- how possession and unpossession work;
- how death and respawn affect abilities and active effects;
- how player state and pawn teardown affect the ASC.

For a PlayerState-owned ASC, reinitialize actor info when the pawn/avatar changes. For a Character-owned ASC, ensure the component is recreated and initialized correctly across respawn.

## 9. Architecture boundaries

| Concern | Preferred owner |
|---|---|
| Can this action activate? | Gameplay Ability + tags + project validation |
| What does the action do over time? | Gameplay Ability |
| What consequences are applied? | Gameplay Effect |
| What is the actor's numeric state? | Attribute Set / Attributes |
| How are complex damage inputs resolved? | Execution Calculation or combat-resolution service |
| What state blocks abilities? | Gameplay Tags and ability tag rules |
| How to wait for montage/input/event? | Ability Task |
| What should be shown/heard? | Gameplay Cue / presentation system |
| How to find a target? | Project targeting system / ability logic |
| Who is authoritative? | Network/gameplay architecture, typically server |
| How to persist character progression? | Save/profile/inventory/progression systems |

## 10. References

- Epic Games — [Understanding the Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system)
- Epic Games — [Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine)
- Epic Games — [Gameplay Abilities](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine)
- Epic Games — [Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine)
- Epic Games — [Abilities in Lyra](https://dev.epicgames.com/documentation/en-us/unreal-engine/abilities-in-lyra-in-unreal-engine)
- Tranek — [GASDocumentation](https://github.com/tranek/GASDocumentation) (community resource; currently documents UE 5.3 and must be version-checked)
