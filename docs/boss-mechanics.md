# What ForeverLogs knows about each boss

`make boss-list` writes this list from the files in [src/app/mechanics](../src/app/mechanics). Do not edit it by hand: change the file of the boss, and run the command again. The comments in these files tell more about each mechanic.

| Raid          | Boss                                                      | Encounter | Mechanics | Areas | Phases | Confirmed by a log |
| ------------- | --------------------------------------------------------- | --------- | --------- | ----- | ------ | ------------------ |
| Barrow Deeps  | [Chillhowl](#chillhowl)                                   | 3491      | 7         | 0     | 2      | Yes                |
| Barrow Deeps  | [Elder Tangleclaw](#elder-tangleclaw)                     | 3486      | 7         | 0     | 0      | Yes                |
| Barrow Deeps  | [Khalith the Dreadspinner](#khalith-the-dreadspinner)     | 3489      | 6         | 0     | 0      | Yes                |
| Barrow Deeps  | [Well of Sorrow](#well-of-sorrow)                         | 3483      | 6         | 2     | 0      | Yes                |
| Barrow Deeps  | [Amethrax](#amethrax)                                     | 3484      | 5         | 1     | 2      | Yes                |
| Barrow Deeps  | [Del'lynar Songwood](#dellynar-songwood)                  | 3487      | 8         | 0     | 0      | Yes                |
| Barrow Deeps  | [Torment of the Sayaad](#torment-of-the-sayaad)           | 3485      | 6         | 2     | 0      | Yes                |
| Barrow Deeps  | [Sonya Darkhallow](#sonya-darkhallow)                     | 3490      | 11        | 3     | 3      | Yes                |
| Barrow Deeps  | [Umbrinoth](#umbrinoth)                                   | 3488      | 11        | 2     | 0      | Yes                |
| Hyjal Summit  | [Bandalar](#bandalar)                                     | 3337      | 4         | 0     | 0      | **Not yet**        |
| Hyjal Summit  | [Council of Thorns](#council-of-thorns)                   | 3347      | 14        | 0     | 0      | **Not yet**        |
| Hyjal Summit  | [Nythus the Dreambound](#nythus-the-dreambound)           | 3348      | 7         | 0     | 0      | **Not yet**        |
| Hyjal Summit  | [Gharalis the Abyssal](#gharalis-the-abyssal)             | 3345      | 6         | 1     | 2      | Yes                |
| Hyjal Summit  | [Kathris the Haunted](#kathris-the-haunted)               | 3346      | 10        | 2     | 2      | Yes                |
| Hyjal Summit  | [Old Gloomlurker](#old-gloomlurker)                       | 3338      | 4         | 1     | 0      | Yes                |
| Hyjal Summit  | [Ancient of Decay](#ancient-of-decay)                     | 3344      | 5         | 1     | 2      | Yes                |
| Hyjal Summit  | [Time-Lost Battalion](#time-lost-battalion)               | 3339      | 12        | 1     | 3      | Yes                |
| Hyjal Summit  | [Sylvestris and Stormwraith](#sylvestris-and-stormwraith) | 3340      | 7         | 2     | 3      | Yes                |
| Hyjal Summit  | [Priestess of the Eclipse](#priestess-of-the-eclipse)     | 3341      | 10        | 6     | 4      | Yes                |
| Hyjal Summit  | [The Restoration of Ala'ro](#the-restoration-of-alaro)    | 3342      | 11        | 1     | 2      | Yes                |
| Hyjal Summit  | [Tracker Stillwind](#tracker-stillwind)                   | 3343      | 10        | 1     | 2      | Yes                |
| Hyjal Summit  | [The Wild King](#the-wild-king)                           | 3349      | 12        | 0     | 0      | **Not yet**        |
| Onyxia's Lair | [Onyxia](#onyxia)                                         | 1084      | 14        | 4     | 3      | Yes                |

A boss counts as confirmed once logs have most of its mechanics. What they do not have yet comes from guides, whose IDs can be wrong. A boss that is not confirmed has neither areas nor phases, because only logs can confirm those.

## How to read the tables

- **Mechanic:** its name leads to the spell on Wowhead.
- **In the log:** what tells that it happens, with the IDs of the spells. A debuff is always on a player.
- **Hits:** the IDs of its damage. They often differ from the ID of the cast.
- **Tank buster:** the hits that an enemy aims at the tank, and that take at least a fifth of the health of most tanks. The survivability view points them out.
- **Who can avoid it:** who takes none of these hits by standing and moving well. The site counts them as avoidable damage. This is empty if nobody can avoid them, or if that also depends on others, such as somebody who has to dispel or interrupt.
- **In the replay:** what the drawing of the room shows. The journal tells about every mechanic.

## Barrow Deeps

### Chillhowl

Encounter 3491, from [chillhowl.ts](../src/app/mechanics/barrow-deeps/chillhowl.ts).

| Mechanic                                                             | In the log               | Hits             | Tank buster | Who can avoid it | In the replay       |
| -------------------------------------------------------------------- | ------------------------ | ---------------- | ----------- | ---------------- | ------------------- |
| [Rime Slam](https://www.wowhead.com/forever/spell=1302623)           | Cast 1302623             | 1302623          | 1302623     |                  | Only in the journal |
| [Bitter Cold](https://www.wowhead.com/forever/spell=1302609)         | Debuff 1302609           |                  |             |                  | Who carries it      |
| [Stalagmite Upheaval](https://www.wowhead.com/forever/spell=1302987) | Cast 1302987             | 1302989, 1305105 |             |                  | Only in the journal |
| [Snowlder Toss](https://www.wowhead.com/forever/spell=1302770)       | Cast 1302770             | 1302846          |             | Everybody        | Who gets hit        |
| [Frigid Squall](https://www.wowhead.com/forever/spell=1302882)       | Aura 1302882 of an enemy | 1311628          |             |                  | Only in the journal |
| [Furious Smash](https://www.wowhead.com/forever/spell=1304936)       | Cast 1304936             | 1304936          |             | Everybody        | Who gets hit        |
| [Snowdrift](https://www.wowhead.com/forever/spell=1305338)           | Only its hits            | 1305338          |             | Everybody        | Who gets hit        |

| Phase         | Starts when                          |
| ------------- | ------------------------------------ |
| Chillhowl     | The fight starts                     |
| Frigid Squall | An enemy gets aura 1302882           |
| Chillhowl     | No enemy has aura 1302882 any longer |

### Elder Tangleclaw

Encounter 3486, from [elder-tangleclaw.ts](../src/app/mechanics/barrow-deeps/elder-tangleclaw.ts).

| Mechanic                                                            | In the log               | Hits    | Tank buster | Who can avoid it | In the replay       |
| ------------------------------------------------------------------- | ------------------------ | ------- | ----------- | ---------------- | ------------------- |
| [Chain Lightning](https://www.wowhead.com/forever/spell=1302131)    | Cast 1302131             | 1302131 |             |                  | Only in the journal |
| [Summon Totem](https://www.wowhead.com/forever/spell=1298801)       | Cast 1298801             |         |             |                  | Only in the journal |
| [Totemic Resurgence](https://www.wowhead.com/forever/spell=1302496) | Cast 1302496             |         |             |                  | Only in the journal |
| [Crushing Waters](https://www.wowhead.com/forever/spell=1301177)    | Debuff 1301177           | 1301177 |             |                  | Who carries it      |
| [Flame Nova](https://www.wowhead.com/forever/spell=1298920)         | Only its hits            | 1298920 |             |                  | Only in the journal |
| [Furious Assault](https://www.wowhead.com/forever/spell=1298962)    | Aura 1298962 of an enemy |         |             |                  | Only in the journal |
| [Call of the Earth](https://www.wowhead.com/forever/spell=1299020)  | Aura 1299020 of an enemy |         |             |                  | Only in the journal |

### Khalith the Dreadspinner

Encounter 3489, from [khalith.ts](../src/app/mechanics/barrow-deeps/khalith.ts).

| Mechanic                                                         | In the log                                 | Hits    | Tank buster | Who can avoid it | In the replay                       |
| ---------------------------------------------------------------- | ------------------------------------------ | ------- | ----------- | ---------------- | ----------------------------------- |
| [Fixate](https://www.wowhead.com/forever/spell=1308207)          | Debuff 1308207                             |         |             |                  | Who carries it<br>Line to the enemy |
| [Coiled Gallows](https://www.wowhead.com/forever/spell=1308194)  | Cast 1308194 at a player, goes on for 10 s |         |             |                  | Who carries it                      |
| [Dreadful Pierce](https://www.wowhead.com/forever/spell=1292327) | Cast 1292327                               | 1292327 | 1292327     |                  | Only in the journal                 |
| [Ruinous Blight](https://www.wowhead.com/forever/spell=1292328)  | Debuff 1292328                             | 1292328 |             |                  | Who carries it                      |
| [Enrage](https://www.wowhead.com/forever/spell=1311115)          | Aura 1311115 of an enemy                   |         |             |                  | Only in the journal                 |
| [Berserk](https://www.wowhead.com/forever/spell=26662)           | Aura 26662 of an enemy                     |         |             |                  | Only in the journal                 |

### Well of Sorrow

Encounter 3483, from [well-of-sorrow.ts](../src/app/mechanics/barrow-deeps/well-of-sorrow.ts).

| Mechanic                                                            | In the log                                                                             | Hits    | Tank buster | Who can avoid it | In the replay                                                                         |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------- | ----------- | ---------------- | ------------------------------------------------------------------------------------- |
| [Power Overwhelming](https://www.wowhead.com/forever/spell=1293537) | Debuff 1293537                                                                         | 1293537 |             |                  | Who carries it<br>Circle with a radius of 9.5 yards around the player<br>Who gets hit |
| [Summon Tears](https://www.wowhead.com/forever/spell=1293400)       | Cast 1293400                                                                           |         |             |                  | Only in the journal                                                                   |
| [Fel Drenched](https://www.wowhead.com/forever/spell=1311670)       | Where an enemy casts 1311670, active after 2 s, gone when it takes debuff 1293537 away |         |             |                  | Helpful circle with a radius of 6.5 yards on the ground                               |
| [Hydraulic Press](https://www.wowhead.com/forever/spell=1293599)    | Cast 1293599                                                                           | 1293599 | 1293599     |                  | Only in the journal                                                                   |
| [Merciless Flood](https://www.wowhead.com/forever/spell=1293569)    | Cast 1293569                                                                           | 1293569 |             |                  | Only in the journal                                                                   |
| [Violent Swell](https://www.wowhead.com/forever/spell=1293604)      | Cast 1293604                                                                           | 1293604 |             |                  | Only in the journal                                                                   |

### Amethrax

Encounter 3484, from [amethrax.ts](../src/app/mechanics/barrow-deeps/amethrax.ts).

| Mechanic                                                             | In the log    | Hits    | Tank buster | Who can avoid it                 | In the replay                                                            |
| -------------------------------------------------------------------- | ------------- | ------- | ----------- | -------------------------------- | ------------------------------------------------------------------------ |
| [Geode Pulse](https://www.wowhead.com/forever/spell=1305867)         | Cast 1305867  | 1305867 |             |                                  | Only in the journal                                                      |
| [Amethyst Attunement](https://www.wowhead.com/forever/spell=1304518) | Cast 1304518  |         |             |                                  | Only in the journal                                                      |
| [Crystal Breaker](https://www.wowhead.com/forever/spell=1322304)     | Cast 1322304  | 1322304 | 1322304     | Everybody but the enemy's target | Cone of 43 yards in front of the enemy, 30° to each side<br>Who gets hit |
| [Amethyst Expulsion](https://www.wowhead.com/forever/spell=1305127)  | Cast 1305127  |         |             |                                  | Only in the journal                                                      |
| [Unstable Amethyst](https://www.wowhead.com/forever/spell=1306262)   | Only its hits | 1306262 |             | Everybody                        | Who gets hit                                                             |

| Phase           | Starts when            |
| --------------- | ---------------------- |
| Geode Pulse     | The fight starts       |
| Crystal Breaker | An enemy casts 1304518 |
| Geode Pulse     | An enemy casts 1305127 |

### Del'lynar Songwood

Encounter 3487, from [dellynar-songwood.ts](../src/app/mechanics/barrow-deeps/dellynar-songwood.ts).

| Mechanic                                                              | In the log                     | Hits    | Tank buster | Who can avoid it | In the replay       |
| --------------------------------------------------------------------- | ------------------------------ | ------- | ----------- | ---------------- | ------------------- |
| [Arcane Orb](https://www.wowhead.com/forever/spell=1295752)           | Cast 1295752                   | 1295764 |             |                  | Only in the journal |
| [Arcane Vulnerability](https://www.wowhead.com/forever/spell=1298674) | Debuff 1298674                 |         |             |                  | Who carries it      |
| [Arcane Cascade](https://www.wowhead.com/forever/spell=1295641)       | Only its hits                  | 1295641 |             | Everybody        | Who gets hit        |
| [Runic Tempest](https://www.wowhead.com/forever/spell=1295651)        | Debuff 1295651                 | 1295659 |             |                  | Who carries it      |
| [Inexorable Advance](https://www.wowhead.com/forever/spell=1296945)   | Cast 1296945, goes on for 10 s | 1297898 |             | Everybody        | Who gets hit        |
| [Overflowing Mana](https://www.wowhead.com/forever/spell=1297905)     | Only its hits                  | 1297905 |             | Everybody        | Who gets hit        |
| [Time Stop](https://www.wowhead.com/forever/spell=1297966)            | Cast 1297966                   |         |             |                  | Only in the journal |
| [Open Portal](https://www.wowhead.com/forever/spell=1297971)          | Cast 1297971                   |         |             |                  | Only in the journal |

### Torment of the Sayaad

Encounter 3485, from [torment-of-the-sayaad.ts](../src/app/mechanics/barrow-deeps/torment-of-the-sayaad.ts).

| Mechanic                                                           | In the log                                               | Hits    | Tank buster | Who can avoid it | In the replay                                                       |
| ------------------------------------------------------------------ | -------------------------------------------------------- | ------- | ----------- | ---------------- | ------------------------------------------------------------------- |
| [Out With a Bang](https://www.wowhead.com/forever/spell=1292397)   | Debuff 1292397 or 1292407                                | 1292406 |             |                  | Who carries it                                                      |
| [Wicked Discharge](https://www.wowhead.com/forever/spell=1292412)  | Where debuff 1292397 or 1292407 ends, active after 1.5 s | 1292412 |             | Everybody        | Circle with a radius of 10 yards on the ground<br>Who gets hit      |
| [Passion Nova](https://www.wowhead.com/forever/spell=1293180)      | Cast 1293180                                             | 1293180 |             |                  | Circle with a radius of 29.5 yards around the enemy<br>Who gets hit |
| [Primal Attraction](https://www.wowhead.com/forever/spell=1292375) | Debuff 1292375 or 1292376                                |         |             |                  | Who carries it<br>Line to the enemy                                 |
| [Love Crazed](https://www.wowhead.com/forever/spell=1309016)       | Aura 1309016 of an enemy                                 |         |             |                  | Only in the journal                                                 |
| [Ravish](https://www.wowhead.com/forever/spell=1292465)            | Cast 1292465                                             | 1292465 | 1292465     |                  | Only in the journal                                                 |

### Sonya Darkhallow

Encounter 3490, from [sonya-darkhallow.ts](../src/app/mechanics/barrow-deeps/sonya-darkhallow.ts).

| Mechanic                                                             | In the log                                     | Hits    | Tank buster | Who can avoid it | In the replay                                                       |
| -------------------------------------------------------------------- | ---------------------------------------------- | ------- | ----------- | ---------------- | ------------------------------------------------------------------- |
| [Forceful Kick](https://www.wowhead.com/forever/spell=1292753)       | Cast 1292753                                   | 1292753 |             |                  | Only in the journal                                                 |
| [Shadow Strike](https://www.wowhead.com/forever/spell=1292387)       | Debuff 1292387                                 | 1292387 |             |                  | Who carries it                                                      |
| [Fan of Knives](https://www.wowhead.com/forever/spell=1292396)       | Cast 1292396                                   | 1292396 |             |                  | Circle with a radius of 10 yards around the enemy<br>Who gets hit   |
| [Enveloping Shadows](https://www.wowhead.com/forever/spell=1292989)  | Cast 1292989, goes on for 22 s                 | 1293002 |             |                  | Only in the journal                                                 |
| [Shadow Barrage](https://www.wowhead.com/forever/spell=1305053)      | Cast 1305053                                   | 1305053 |             | Everybody        | Circle with a radius of 10.5 yards around the enemy<br>Who gets hit |
| [Shadow Pool](https://www.wowhead.com/forever/spell=1305343)         | Where an enemy casts 1305053, active after 1 s | 1305343 |             | Everybody        | Circle with a radius of 5 yards on the ground<br>Who gets hit       |
| [Trap of Night](https://www.wowhead.com/forever/spell=1305350)       | Debuff 1305350                                 |         |             |                  | Who carries it                                                      |
| [Mark of the Raven](https://www.wowhead.com/forever/spell=1310753)   | Debuff 1310753                                 | 1310753 |             | Everybody        | Who carries it<br>Line to the enemy<br>Who gets hit                 |
| [Avatar of Vengeance](https://www.wowhead.com/forever/spell=1292836) | Aura 1292836 of an enemy                       |         |             |                  | Only in the journal                                                 |
| [Shadow Sphere](https://www.wowhead.com/forever/spell=1292604)       | Cast 1292604                                   | 1292604 |             |                  | Only in the journal                                                 |
| [Assimilate](https://www.wowhead.com/forever/spell=1292832)          | Aura 1292832 of an enemy                       |         |             |                  | Only in the journal                                                 |

| Phase               | Starts when                             |
| ------------------- | --------------------------------------- |
| Sonya               | The fight starts                        |
| Enveloping Shadows  | An enemy casts 1292989                  |
| Sonya               | No player has debuff 1293002 any longer |
| Avatar of Vengeance | An enemy gets aura 1292836              |
| Sonya               | No enemy has aura 1292836 any longer    |

### Umbrinoth

Encounter 3488, from [umbrinoth.ts](../src/app/mechanics/barrow-deeps/umbrinoth.ts).

| Mechanic                                                             | In the log               | Hits             | Tank buster | Who can avoid it                 | In the replay                                                            |
| -------------------------------------------------------------------- | ------------------------ | ---------------- | ----------- | -------------------------------- | ------------------------------------------------------------------------ |
| [Infernal Slash](https://www.wowhead.com/forever/spell=1295903)      | Cast 1295903             | 1295687          |             |                                  | Cone of 32 yards in front of the enemy, 28° to each side<br>Who gets hit |
| [Mark of Doom](https://www.wowhead.com/forever/spell=1295704)        | Debuff 1295704           | 1295713, 1296053 |             |                                  | Who carries it                                                           |
| [Mark of Chaos](https://www.wowhead.com/forever/spell=1295767)       | Debuff 1295767           | 1295809          |             | Everybody but the enemy's target | Who carries it<br>Who gets hit                                           |
| [Hellfire](https://www.wowhead.com/forever/spell=1295875)            | Only its hits            | 1295875          |             | Everybody                        | Who gets hit                                                             |
| [Rain of Chaos](https://www.wowhead.com/forever/spell=1295719)       | Aura 1295719 of an enemy | 1295722          |             |                                  | Only in the journal                                                      |
| [Nether Tear](https://www.wowhead.com/forever/spell=1295984)         | Cast 1295984             |                  |             |                                  | Only in the journal                                                      |
| [Phase Explosion](https://www.wowhead.com/forever/spell=1296425)     | Cast 1296425             | 1296425          |             | Everybody                        | Circle with a radius of 10 yards around the enemy<br>Who gets hit        |
| [Fel Infusion](https://www.wowhead.com/forever/spell=1296695)        | Cast 1296695             |                  |             |                                  | Only in the journal                                                      |
| [Might of the Legion](https://www.wowhead.com/forever/spell=1295981) | Aura 1295981 of an enemy |                  |             |                                  | Only in the journal                                                      |
| [Cave In](https://www.wowhead.com/forever/spell=1295983)             | Cast 1295983             |                  |             |                                  | Only in the journal                                                      |
| [Berserk](https://www.wowhead.com/forever/spell=1289125)             | Aura 1289125 of an enemy |                  |             |                                  | Only in the journal                                                      |

## Hyjal Summit

### Bandalar

Encounter 3337, from [bandalar.ts](../src/app/mechanics/hyjal-summit/bandalar.ts). No log has confirmed it yet.

| Mechanic                                                          | In the log     | Hits    | Tank buster | Who can avoid it                 | In the replay       |
| ----------------------------------------------------------------- | -------------- | ------- | ----------- | -------------------------------- | ------------------- |
| [Wild Slash](https://www.wowhead.com/forever/spell=1250494)       | Cast 1250494   | 1250494 |             | Everybody but the enemy's target | Who gets hit        |
| [Force of Nature](https://www.wowhead.com/forever/spell=1250316)  | Cast 1250316   |         |             |                                  | Only in the journal |
| [Entangling Roots](https://www.wowhead.com/forever/spell=1250381) | Debuff 1250381 | 1250381 |             |                                  | Who carries it      |
| [Heaven's Wrath](https://www.wowhead.com/forever/spell=1250387)   | Debuff 1250387 | 1250396 |             |                                  | Who carries it      |

### Council of Thorns

Encounter 3347, from [council-of-thorns.ts](../src/app/mechanics/hyjal-summit/council-of-thorns.ts). No log has confirmed it yet.

| Mechanic                                                           | In the log                     | Hits    | Tank buster | Who can avoid it | In the replay       |
| ------------------------------------------------------------------ | ------------------------------ | ------- | ----------- | ---------------- | ------------------- |
| [Tranquility](https://www.wowhead.com/forever/spell=1280634)       | Cast 1280634                   |         |             |                  | Only in the journal |
| [Lunar Guidance](https://www.wowhead.com/forever/spell=1289135)    | Aura 1289135 of an enemy       |         |             |                  | Only in the journal |
| [Rip](https://www.wowhead.com/forever/spell=1289141)               | Debuff 1289141                 | 1289141 |             |                  | Who carries it      |
| [Tiger's Fury](https://www.wowhead.com/forever/spell=1289238)      | Aura 1289238 of an enemy       |         |             |                  | Only in the journal |
| [Empowering Roar](https://www.wowhead.com/forever/spell=1289145)   | Cast 1289145                   |         |             |                  | Only in the journal |
| [Stun](https://www.wowhead.com/forever/spell=1289143)              | Aura 1289143 of an enemy       |         |             |                  | Only in the journal |
| [Savage Guidance](https://www.wowhead.com/forever/spell=1289139)   | Aura 1289139 of an enemy       |         |             |                  | Only in the journal |
| [Moonfire](https://www.wowhead.com/forever/spell=1280468)          | Debuff 1280468                 | 1280468 |             |                  | Who carries it      |
| [Arcane Weakness](https://www.wowhead.com/forever/spell=1335345)   | Debuff 1335345                 |         |             |                  | Who carries it      |
| [Mass Insect Swarm](https://www.wowhead.com/forever/spell=1289133) | Debuff 1289133                 | 1289133 |             |                  | Who carries it      |
| [Starsurge](https://www.wowhead.com/forever/spell=1280472)         | Cast 1280472                   | 1280472 |             |                  | Only in the journal |
| [Force of Nature](https://www.wowhead.com/forever/spell=1281765)   | Cast 1281765                   |         |             |                  | Only in the journal |
| [Hurricane](https://www.wowhead.com/forever/spell=1289129)         | Cast 1289129, goes on for 30 s | 1289130 |             | Everybody        | Who gets hit        |
| [Barkskin](https://www.wowhead.com/forever/spell=1289128)          | Aura 1289128 of an enemy       |         |             |                  | Only in the journal |

### Nythus the Dreambound

Encounter 3348, from [nythus.ts](../src/app/mechanics/hyjal-summit/nythus.ts). No log has confirmed it yet.

| Mechanic                                                            | In the log               | Hits    | Tank buster | Who can avoid it                 | In the replay       |
| ------------------------------------------------------------------- | ------------------------ | ------- | ----------- | -------------------------------- | ------------------- |
| [Breath of Decay](https://www.wowhead.com/forever/spell=1315237)    | Cast 1315237             | 1315237 |             | Everybody but the enemy's target | Who gets hit        |
| [Emerald Lightning](https://www.wowhead.com/forever/spell=1296416)  | Cast 1296416             | 1270262 |             |                                  | Only in the journal |
| [Crushing Brambles](https://www.wowhead.com/forever/spell=1271000)  | Debuff 1271000           | 1271000 |             |                                  | Who carries it      |
| [Crushing Embrace](https://www.wowhead.com/forever/spell=1334278)   | Debuff 1334278           |         |             |                                  | Who carries it      |
| [Anguished Outburst](https://www.wowhead.com/forever/spell=1271091) | Only its hits            | 1271091 |             |                                  | Only in the journal |
| [Unstable Dream](https://www.wowhead.com/forever/spell=1270643)     | Cast 1270643             |         |             |                                  | Only in the journal |
| [Dreamless Waking](https://www.wowhead.com/forever/spell=1270648)   | Aura 1270648 of an enemy |         |             |                                  | Only in the journal |

### Gharalis the Abyssal

Encounter 3345, from [gharalis.ts](../src/app/mechanics/hyjal-summit/gharalis.ts).

| Mechanic                                                             | In the log               | Hits             | Tank buster | Who can avoid it | In the replay                                                                          |
| -------------------------------------------------------------------- | ------------------------ | ---------------- | ----------- | ---------------- | -------------------------------------------------------------------------------------- |
| [Rotting Spit](https://www.wowhead.com/forever/spell=1263726)        | Cast 1263726             | 1263733, 1263738 |             | Everybody        | Who gets hit                                                                           |
| [Reeking Miasma](https://www.wowhead.com/forever/spell=1298627)      | Debuff 1298627           | 1298630          |             |                  | Who carries it<br>Circle with a radius of 10.5 yards around the player<br>Who gets hit |
| [Boiling Scream](https://www.wowhead.com/forever/spell=1263086)      | Cast 1263086             | 1263086          |             |                  | Only in the journal                                                                    |
| [Vicious Bite](https://www.wowhead.com/forever/spell=1263129)        | Debuff 1263129           | 1263129          |             |                  | Who carries it                                                                         |
| [Unstable Possession](https://www.wowhead.com/forever/spell=1287664) | Aura 1287664 of an enemy |                  |             |                  | Only in the journal                                                                    |
| [Piercing Wail](https://www.wowhead.com/forever/spell=1287735)       | Cast 1287735             |                  |             |                  | Only in the journal                                                                    |

| Phase    | Starts when                     |
| -------- | ------------------------------- |
| Gharalis | The fight starts                |
| Kathris  | Creature 254472 joins the fight |
| Gharalis | An enemy gets aura 1287664      |

### Kathris the Haunted

Encounter 3346, from [kathris.ts](../src/app/mechanics/hyjal-summit/kathris.ts).

| Mechanic                                                        | In the log                                   | Hits    | Tank buster | Who can avoid it | In the replay                                                                                      |
| --------------------------------------------------------------- | -------------------------------------------- | ------- | ----------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| [Soul Rip](https://www.wowhead.com/forever/spell=1269555)       | Debuff 1269555, 1286298 or 1286299           | 1269557 |             |                  | Who carries it<br>Circle with a radius of 7.5 yards around the player when it ends<br>Who gets hit |
| [Shadow Vent](https://www.wowhead.com/forever/spell=1289433)    | Where an enemy casts 26586, active after 4 s | 1289433 |             | Everybody        | Circle with a radius of 8 yards on the ground<br>Who gets hit                                      |
| [Aura of Fear](https://www.wowhead.com/forever/spell=1294620)   | Only its hits                                | 1294620 |             | Everybody        | Who gets hit                                                                                       |
| [Soul Tether](https://www.wowhead.com/forever/spell=1270498)    | Aura 1270498 of an enemy                     |         |             |                  | Only in the journal                                                                                |
| [Malady](https://www.wowhead.com/forever/spell=1270427)         | Cast 1270427                                 | 1270427 |             |                  | Only in the journal                                                                                |
| [Haunt](https://www.wowhead.com/forever/spell=1269872)          | Aura 1269872 of an enemy                     | 1269554 |             |                  | Only in the journal                                                                                |
| [Shriek](https://www.wowhead.com/forever/spell=1269546)         | Cast 1269546                                 | 1269546 |             |                  | Only in the journal                                                                                |
| [Tortured Mind](https://www.wowhead.com/forever/spell=1289435)  | Debuff 1289435                               | 1289435 |             |                  | Who carries it                                                                                     |
| [Cause Insanity](https://www.wowhead.com/forever/spell=1289434) | Debuff 1289434                               |         |             |                  | Who carries it                                                                                     |
| [Shrouding Bolt](https://www.wowhead.com/forever/spell=1269404) | Debuff 1269404                               | 1269404 | 1269404     |                  | Who carries it                                                                                     |

| Phase       | Starts when                          |
| ----------- | ------------------------------------ |
| Kathris     | The fight starts                     |
| Soul Tether | An enemy gets aura 1270498           |
| Kathris     | No enemy has aura 1270498 any longer |

### Old Gloomlurker

Encounter 3338, from [old-gloomlurker.ts](../src/app/mechanics/hyjal-summit/old-gloomlurker.ts).

| Mechanic                                                           | In the log               | Hits    | Tank buster | Who can avoid it | In the replay                                                     |
| ------------------------------------------------------------------ | ------------------------ | ------- | ----------- | ---------------- | ----------------------------------------------------------------- |
| [Gruesome Wail](https://www.wowhead.com/forever/spell=1271848)     | Cast 1271848             | 1271848 |             |                  | Circle with a radius of 27 yards around the enemy<br>Who gets hit |
| [Mournful Blow](https://www.wowhead.com/forever/spell=1306438)     | Cast 1306438             | 1306438 |             |                  | Only in the journal                                               |
| [Beseech the Mists](https://www.wowhead.com/forever/spell=1315307) | Cast 1315307             |         |             |                  | Only in the journal                                               |
| [Writhing Agony](https://www.wowhead.com/forever/spell=1271868)    | Aura 1271868 of an enemy | 1271867 |             |                  | Only in the journal                                               |

### Ancient of Decay

Encounter 3344, from [ancient-of-decay.ts](../src/app/mechanics/hyjal-summit/ancient-of-decay.ts).

| Mechanic                                                         | In the log               | Hits    | Tank buster | Who can avoid it                 | In the replay                                                    |
| ---------------------------------------------------------------- | ------------------------ | ------- | ----------- | -------------------------------- | ---------------------------------------------------------------- |
| [Mycosis](https://www.wowhead.com/forever/spell=1258971)         | Debuff 1258971           | 1258971 |             |                                  | Who carries it                                                   |
| [Putrefaction](https://www.wowhead.com/forever/spell=1258974)    | Aura 1258974 of an enemy |         |             |                                  | Only in the journal                                              |
| [Spore Explosion](https://www.wowhead.com/forever/spell=1315458) | Cast 1315458             | 1315458 |             | Everybody                        | Circle with a radius of 5 yards around the enemy<br>Who gets hit |
| [Rotting Breath](https://www.wowhead.com/forever/spell=1258572)  | Cast 1258572             | 1258572 | 1258572     | Everybody but the enemy's target | Who gets hit                                                     |
| [Putrid Strike](https://www.wowhead.com/forever/spell=1258277)   | Cast 1258277             | 1258277 | 1258277     |                                  | Only in the journal                                              |

| Phase        | Starts when                          |
| ------------ | ------------------------------------ |
| Mycosis      | The fight starts                     |
| Putrefaction | An enemy gets aura 1258974           |
| Mycosis      | No enemy has aura 1258974 any longer |

### Time-Lost Battalion

Encounter 3339, from [time-lost-battalion.ts](../src/app/mechanics/hyjal-summit/time-lost-battalion.ts).

| Mechanic                                                               | In the log                 | Hits             | Tank buster | Who can avoid it | In the replay                                                                        |
| ---------------------------------------------------------------------- | -------------------------- | ---------------- | ----------- | ---------------- | ------------------------------------------------------------------------------------ |
| [Fel Kindling](https://www.wowhead.com/forever/spell=1290729)          | Debuff 1290729             | 1290729, 1313151 |             |                  | Who carries it<br>Circle with a radius of 5.5 yards around the enemy<br>Who gets hit |
| [Chaos Brand](https://www.wowhead.com/forever/spell=1290793)           | Debuff 1290793             | 1290793          |             |                  | Who carries it                                                                       |
| [Fel Fire](https://www.wowhead.com/forever/spell=1313148)              | Only its hits              | 1313148          |             | Everybody        | Who gets hit                                                                         |
| [Metamorphosis](https://www.wowhead.com/forever/spell=1291019)         | Aura 1291019 of an enemy   |                  |             |                  | Only in the journal                                                                  |
| [Chaotic Attack](https://www.wowhead.com/forever/spell=1294592)        | Only its hits              | 1294592          |             |                  | Only in the journal                                                                  |
| [Boulder Toss](https://www.wowhead.com/forever/spell=1291080)          | Cast 1291080               | 1291088          |             | Everybody        | Who gets hit                                                                         |
| [Curse of the Mountain](https://www.wowhead.com/forever/spell=1313152) | Debuff 1313152 or 1313153  | 1313153          |             |                  | Who carries it                                                                       |
| [Avalanche Wave](https://www.wowhead.com/forever/spell=1291107)        | Cast 1291107 or 1291138    | 1291107, 1291138 |             |                  | Only in the journal                                                                  |
| [Phasic Rend](https://www.wowhead.com/forever/spell=1291147)           | Debuff 1291147             | 1291146, 1294938 |             |                  | Who carries it                                                                       |
| [Prismatic Aegis](https://www.wowhead.com/forever/spell=1291148)       | Aura 1291148 of an enemy   | 1291152          |             |                  | Only in the journal                                                                  |
| [Arcane Bloom](https://www.wowhead.com/forever/spell=1313330)          | Debuff 1313330             | 1291143          |             |                  | Who carries it                                                                       |
| [Arcane Bloom](https://www.wowhead.com/forever/spell=1291145)          | Aura 1291145 on the ground | 1291383          |             | Everybody        | Who gets hit                                                                         |

| Phase     | Starts when                     |
| --------- | ------------------------------- |
| Vaelorian | The fight starts                |
| Basaltus  | Creature 250080 joins the fight |
| Astraea   | Creature 261790 joins the fight |
| Vaelorian | Creature 250081 joins the fight |

### Sylvestris and Stormwraith

Encounter 3340, from [sylvestris-and-stormwraith.ts](../src/app/mechanics/hyjal-summit/sylvestris-and-stormwraith.ts).

| Mechanic                                                        | In the log               | Hits    | Tank buster | Who can avoid it | In the replay                                                     |
| --------------------------------------------------------------- | ------------------------ | ------- | ----------- | ---------------- | ----------------------------------------------------------------- |
| [Rain of Arrows](https://www.wowhead.com/forever/spell=1272606) | Only its hits            | 1272606 |             | Everybody        | Who gets hit                                                      |
| [Ricochet](https://www.wowhead.com/forever/spell=1272758)       | Cast 1272758             | 1272758 |             |                  | Only in the journal                                               |
| [Charged Shot](https://www.wowhead.com/forever/spell=1272771)   | Cast 1272771             | 1272771 | 1272771     |                  | Only in the journal                                               |
| [Rupture](https://www.wowhead.com/forever/spell=1272982)        | Debuff 1272982           | 1272982 |             |                  | Who carries it                                                    |
| [Storm Leap](https://www.wowhead.com/forever/spell=1272962)     | Cast 1272962             | 1272962 |             |                  | Circle with a radius of 10 yards around the enemy<br>Who gets hit |
| [Ruination](https://www.wowhead.com/forever/spell=1272973)      | Debuff 1272973           | 1272973 |             |                  | Who carries it                                                    |
| [Lightning Aura](https://www.wowhead.com/forever/spell=1307007) | Aura 1307007 of an enemy | 1307008 |             |                  | Circle with a radius of 10 yards around the enemy<br>Who gets hit |

| Phase       | Starts when                          |
| ----------- | ------------------------------------ |
| Sylvestris  | The fight starts                     |
| Stormwraith | An enemy gets aura 1272794           |
| Both        | No enemy has aura 1272794 any longer |

### Priestess of the Eclipse

Encounter 3341, from [priestess-of-the-eclipse.ts](../src/app/mechanics/hyjal-summit/priestess-of-the-eclipse.ts).

| Mechanic                                                         | In the log                     | Hits                      | Tank buster | Who can avoid it | In the replay                                                                                                                                           |
| ---------------------------------------------------------------- | ------------------------------ | ------------------------- | ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Lunar Mark](https://www.wowhead.com/forever/spell=1271351)      | Debuff 1271351                 | 1271351                   |             |                  | Who carries it                                                                                                                                          |
| [Collapsing Star](https://www.wowhead.com/forever/spell=1271357) | Aura 1271357 on the ground     | 1271414                   |             | Everybody        | Circle with a radius of 9 yards on the ground<br>Who gets hit                                                                                           |
| [Lunar Fire](https://www.wowhead.com/forever/spell=1270650)      | Debuff 1270650                 | 1270650, 1270830, 1271100 |             |                  | Who carries it<br>Circle with a radius of 19 yards around the enemy<br>Circle with a radius of 9.5 yards around the player when it ends<br>Who gets hit |
| [Lunar Cascade](https://www.wowhead.com/forever/spell=1288388)   | Cast 1288388, goes on for 10 s | 1294848                   |             |                  | Only in the journal                                                                                                                                     |
| [Umbral Mark](https://www.wowhead.com/forever/spell=1271352)     | Debuff 1271352                 | 1271352                   |             |                  | Who carries it                                                                                                                                          |
| [Umbral Collapse](https://www.wowhead.com/forever/spell=1271567) | Aura 1271567 on the ground     | 1294914                   |             | Everybody        | Circle with a radius of 10 yards on the ground<br>Who gets hit                                                                                          |
| [Umbral Fire](https://www.wowhead.com/forever/spell=1270651)     | Debuff 1270651                 | 1270651, 1271008, 1271047 | 1270651     |                  | Who carries it<br>Circle with a radius of 19 yards around the enemy<br>Circle with a radius of 10 yards around the player when it ends<br>Who gets hit  |
| [Starfall](https://www.wowhead.com/forever/spell=1286114)        | Cast 1286114, goes on for 3 s  | 1294728                   |             | Everybody        | Who gets hit                                                                                                                                            |
| [Singularity](https://www.wowhead.com/forever/spell=1293989)     | Cast 1293989, goes on for 15 s | 1293991                   |             |                  | Only in the journal                                                                                                                                     |
| [Gravity Well](https://www.wowhead.com/forever/spell=1294928)    | Only its hits                  | 1294928                   |             | Everybody        | Who gets hit                                                                                                                                            |

| Phase        | Starts when                          |
| ------------ | ------------------------------------ |
| Moon         | The fight starts                     |
| Intermission | An enemy gets aura 1271632           |
| Shadow       | No enemy has aura 1271632 any longer |
| Singularity  | An enemy casts 1293989               |
| Moon         | An enemy casts 1270650               |

### The Restoration of Ala'ro

Encounter 3342, from [restoration-of-alaro.ts](../src/app/mechanics/hyjal-summit/restoration-of-alaro.ts).

| Mechanic                                                     | In the log               | Hits             | Tank buster | Who can avoid it | In the replay                                                       |
| ------------------------------------------------------------ | ------------------------ | ---------------- | ----------- | ---------------- | ------------------------------------------------------------------- |
| [Lunar Rage](https://www.wowhead.com/forever/spell=1306794)  | Aura 1306794 of an enemy | 1306794, 1306811 |             | Everybody        | Circle with a radius of 12.5 yards around the enemy<br>Who gets hit |
| [Lucent Beam](https://www.wowhead.com/forever/spell=1288490) | Cast 1288490             | 1300821          |             | Everybody        | Who gets hit                                                        |
| [Debilitate](https://www.wowhead.com/forever/spell=1307882)  | Cast 1307882             |                  |             |                  | Only in the journal                                                 |
| [Berserk](https://www.wowhead.com/forever/spell=1331089)     | Aura 1331089 of an enemy |                  |             |                  | Only in the journal                                                 |
| [Bloom](https://www.wowhead.com/forever/spell=1288559)       | Debuff 1288559           | 1288559          |             |                  | Who carries it                                                      |
| [Wither](https://www.wowhead.com/forever/spell=1288560)      | Debuff 1288560           | 1288560          |             |                  | Who carries it                                                      |
| [Enfeeble](https://www.wowhead.com/forever/spell=1288558)    | Debuff 1288558           | 1290040          | 1290040     |                  | Who carries it                                                      |
| [Moonfire](https://www.wowhead.com/forever/spell=1331079)    | Debuff 1331079           | 1331079          |             |                  | Who carries it                                                      |
| [Cyclone](https://www.wowhead.com/forever/spell=1289916)     | Cast 1289916             | 1289941          |             | Everybody        | Who gets hit                                                        |
| [Faerie Fire](https://www.wowhead.com/forever/spell=1288561) | Debuff 1288561           |                  |             |                  | Who carries it                                                      |
| [Crystallize](https://www.wowhead.com/forever/spell=1293889) | Aura 1293889 of an enemy |                  |             |                  | Only in the journal                                                 |

Everybody can also avoid the melee attacks of any creature 270765, 264135 or 256478. The replay shows who gets hit.

| Phase          | Starts when                          |
| -------------- | ------------------------------------ |
| Huntresses     | The fight starts                     |
| Elder Minderel | No enemy has aura 1288548 any longer |

### Tracker Stillwind

Encounter 3343, from [tracker-stillwind.ts](../src/app/mechanics/hyjal-summit/tracker-stillwind.ts).

| Mechanic                                                        | In the log                    | Hits    | Tank buster | Who can avoid it                 | In the replay                                                            |
| --------------------------------------------------------------- | ----------------------------- | ------- | ----------- | -------------------------------- | ------------------------------------------------------------------------ |
| [Multi-Shot](https://www.wowhead.com/forever/spell=1288961)     | Cast 1288961, goes on for 4 s | 1289053 |             | Everybody                        | Cone of 37 yards in front of the enemy, 30° to each side<br>Who gets hit |
| [Burning Blade](https://www.wowhead.com/forever/spell=1294269)  | Only its hits                 | 1294269 |             | Everybody but the enemy's target | Who gets hit                                                             |
| [Serrated Barb](https://www.wowhead.com/forever/spell=1287976)  | Debuff 1287976                | 1287976 |             |                                  | Who carries it                                                           |
| [Freezing Arrow](https://www.wowhead.com/forever/spell=1288850) | Cast 1288850                  | 1288847 |             |                                  | Only in the journal                                                      |
| [Freezing Trap](https://www.wowhead.com/forever/spell=1294353)  | Only its hits                 | 1294353 |             | Everybody                        | Who gets hit                                                             |
| [Howling Wind](https://www.wowhead.com/forever/spell=1285990)   | Cast 1285990                  |         |             |                                  | Only in the journal                                                      |
| [Chilling Blade](https://www.wowhead.com/forever/spell=1294273) | Debuff 1294273                | 1294273 |             |                                  | Who carries it                                                           |
| [Pierce Armor](https://www.wowhead.com/forever/spell=1288908)   | Debuff 1288908                | 1288908 |             |                                  | Who carries it                                                           |
| [Enrage](https://www.wowhead.com/forever/spell=1288972)         | Aura 1288972 of an enemy      |         |             |                                  | Only in the journal                                                      |
| [Berserk](https://www.wowhead.com/forever/spell=1289125)        | Aura 1289125 of an enemy      |         |             |                                  | Only in the journal                                                      |

| Phase | Starts when                |
| ----- | -------------------------- |
| Fire  | The fight starts           |
| Frost | An enemy gets aura 1294274 |
| Fire  | An enemy gets aura 1294270 |

### The Wild King

Encounter 3349, from [wild-king.ts](../src/app/mechanics/hyjal-summit/wild-king.ts). No log has confirmed it yet.

| Mechanic                                                             | In the log               | Hits                      | Tank buster | Who can avoid it | In the replay                       |
| -------------------------------------------------------------------- | ------------------------ | ------------------------- | ----------- | ---------------- | ----------------------------------- |
| [Dire Laceration](https://www.wowhead.com/forever/spell=1269603)     | Debuff 1269603           | 1269603                   |             |                  | Who carries it                      |
| [Dreadful Screech](https://www.wowhead.com/forever/spell=1269585)    | Debuff 1269585           | 1269585                   |             |                  | Who carries it                      |
| [Chain Lightning](https://www.wowhead.com/forever/spell=1269904)     | Cast 1269904             | 1269904                   |             |                  | Only in the journal                 |
| [Savage Slam](https://www.wowhead.com/forever/spell=1269868)         | Cast 1269868             | 1269877                   |             | Everybody        | Who gets hit                        |
| [Malignancy](https://www.wowhead.com/forever/spell=1269624)          | Debuff 1269624           | 1269624                   |             |                  | Who carries it                      |
| [Silken Tomb](https://www.wowhead.com/forever/spell=1269767)         | Debuff 1269767           |                           |             |                  | Who carries it                      |
| [Dreamfall](https://www.wowhead.com/forever/spell=1269045)           | Aura 1269045 of an enemy | 1269045, 1269185, 1327341 |             |                  | Only in the journal                 |
| [Convoke the Spirits](https://www.wowhead.com/forever/spell=1269047) | Aura 1269047 of an enemy |                           |             |                  | Only in the journal                 |
| [Fixate](https://www.wowhead.com/forever/spell=1327369)              | Debuff 1327369           |                           |             |                  | Who carries it<br>Line to the enemy |
| [Detonate](https://www.wowhead.com/forever/spell=1269508)            | Only its hits            | 1269508                   |             | Everybody        | Who gets hit                        |
| [Wild Form](https://www.wowhead.com/forever/spell=1269150)           | Cast 1269150, takes 15 s |                           |             |                  | Only in the journal                 |
| [Assimilation](https://www.wowhead.com/forever/spell=1269532)        | Debuff 1269532           | 1269048, 1269532          |             | Everybody        | Who carries it<br>Who gets hit      |

## Onyxia's Lair

### Onyxia

Encounter 1084, from [onyxia.ts](../src/app/mechanics/onyxias-lair/onyxia.ts).

| Mechanic                                                          | In the log                              | Hits                                                                                                                                                | Tank buster | Who can avoid it                 | In the replay                                                                                 |
| ----------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| [Flame Breath](https://www.wowhead.com/forever/spell=18435)       | Cast 18435                              | 18435                                                                                                                                               | 18435       | Everybody but the enemy's target | Cone of 45 yards in front of the enemy, 60° to each side<br>Who gets hit                      |
| [Wing Buffet](https://www.wowhead.com/forever/spell=18500)        | Cast 18500                              | 18500                                                                                                                                               |             | Everybody but the enemy's target | Who gets hit                                                                                  |
| [Cleave](https://www.wowhead.com/forever/spell=19983)             | Only its hits                           | 19983                                                                                                                                               | 19983       | Everybody but the enemy's target | Who gets hit                                                                                  |
| [Tail Sweep](https://www.wowhead.com/forever/spell=15847)         | Cast 15847                              | 15847                                                                                                                                               |             | Everybody                        | Cone of 30 yards behind the enemy, 65° to each side<br>Who gets hit                           |
| [Knock Away](https://www.wowhead.com/forever/spell=19633)         | Cast 19633                              | 19633                                                                                                                                               | 19633       |                                  | Only in the journal                                                                           |
| [Fireball](https://www.wowhead.com/forever/spell=18392)           | Cast 18392, goes on for 1.2 s           | 18392                                                                                                                                               |             |                                  | Circle with a radius of 8 yards around where its target is when the cast ends<br>Who gets hit |
| [Breath](https://www.wowhead.com/forever/spell=1297517)           | Cast 1297517 or 21131                   | 17086 to 17095, 17097, 18351 to 18361, 18564 to 18576, 18578 to 18607, 18609, 18611 to 18628, 21131 to 21133, 21135 to 21139, 22267, 22268, 1297588 |             | Everybody                        | Who gets hit                                                                                  |
| [Engulfing Flames](https://www.wowhead.com/forever/spell=1297589) | Debuff 1297589                          |                                                                                                                                                     |             |                                  | Who carries it                                                                                |
| [Heated Ground](https://www.wowhead.com/forever/spell=22191)      | Only its hits                           | 22191 to 22202                                                                                                                                      |             | Everybody                        | Who gets hit                                                                                  |
| [Bellowing Roar](https://www.wowhead.com/forever/spell=22686)     | Cast 22686                              |                                                                                                                                                     |             |                                  | Only in the journal                                                                           |
| [Lava Eruption](https://www.wowhead.com/forever/spell=1297431)    | Only its hits                           | 1297431                                                                                                                                             |             | Everybody                        | Who gets hit                                                                                  |
| [Blast Nova](https://www.wowhead.com/forever/spell=1298428)       | Cast 1298428                            | 1298428                                                                                                                                             |             | Everybody                        | Circle with a radius of 12 yards around the enemy<br>Who gets hit                             |
| [Ignite Weapon](https://www.wowhead.com/forever/spell=1298437)    | Cast 1298437, goes on for 10 s          | 1298438                                                                                                                                             |             | Everybody but the enemy's target | Who gets hit                                                                                  |
| [Summon Player](https://www.wowhead.com/forever/spell=20279)      | Cast 20279 at a player, goes on for 1 s |                                                                                                                                                     |             |                                  | Who carries it                                                                                |

| Phase              | Starts when                                    |
| ------------------ | ---------------------------------------------- |
| On the ground      | The fight starts                               |
| In the air         | Creature 10184 has less than 65% of its health |
| Back on the ground | An enemy casts 22686                           |
