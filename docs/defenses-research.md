# Where the list of what protects players comes from

ForeverLogs has a catalog of everything that protects players, helps them to survive or puts them at risk. The view "Survivability" of a fight uses it. [The list](defenses.md) shows all of it, with counts for each class and each kind. This report tells where the entries come from, how sure they are, what is missing, and how to add one.

The research ended on 1 January 2027, with build 1.60.1.71619 of the game from 22 December 2026. The catalog then had 423 effects with the IDs of 915 spells and 285 items. Local logs had shown 144 of the effects.

## Sources

- **The data of the game,** build 1.60.1.71619 of 22 December 2026, from [wago.tools](https://wago.tools/db2/SpellEffect?product=wowf). It has every ID, and what each spell does: its effects, amounts, schools, durations, cooldowns, charges and ranks. It also tells which spell starts which other one, and which items, sets, enchantments and talents have them.
- **[Wowhead](https://www.wowhead.com/forever),** but only its tooltips for World of Warcraft Forever, on 1 January 2027. They tell whether an item is in the game, and have the text that a player sees.
- **Seven combat logs** of raids in Barrow Deeps, Hyjal Summit and Onyxia's Lair, with 80 tries from 14 to 30 December 2026, all from an English game. They tell which IDs the log really has, what it calls them, and what it never shows. They have real names, so they are not in this repository.
- **Blizzard's forum thread ["WoW: Forever Hotfixes"](https://us.forums.blizzard.com/en/wow/t/2403040),** with the changes from 6 November to 18 December 2026. Wherever it had a number for something in the catalog, the data of the game had the same one. So the build has these changes.
- **Guides for tanks,** to find out what is missing: those of Method for [warriors](https://www.method.gg/wow-forever/class-guides/protection-warrior) (26 December 2026), [paladins](https://www.method.gg/wow-forever/class-guides/protection-paladin) (1 January 2027) and [druids](https://www.method.gg/wow-forever/class-guides/feral-tank-druid) (11 December 2026), and two more for warriors from [Warcraft Tavern](https://www.warcrafttavern.com/forever/guides/protection-warrior/) and [wow.gg](https://wow.gg/guides/wow-forever-protection-warrior) (21 December 2026). They name about 60 abilities and consumables and 74 items. The catalog has everything of these that protects.

The catalog only has facts from these sources: IDs, names and numbers. It has no text, picture or code of them. Nothing of a local log left the computer for this research.

These tables of the game have most of the answers: `SpellName`, `Spell`, `SpellEffect`, `SpellMisc`, `SpellDuration`, `SpellCooldowns`, `SpellCategories`, `SpellAuraOptions`, `ItemSparse`, `ItemXItemEffect`, `ItemEffect`, `ItemSet`, `ItemSetSpell`, `SpellItemEnchantment`, `SkillLineAbility`, `TraitDefinition`, `TraitNodeEntry`, `TraitNodeXTraitNodeEntry` and `TraitNode`.

### What could not be read

- Icy Veins, Mobalytics, Conquest Capped, Destructoid and the guides of Wowhead refuse automated requests.
- Some long pages came back shortened, such as parts of the guides of Method. Of the hotfixes before 19 November, only a summary could be read.
- No log was from a game in another language, and none had a fight outside of the three raids.

## How sure an entry is

Each entry tells how sure its mechanic is. What a single log shows is separate from that: the view marks on its own if the start or the end of an effect is not in the log.

- **In a log** (`isInLogs`): the data of the game has it, and a local log has shown it. `make check-logs` also compares the name that an English log has for it.
- **Game data:** only the data of the game has it. The IDs are right, but no log has shown yet which of them it writes. This is so for most items, because nobody in the local logs had them.
- **Not clear** (`doubt`): the sources disagree, or the log must have an ID that nobody knows yet. These entries have a sentence about that: Pierce Armor and the Enrage of Khalith, where the data and the text of the game disagree; Defender of the Timbermaw, Defender of the Barkskin and the Parachute-Priest Pager, whose helpers heal with spells of their own; and the First Aid Kit and the Enchanted Lute of a camp, which give nothing next to the buff of a class.

An entry has no number if the data does not have it. For a talent with several ranks, the data only has the value of one rank.

### How an ID was found

A name is not enough, because many spells share one. So each ID follows the links of the data:

1. An item leads to its effects, and each effect to a spell. Its trigger type tells if the player uses it, if it works all the time, or if a hit starts it.
2. That spell often only starts another one. The last spell of this chain has the aura, the shield or the heal that the log shows. The ones before it are the `triggers` of the entry.
3. A talent, a set or an enchantment leads to its spell in the same way.

Of 787 items with an effect that could protect, 472 are in the game. Wowhead does not have 192 of them for World of Warcraft Forever, and 123 are only left from Season of Discovery. The same goes for spells: an ID in the data does not prove that a player can have it.

## What counts

The catalog has everything that makes a hit smaller or less likely, gives health back at the right moment, prevents a death or brings back from one, ends a stun or a fear, makes enemies lose interest, or weakens an enemy. It also has the risks: more damage taken, less armor, resistance or healing, and debuffs that forbid to get a protection again. It has all classes and their pets, because anybody can protect a tank.

It leaves out on purpose:

- **Ordinary heals of healers.** The view shows all healing anyway. Heals of this kind are in the catalog only if they are more than that, such as Lay on Hands or a healthstone.
- **Interrupts, silences, stuns, other crowd control and dispels,** and what makes stuns or fears shorter, such as Iron Will. The casts of a fight have them.
- **Counterattacks,** such as Retribution Aura, Retaliation or Reckoning.
- **Less threat** from everything that somebody does, as some talents give. What makes enemies lose interest at once is in, such as Fade.
- **Spirit of Redemption,** because the priest is dead. The view counts that as the death.
- **Plain stats** of items, enchantments, food and buffs, such as Stamina, armor or Blessing of Kings. Only the buffs with a lot of Stamina are in, such as Power Word: Fortitude.
- **What only changes another ability,** such as Improved Shield Wall or Frost Warding.
- **World buffs,** such as Warchief's Blessing or Rallying Cry of the Dragonslayer. The log shows them, but the game says that they have no effect in a raid instance.
- **Curse of Recklessness,** because it no longer makes the enemy hit harder, as it did in Classic.

## What the log does not show

[The list](defenses.md#what-the-log-does-not-show) names what the log has nothing about, and what it only tells the start of. The data of the game tells this in advance: if `SpellMisc` has the bit `0x100` in its first field of attributes, the log never has an aura of that spell.

- The log has no cast of Feign Death. It only has a death of somebody who is not dead. All players with such a death in the local logs were hunters, and had at least 34 seconds until the next one, which fits the cooldown. So the view takes these deaths for the cast.
- A totem has its cast in the log, but not who was near it. So the view only says that somebody set it up.
- A Soulstone and Reincarnation leave no line when they bring somebody back.
- An effect from before the pull has no start in the log. The view marks that, and also an end that is missing.
- The log does not tell how much damage an armor buff, a talent or a lower chance to hit prevented. So the site never gives such a number.

## What is still open

### Effects without a known source

The data has these, and they would protect players. But no item, talent or other spell leads to them, and no local log has them. They are not in the catalog:

| Spell                 | ID      | What it would do                                                             |
| --------------------- | ------- | ---------------------------------------------------------------------------- |
| Mark of Ala'ro        | 1307370 | 1,000 armor, 500 health and 50 fire, frost and nature resistance for 2 hours |
| Royal Mandate         | 1288016 | 800 armor for 20 seconds                                                     |
| Preternatural Evasion | 1287801 | 10% more chance to dodge for 10 seconds                                      |
| Axe Pin               | 1309718 | 100 armor and resistances, and attackers can get stunned                     |
| Highland Venom        | 1316489 | An enemy deals 20% less damage for 10 minutes                                |

### Left from Season of Discovery

The data still has many abilities of that season. None of these is in the current talents, and no local log has one, so they are not in the catalog. If a log ever does, `make unknown-effects` lists it:

- **Druid:** Survival Instincts 408024
- **Hunter:** Chimera Shot - Scorpid 409495
- **Mage:** Regeneration 401417, Rewind Time 401462, Mass Regeneration 412510
- **Paladin:** Divine Sacrifice 407804, Sacred Shield 412019, Divinity 1224692
- **Priest:** Pain Suppression 402004, Power Word: Barrier 425207, Dispersion 425294
- **Rogue:** Blade Dance 400012, Just a Flesh Wound 400014, Rolling with the Punches 400015 and 400016, Main Gauche 424919, Numbing Poison 439472, Atrophic Poison 439473, Cloak of Shadows 462873
- **Shaman:** Earth Shield 408514 and 408519, Shield Mastery 408524, Spirit of the Alpha 408696, Ancestral Guidance 409324, Healing Rain 415236, Decoy Totem 425874
- **Warlock:** Fel Armor 403619, Metamorphosis 403789, Dance of the Wicked 412798, Demonic Grace 425463, Vengeance 426195
- **Warrior:** Enraged Regeneration 402913, Commanding Shout 403215, Intervene 403437, Rallying Cry 426490
- **Enchantments:** Mark of Blood 7880, Grand Crusader 7940, Grand Inquisitor 7943

There is one exception: the set bonus Warrior's Resolve 450589 comes from that season too, but the local logs have its heals.

### For later

- No log has confirmed most of the items yet. Each new raid can change that.
- The hunters and rogues in the local logs used only a few of their abilities. So the rest of these only comes from the data of the game.
- What bosses do to the raid is complete only for the fights in the local logs. For other bosses, it comes from guides and the data of the game.

## Add an effect

Let us say that raids find a new trinket, the Charm of the Oak. It is invented, as are all of its IDs.

1. **Find what the log has.** This lists everything with that text in its name that the catalog does not have, with its ID and how often which event was there. It never prints the name of a player. Use a part of the name that the effect has in the log, which can differ from that of the item, or leave out `FIND` to see all:

   ```bash
   make unknown-effects FIND=bark
   ```

   ```text
   Shields that absorbed damage of players: 1
     1400002  Bark Skin: 14 SPELL_ABSORBED
   Auras that players got from friends or from themselves: 1
     1400002  Bark Skin: 15 SPELL_AURA_APPLIED, 15 SPELL_AURA_REMOVED
   ```

2. **Find where it comes from.** In the tables of the game, `ItemXItemEffect` and `ItemEffect` lead from the item 290001 to the spell 1400001. In `SpellEffect`, that spell starts 1400002, which has the shield. Compare both with Wowhead. If you do not have a log yet, this step alone gives the IDs.

3. **Add it** to the file of its origin in [src/app/defenses/data](../src/app/defenses/data), here `items.ts`. [defense.ts](../src/app/defenses/defense.ts) explains each field:

   ```typescript
   {
     key: 'charm-of-the-oak',
     name: 'Charm of the Oak',
     spellNames: ['Bark Skin'],
     scope: 'self',
     activation: 'proc',
     effects: [{ kind: 'absorb', points: 450 }],
     auras: [1400002],
     triggers: [1400001],
     items: [290001],
     seconds: 15,
     cooldown: 45,
     isInLogs: true,
   },
   ```

4. **Check it.** The first command tests the rules of the catalog, such as that each ID belongs to a single entry. The second one writes the list again, and the third one asks Wowhead for the names of the new icons. Then the trinket must be gone from the unknown effects, and `make check-logs` compares its name with your logs:

   ```bash
   npx ng test --watch=false --include='src/app/defenses/**/*.spec.ts'
   make defense-list
   make spell-icons
   make unknown-effects FIND=bark
   make check-logs
   ```

5. **Look at it.** Open a try with it under "Survivability". The trinket must be in the row "Items", and a hit that it absorbed must name it.

Leave out what you do not know: an entry without `seconds` is fine, a guess is not. If something is not clear, write a sentence in `doubt`.

To test the way from the log to the entry without a log, put this into a file such as `src/app/survival-analysis/charm.spec.ts`, and run it with `npx ng test --watch=false --include='**/charm.spec.ts'`:

```typescript
import { BOSS, hit, MAGE, unit } from '../combat-log/testing/invented-log';
import { after, inventRaid } from '../player-analysis/testing/invented-raid';
import { openSurvival } from './survival-record';

it('has the charm at a hit', () => {
  const [mage, boss] = [unit(MAGE), unit(BOSS)];
  const bark = (change: string) =>
    `SPELL_AURA_${change},${mage},${mage},1400002,"Bark Skin",8,BUFF,450`;
  const { fight } = inventRaid([
    after(5, bark('APPLIED')),
    after(6, hit(boss, mage)),
    after(20, bark('REMOVED')),
    after(21, hit(boss, mage)),
  ]);
  const { covers } = openSurvival(fight).findPlayer(MAGE);
  const names = covers.map(({ active }) => active.map(({ influence }) => influence.defense?.key));
  expect(names).toEqual([['charm-of-the-oak'], []]);
});
```

Do not commit this test, because the next correction of an ID would break it. If the effect needs something that no entry has yet, add it to `defense.ts` in a way that others can use too, and test that with the invented catalog of [invented-survival.ts](../src/app/survival-analysis/testing/invented-survival.ts).

## Check the catalog after an update of the game

1. Record a raid, and run `make check-logs` with the new log. It fails if a spell of the catalog has another name there. It also lists what the log confirms for the first time: add `isInLogs` to these.
2. Run `make unknown-effects`. Look first at the shields and at the auras from friends, which protect most likely.
3. Read the hotfixes since the date at the top of this report, and compare the numbers.
4. Compare the tables of the new build with those of the last one, at least `SpellEffect`, `ItemEffect` and the talents, and correct what changed.
5. Change the date and the build at the top of this report.
