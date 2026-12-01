# Agent decision schema

Every controller (language model, traditional AI, mock) returns the same structure, defined with zod in `src/shared/decision.ts`. For Claude the same schema is also sent as a JSON-schema output constraint. Other providers get JSON mode, and every reply is parsed leniently (code fences and surrounding prose are tolerated) and then validated strictly.

```jsonc
{
  "thought": "The settlement has become overcrowded and food supplies are falling. I should discuss a second farming camp.",
  "emotion": "concerned",
  "shortTermGoal": "Discuss food shortages with the leader",
  "longTermGoal": "Establish a stable agricultural settlement",
  "action": { "type": "talk", "target": "agent_024", "message": "Have you considered establishing another camp near the river?" },
  "then": [ { "type": "gather", "resource": "wood", "quantity": 10 } ],          // optional, ≤ 4
  "reconsiderWhen": ["conversation_completed", "immediate_threat", "critical_hunger"], // optional
  "combatStance": "flee",                       // automatic reaction if attacked before the next decision
  "relationshipNotes": [ { "agentId": "agent_024", "trust": 5, "note": "Seems fair-minded" } ], // optional, deltas clamped to ±20
  "remember": "Ask about the river camp again tomorrow."                          // optional note to self
}
```

`thought` is a character rationale written by the model for observers. It is **not** the model's hidden chain of thought, and the interface says so wherever it is displayed.

## Validation pipeline

1. **Parse:** extract the first JSON object, normalising common slips such as numbers given as strings.
2. **Schema:** zod validation (types, enums, lengths). Failure → the response is recorded as `invalid`, the agent is told "Your previous response could not be used: …" and decides again after the minimum gap.
3. **World validation:** when an action starts, `beginAction()` checks it against authoritative state and the agent's own knowledge. Does the item exist, does the agent have it, does the agent know that place, person or structure, is the target alive, is the ground buildable? Errors are returned in words.
4. **Execution:** `stepTask()` re-checks conditions every tick (target moved away, materials gone, campfire went out…) and fails gracefully with feedback.

Models cannot create items, move instantly, modify state directly, or claim an action happened. Only the simulation changes the world.

## Reconsideration triggers

`task_completed, task_failed, conversation_completed, message_received, immediate_threat, attacked, critical_hunger, critical_thirst, low_health, exhausted, new_agent_nearby, proposal_received, nightfall, morning, item_received, ally_in_danger, death_witnessed, supply_drop, season_change`. Attacks, messages addressed to the agent, proposals and critical needs always trigger reconsideration. The others do so when the agent listed them, or as the simulation decides is relevant (for example a task completing).

## Actions

Parameters are flat fields on the `action` object. Ids must be copied from the situation report.

| Action | Parameters | Notes |
|---|---|---|
| `move_to` | `x,y` or `landmark` or `target` | Only known places/people; walks along a path |
| `explore` | `direction`, `quantity` (distance) | Picks the least-explored direction if omitted |
| `follow` | `target`, `minutes` | |
| `flee` | `target` | Runs away from a threat |
| `wait` / `guard` | `minutes` (+ `x,y`/`target` for guard) | Guards on a watchtower see further and raise alerts |
| `hide` | `minutes` | Moves to the best cover within ~7 tiles (forest, trees, bushes) and keeps still; much harder to spot |
| `continue` | — | Keep doing the current task |
| `gather` | `resource` (wood, stone, metal_ore, sulfur_ore, hq_ore, berries, herbs, wheat, scrap), `quantity` | Uses known sources; ore needs a pickaxe, high-grade ore a metal pickaxe or jackhammer; the best tool carried sets the speed |
| `drink` / `collect_water` | — | Fresh water, a well, or a rain collector holding water; canteen needed to carry water |
| `eat` | `item`, `quantity` | Raw meat/fish may cause illness |
| `hunt` | `target` (animal id or kind) | |
| `fish` | `minutes` | Better with a rod or spear |
| `sleep` | `target` (shelter id), `minutes` | Shelter improves rest and protects from cold |
| `craft` | `item` (item or recipe id), `quantity` | Recipes in the system prompt, grouped by station: anywhere, lit campfire, furnace, workshop, advanced workshop, engineering bench (a better bench covers lower ones). See [ITEMS.md](ITEMS.md) |
| `treat` | `target` (agent or `self`), `item` | Bandage stops bleeding; medicine cures illness; medkit does both and heals a lot; syringe heals fast |
| `search` | `target` (container id) | Ruins' containers; finite |
| `loot` / `pick_up` | `target`, `item` | Bodies and dropped items |
| `drop`, `equip` | `item`, `quantity` | Equip a weapon, a body armour or a head armour (three slots) |
| `store` / `take` | `target` (storage id), `items` | Taking from storage that is not yours or your group's is theft |
| `plant` / `harvest` | `target` (farm id) | Planting needs 2 seeds; crops take about 2 days |
| `add_fuel` | `target` (campfire id) | 2 wood ≈ 1 day of burning |
| `build` | `structure`, `x,y`, `forGroup`, `text`; walls/fences also `x2,y2` | Places a construction site, delivers materials, works |
| `contribute` | `target` (site id) | Anyone can help any construction |
| `repair` | `target` | |
| `upgrade` | `target` | Wood → stone → metal (multiplies durability; tougher locks) |
| `lock` | `target` | Needs a `lock` item; only owners and their group can open a locked house, storehouse, chest or gate |
| `talk` | `target`, `message` | Walks within earshot, then speaks; everyone nearby hears |
| `say` | `message` | Addressed to everyone nearby |
| `end_conversation` | `message` | |
| `give` | `target`, `items`, `message` | |
| `pay` | `target`, `item` (currency name), `quantity` | Recorded currency only |
| `offer_trade` | `target`, `give`, `receive`, `message` | Atomic exchange if accepted; `currency:<name>` items allowed |
| `propose_agreement` | `target`, `terms`, `obligation`, `message` | Obligation types: `give_items`, `pay`, `non_aggression`, `none`; deadlines are tracked |
| `respond` | `proposalId`, `accept`, `message` | Trades, agreements, invitations |
| `share_location` | `target`, `landmark` or `x,y,text`, `message` | Recipient stores it as unverified (lies are possible) |
| `steal` | `target` (agent or storage), `item` | Contested; can be noticed and witnessed |
| `create_group` | `name`, `text` (purpose), `value` (leader/majority/consensus), `kind` (open/any_member/leader/vote) | |
| `invite_to_group` / `join_group` / `leave_group` | `target` / `target` (group id) / `text` | Admission follows the group's policy |
| `group_propose` | `kind`, `text`, `target`, `value`, `role`, `quantity` | Kinds: rule, repeal_rule, set_leader, expel, admit, assign_role, decision_rule, admission_policy, describe, rename, relation, issue_currency, grant_currency, dissolve |
| `vote` | `proposalId`, `vote` | Resolved by the group's own decision rule |
| `attack` | `target` (agent/animal), `mode` (until_surrender, until_dead, single) | |
| `attack_structure` | `target` | Breaks walls, gates, anything (breaking tools help); rocket and grenade launchers fire from range; incendiary and explosive rounds damage buildings |
| `throw` | `item` (molotov, tin_bomb, pipe_grenade, incendiary_grenade, frag_grenade, smoke_grenade, flare), `target` (agent/animal/structure) or `x,y` | Thrown up to ~6 tiles, less accurate with distance; splash damage; fire burns wooden buildings; smoke hides everyone inside; flares light an area |
| `force_open` | `target` | Breaks a lock over time; noisy, owners nearby are alerted |
| `blast` | `target`, `item` (satchel_charge, breaching_charge, demolition_charge) | Plants an explosive; it goes off ~8 minutes later, wrecking structures and hurting anyone within 3 tiles |
| `surrender` | `target`, `message` | |

## Reflection schema (nightly, full-memory LLM agents)

```json
{ "summary": "...", "beliefs": ["..."], "longTermGoal": "...", "selfImage": "...", "impressions": [{ "agentId": "agent_012", "note": "..." }] }
```
