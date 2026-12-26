---
title: "How to Design and Implement a New GAS Feature"
document_type: "decision-guide"
topic: "Unreal Engine Gameplay Ability System"
engine_version_basis: "UE 5.9 concepts; verify version-specific APIs"
keywords: ["feature design", "decision tree", "Gameplay Ability", "Gameplay Effect", "Attribute", "Gameplay Tag", "Ability Task", "Gameplay Cue", "implementation workflow"]
---

# How to Design and Implement a New GAS Feature

## 1. Purpose

Use this document whenever a developer or coding LLM is asked to add a gameplay feature to a project using Unreal Engine's Gameplay Ability System.

The goal is to select the smallest correct set of GAS primitives and project systems. Do not automatically create a Gameplay Ability, Gameplay Effect, Attribute, Gameplay Tag, Gameplay Cue, and Ability Task for every feature.

Start from the gameplay behavior and its lifecycle, not from a desired class name.

## 2. First classify the feature

Ask these questions in order:

1. Is this feature an action that an actor can activate or that the game can trigger?
2. Does it change a numerical gameplay value?
3. Does it represent a named state or classification?
4. Does it need to persist over time?
5. Does it need repeated or asynchronous work?
6. Does it need visual or audio feedback?
7. Does it interact with multiplayer authority, replication, or prediction?
8. Does it need to be granted, removed, saved, or restored by another system?

The answers determine which primitives are needed.

## 3. Decision tree

```text
START: Describe the observable gameplay behavior
|
|-- Is there an action with an activation lifecycle?
|     |
|     |-- YES --> Use a Gameplay Ability (GA)
|     |            |
|     |            |-- Does it wait for animation/input/event/async result?
|     |            |       |-- YES --> Use an existing Ability Task or create a reusable custom task
|     |            |       |-- NO  --> Keep the ability flow synchronous where practical
|     |            |
|     |            |-- Does it have a cost or cooldown?
|     |                    |-- YES --> Usually model cost/cooldown with Gameplay Effects and tags
|     |                    |-- NO  --> Do not add them artificially
|     |
|     |-- NO --> Is it a consequence applied to an actor?
|                  |
|                  |-- YES --> Is the consequence a numerical attribute change?
|                  |            |
|                  |            |-- YES --> Use a Gameplay Effect (GE)
|                  |            |            |
|                  |            |            |-- Is it a simple fixed/scalable modifier?
|                  |            |            |       |-- YES --> GE modifier
|                  |            |            |       |-- NO  --> Is it a contextual formula using captured attributes?
|                  |            |            |                    |-- YES --> Execution Calculation or project calculation service
|                  |            |            |
|                  |            |            |-- Is it immediate?
|                  |            |            |       |-- YES --> Instant GE
|                  |            |            |       |-- NO  --> Duration or Infinite GE
|                  |            |
|                  |            |-- NO --> Does it grant/block/require a named gameplay state?
|                  |                         |-- YES --> Gameplay Tags, often granted/removed by a GE
|                  |                         |-- NO  --> Use the owning project subsystem; GAS may not be needed
|                  |
|                  |-- NO --> Is it only presentation feedback?
|                               |-- YES --> Gameplay Cue or presentation system
|                               |-- NO  --> Use the appropriate project system
|
|-- Does it require a new numerical value?
|     |-- YES --> Add an Attribute to an appropriate Attribute Set only if it is persistent,
|                 queryable numerical gameplay state that benefits from GAS aggregation/replication.
|
|-- Does it need reusable event-driven asynchronous behavior?
|     |-- YES --> Gameplay Event and/or Ability Task, depending on whether it is an event
|                 message or a latent operation owned by an ability.
|
|-- Does it need network support?
      |-- YES --> Define authority, replication, prediction, rejection, and reconciliation explicitly.
```

This tree is a guide, not a rigid algorithm. A feature can require multiple branches.

## 4. Decision questions in detail

### 4.1 Is the feature an action?

Use a **Gameplay Ability** when the feature has an activation lifecycle.

Signals:
- an actor can activate it;
- it can be granted or revoked;
- it can be blocked by states;
- it can be canceled;
- it has a start, in-progress phase, and end;
- it coordinates input, animation, targeting, or movement;
- it may consume a resource or enter cooldown.

Examples:
- dash;
- melee attack;
- spell cast;
- reload;
- shield activation;
- interaction;
- active item use.

Do not create an ability for a passive numerical modifier that simply exists while an item is equipped. That may be represented by an Infinite Gameplay Effect granted by the equipment system.

### 4.2 Does the feature change a numerical attribute?

Use a **Gameplay Effect** when the consequence changes an attribute represented by GAS.

Examples:
- deal 25 damage;
- heal 40 health;
- increase attack by 15%;
- reduce movement speed by 20%;
- drain 5 mana every second.

Then choose the appropriate GE behavior:

| Requirement | Likely implementation |
|---|---|
| One-time change | Instant GE |
| Temporary modifier | Duration GE |
| Persistent modifier until removed | Infinite GE |
| Repeated change over time | Periodic GE |
| Runtime magnitude supplied by caller | Set-by-caller magnitude |
| Formula reads source and target attributes | Execution Calculation or dedicated calculation logic |
| Multiple simple modifiers | Multiple GE modifiers |

Do not add a new Attribute merely because a feature has a number. Add one when the value is a meaningful, queryable gameplay property that should participate in GAS attribute behavior.

### 4.3 Is it a named state or rule?

Use a **Gameplay Tag** when the feature needs semantic classification or state checks.

Examples:
- `State.Stunned`;
- `State.Invulnerable`;
- `State.Silenced`;
- `Damage.Type.Fire`;
- `Ability.Type.Ultimate`;
- `Event.Combat.Hit`.

Ask:
- Does an ability need to require this state?
- Should this state block or cancel other abilities?
- Does another system need to query it?
- Is it a classification, rather than a numeric value?

If yes, a tag may be appropriate.

A tag is not a substitute for a numerical attribute. For example, use an attribute for `PoisonResistance = 0.25`, not a tag for every possible resistance percentage.

### 4.4 Does the behavior need to wait or run asynchronously?

Use an **Ability Task** when an operation is asynchronous and its lifecycle should be tied to a Gameplay Ability.

Examples:
- wait for an animation montage event;
- wait for input release;
- wait for a targeting confirmation;
- wait for a gameplay event;
- wait for a delay.

Before creating a custom task:
1. Search for an engine-provided Ability Task.
2. Search project code for an existing reusable task.
3. Confirm that the operation truly needs latent behavior.
4. Define cancellation and cleanup.
5. Only then create a custom task.

Use a **Gameplay Event** when the core requirement is to publish or react to a tag-addressed gameplay occurrence with payload data. An event is not automatically a task.

### 4.5 Is the feature presentation-only?

Use a **Gameplay Cue** or another presentation system for:
- particles;
- sounds;
- looping status visuals;
- camera feedback;
- cosmetic reactions.

Do not put authoritative game rules in a cue. If a cue fails to play, damage and state should still be correct.

### 4.6 Does it require a complex calculation?

Use a simple GE modifier when the formula is straightforward.

Consider a `UGameplayEffectExecutionCalculation` when:
- multiple captured source/target attributes are needed;
- damage mitigation or conversion is contextual;
- several output modifiers are produced;
- a reusable calculation is shared by many effects.

Do not create an execution calculation for a fixed `+10 Health` effect.

For complex rules that are not naturally attribute-effect resolution, use a dedicated combat or domain service and integrate its outcome with GAS.

### 4.7 Does it need a new Attribute?

Add an Attribute when the value is:
- numerical;
- part of the actor's gameplay state;
- queried by multiple systems or effects;
- modified by effects or calculations;
- expected to replicate or participate in GAS aggregation.

Examples:
- Health;
- MaxHealth;
- Mana;
- Armor;
- AttackPower;
- FireResistance.

Do not add attributes for:
- arbitrary UI-only values;
- transient local variables;
- one-off calculation intermediates;
- values already owned by a different authoritative subsystem.

Group the attribute in an Attribute Set according to domain ownership and lifecycle.

## 5. Lifecycle decision checklist

For every feature, define its lifecycle before coding.

### Application

- Who applies it?
- Is the source an ability, item, environment, AI, or another system?
- Which actor is the instigator?
- Which actor is the effect causer?
- Which target(s) can receive it?
- What application requirements exist?
- Can immunity reject it?

### Duration and timing

- Is it instant, finite duration, or infinite?
- Is there a periodic tick?
- Does the duration start at application, hit confirmation, or another event?
- Does it tick immediately or after the first period?
- Does it pause under any conditions?
- What happens when the source dies or is removed?

### Stacking and reapplication

- Can multiple instances coexist?
- Do they stack?
- Is there a maximum stack count?
- Does reapplication refresh duration?
- Does a new source replace the old source?
- Are stacks tracked per source or per target?
- What happens when one stack expires?
- Does magnitude scale with stack count?

Write these semantics as acceptance criteria. Never rely on an assumed default.

### Removal and cleanup

- Does it expire automatically?
- Can it be cleansed?
- Can it be dispelled by a tag or effect?
- Is it removed on death, respawn, unequip, or level transition?
- Are granted tags removed with it?
- Are cues and UI notifications stopped?
- Are delegates, tasks, and timers cleaned up?

### Authority and networking

- Which machine may request application?
- Which machine validates application?
- Is the outcome server authoritative?
- Is any part predicted?
- What is the prediction rejection behavior?
- Which clients need the active effect details?
- Which attributes/tags/cues must replicate?
- Can clients exploit the request if validation is missing?

## 6. Feature implementation workflow

Use this sequence for a new feature.

### Step 1 — Write behavior in plain language

Example:

> When a fire mage hits an enemy with Poison Bolt, the enemy becomes poisoned for 6 seconds. Every 1 second it takes damage based on the caster's spell power. Reapplying poison refreshes its duration but does not increase its damage. Poisoned enemies display a looping green visual. Poison immunity prevents application.

Do not start by creating classes. First clarify the observable behavior.

### Step 2 — Extract gameplay concepts

For the example:
- action: Poison Bolt;
- consequence: poison damage over time;
- duration: 6 seconds;
- periodic interval: 1 second;
- magnitude: derived from caster spell power;
- stacking: refresh duration, no damage stacking;
- state: `State.Poisoned`;
- immunity: poison immunity;
- presentation: looping poison visual;
- authority: server applies and resolves damage.

### Step 3 — Map concepts to GAS primitives

| Concept | Primitive |
|---|---|
| Poison Bolt cast | Gameplay Ability |
| Cast animation / targeting wait | Existing or custom Ability Task, if needed |
| Poison status | Duration Gameplay Effect |
| Repeated damage | Periodic Gameplay Effect or a status GE that triggers a separate damage effect |
| Spell-power-derived damage | Set-by-caller or execution calculation, depending on formula |
| Poisoned state | Granted Gameplay Tag |
| Poison immunity | Immunity/application requirement/tag rule |
| Green looping visual | Gameplay Cue |
| Health mutation | Health Attribute Set via damage GE/execution |

Choose one periodic architecture deliberately. A single periodic GE may be enough. Separate status and damage effects can be useful when the status lifecycle and damage resolution need different policies. Do not introduce the extra layer without a requirement.

### Step 4 — Identify project changes

List the exact assets/classes/tags to add or modify.

Example:
- `GA_PoisonBolt`;
- `GE_Poison`;
- `GE_PoisonDamage` only if a separate damage effect is needed;
- `GCN_Poisoned`;
- `State.Poisoned`;
- `State.Immune.Poison` or the project's established immunity convention;
- damage execution calculation only if required by the damage formula.

Do not create a new Attribute Set if existing Health and Combat Attribute Sets already contain the required attributes.

### Step 5 — Implement the smallest vertical slice

Implement one complete path:
1. Ability activation.
2. Target validation.
3. Server-authoritative application.
4. Effect duration and periodic behavior.
5. Attribute mutation.
6. Tag state.
7. Cue presentation.
8. Expiration/removal.

Avoid implementing a generalized framework before proving the concrete feature.

### Step 6 — Add observability

Provide enough information to debug:
- ability activation failure reason;
- effect application success/failure;
- active effect handle or identity where useful;
- stack count and remaining duration;
- source and target;
- attribute before/after values;
- relevant tags;
- server/client role and prediction outcome.

Use Unreal's Gameplay Debugger, logging, and project debug UI where appropriate. Avoid shipping noisy logs.

### Step 7 — Test the lifecycle, not only the happy path

At minimum test:
- valid application;
- invalid target;
- immunity;
- duration expiration;
- early removal;
- reapplication;
- stack/refresh policy;
- target death;
- source death or despawn;
- cleanse/dispel;
- overlapping modifiers;
- server/client replication;
- prediction rejection if prediction is used;
- cleanup of cues, tasks, and delegates.

### Step 8 — Document the contract

Document:
- what the feature does;
- which tags it reads/grants;
- which attributes it reads/modifies;
- which GE assets it applies;
- stacking and duration semantics;
- authority rules;
- removal rules;
- extension points;
- test cases.

## 7. Common feature patterns

### Pattern A — Simple temporary buff

Requirement: increase attack by 20% for 8 seconds.

Use:
- Duration Gameplay Effect;
- attack attribute modifier;
- appropriate stacking/refresh policy;
- optional granted tag for UI or ability rules;
- optional Gameplay Cue.

No new ability is required if another system applies the buff and no activation lifecycle is needed.

### Pattern B — Active shield ability

Requirement: player activates a shield for 3 seconds, with a 12-second cooldown.

Use:
- Gameplay Ability for activation and action lifecycle;
- cooldown GE;
- duration GE for shield state/absorption representation;
- tag such as `State.Shielded` if other systems need to query it;
- Gameplay Cue for shield visuals;
- dedicated absorption logic if the shield is more complex than a simple attribute modifier.

### Pattern C — Poison debuff

Requirement: target takes damage periodically for a finite duration.

Use:
- Duration + Periodic GE;
- damage GE or execution calculation if the damage formula needs it;
- granted status tag;
- stacking/refresh policy;
- optional cue.

### Pattern D — Passive equipment bonus

Requirement: equipped armor grants +15 armor until unequipped.

Use:
- Infinite GE applied when equipped;
- remove the active effect when unequipped;
- equipment system owns equip/unequip lifecycle.

Do not create a continuously active ability just to hold the passive bonus unless the passive also has action/event behavior.

### Pattern E — Stun

Requirement: target cannot activate movement or attack abilities for 1.5 seconds.

Use:
- Duration GE;
- granted tag `State.Stunned`;
- ability tag blocking/cancel rules;
- hit reaction ability or event if required;
- Gameplay Cue for presentation.

The GE owns the status duration. Abilities own their activation restrictions. The character movement system may need explicit integration if stun must stop movement immediately.

### Pattern F — Damage formula

Requirement: damage depends on attack power, armor, resistance, and damage type.

Use:
- damage GE spec;
- effect context and set-by-caller data for relevant inputs;
- execution calculation for contextual formula;
- Health Attribute Set for health invariants and post-execution reaction.

Avoid duplicating the formula in every weapon or ability.

## 8. Anti-patterns

Avoid:
- direct `SetHealth` calls scattered across abilities when the change should be an effect;
- manually adding and subtracting temporary attribute deltas;
- implementing duration tracking with unrelated timers when a GE naturally owns the duration;
- putting damage logic in Gameplay Cue code;
- using tags to represent numeric quantities;
- creating an Attribute for every temporary local variable;
- creating a custom Ability Task without checking existing tasks;
- adding a Gameplay Ability to every passive effect;
- relying on default stacking behavior without testing it;
- assuming client prediction works for all GE execution paths;
- making a client the authority for damage or rewards;
- coupling UI directly to internal GE implementation details when a stable tag/attribute/effect-observation interface is available.

## 9. Definition of done

A GAS feature is ready when:
- behavior and edge cases are written down;
- the selected primitives match the feature's semantics;
- duration, periodic, stacking, and removal behavior are explicit;
- source/target/context data are correct;
- attribute invariants remain valid;
- tags are granted and removed correctly;
- abilities end/cancel cleanly;
- presentation is separate from authoritative state;
- multiplayer authority and replication are verified;
- automated or repeatable tests cover lifecycle edge cases;
- the implementation follows the project's existing naming and folder conventions.

## 10. Prompt template for a coding LLM

Use this template when delegating a GAS feature:

```text
You are implementing a feature in an existing Unreal Engine project that uses GAS.

Before coding:
1. Inspect the project's existing ASC, Attribute Sets, base Gameplay Ability classes,
   Gameplay Effects, tag taxonomy, execution calculations, Ability Tasks, Gameplay Cues,
   and tests.
2. Identify the engine version and follow the APIs already used by the project.
3. Describe the feature lifecycle and edge cases.
4. Use the GAS decision tree to choose the smallest appropriate set of primitives.
5. Reuse existing project conventions and assets. Do not introduce duplicate abstractions.

Feature:
[Describe observable gameplay behavior.]

Requirements:
- Activation:
- Targeting:
- Attributes read:
- Attributes modified:
- Tags required/granted/blocked:
- Duration and periodic timing:
- Stacking/reapplication:
- Removal/cleanse/death/respawn:
- Source and target semantics:
- Presentation:
- Multiplayer authority:
- Prediction:
- Acceptance tests:

Deliver:
1. A short design decision explaining why each GAS primitive is used.
2. The exact files/assets to add or modify.
3. The implementation.
4. Tests for normal flow and lifecycle edge cases.
5. A concise summary of networking and replication assumptions.

Do not create new Attributes, custom Ability Tasks, execution calculations, or base classes
unless the requirements justify them. Do not put authoritative gameplay logic in UI or
Gameplay Cue code. Do not assume prediction support without verifying the execution path.
```

## 11. References

- Epic Games — [Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-ability-system-for-unreal-engine)
- Epic Games — [Understanding the Gameplay Ability System](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system)
- Epic Games — [Gameplay Effects](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-effects-for-the-gameplay-ability-system-in-unreal-engine)
- Epic Games — [Gameplay Abilities](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-abilities-in-unreal-engine)
- Epic Games — [Abilities in Lyra](https://dev.epicgames.com/documentation/en-us/unreal-engine/abilities-in-lyra-in-unreal-engine)
- Tranek — [GASDocumentation](https://github.com/tranek/GASDocumentation) (community reference; verify version compatibility)
