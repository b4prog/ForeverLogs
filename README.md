# ForeverLogs

[![CI](https://github.com/b4prog/ForeverLogs/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/b4prog/ForeverLogs/actions/workflows/ci.yml)

ForeverLogs is a web page that analyzes World of Warcraft Forever raid combat logs entirely in your browser. There is no account, no upload and no server: the log you open never leaves your computer. The icons of the spells and the classes come from another site, [Wowhead](https://www.wowhead.com/). If you allow it, the site counts your visits with Google Analytics, which never gets anything from your logs.

**Site:** <https://b4prog.github.io/ForeverLogs/>. Its [guide](https://b4prog.github.io/ForeverLogs/#/guide) explains how to record a log.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/replay-dark.webp">
  <img src="docs/replay-light.webp" alt="The replay of a fight against the Priestess of the Eclipse, with the place of every player in the room, the areas that hurt them, and the health and the cast of each">
</picture>

## Features

- **Open a combat log:** ForeverLogs finds every boss encounter and lists each wipe and kill separately. From one fight, you can switch to any other against the same boss, in the same view.
- **See the damage and the healing of a try:** who did how much, what hurt the raid, who healed whom, and what shields absorbed. Look at the whole raid or at one player, ability or target, for the whole fight or for a part that you choose on a chart. Every chart marks the deaths, and can compare up to six players.
- **See the damage that the raid could have avoided:** who stood in a pool, a breath or another attack that each player can stay out of, for each boss that has some.
- **See the buffs and debuffs of a try:** when each was active, how much of the time and with how many stacks, on the raid and on its enemies. Those from before the pull count too.
- **See the casts of a try:** who cast what, when and on whom, what was not finished, and what the raid and its enemies interrupted or dispelled. If you recorded the log, it also tells why your own casts failed.
- **See why players died:** the killing blow of each death, and everything that hurt or healed the player in the 10 seconds before it.
- **See what each player can improve:** the player analysis knows the specialization of each player from the talents in the log, and what matters for it, for all nine classes. It looks at the time spent attacking, casting or healing, how often the strong abilities were used, how long the buffs and debuffs lasted, and what was lost, such as a free cast, or the rage, energy or mana that came while the bar was full. For everybody, it also looks at deaths, avoidable damage, food, flasks, elixirs, potions and enchantments. Each result has advice, and also a goal unless it depends on the fight or on the raid. A strip shows when something was missing. ForeverLogs knows some specializations only from guides so far. For these, the analysis says so.
- **Watch a try again:** the replay shows the raid and its enemies as they move through the room, with their health, their mana, rage or energy, what they cast and on whom, the deaths and the raid markers. Choose a player or a boss to see the damage or the healing that it has done so far, by ability. You can zoom into the room, and minimize the raid and the journal to make the drawing larger. ForeverLogs has a drawing of the room for every boss of Barrow Deeps, Hyjal Summit and Onyxia's Lair. For any other boss, it draws the ground that the raid covered in your log.
- **See what a boss does in the replay:** the areas that hurt, will in a moment or help, such as pools on the ground, who carries something, such as a mark that leaves a pool, which enemy runs after whom, who is hit by what the raid can avoid, and the phases, if the fight has any. This works for every boss of Barrow Deeps, Hyjal Summit and Onyxia's Lair. ForeverLogs knows some of them only from guides so far. For these, the journal says so, and there are neither areas nor phases. [This list](docs/boss-mechanics.md) has what ForeverLogs knows about each boss.
- **Read what happened in a try:** next to the replay, a journal tells phase by phase what the boss did, whom it hit and what killed each player. For a wipe, it first sums up what cost lives, and tells when the raid fell apart. Click on a line to see that moment in the replay, or show only what cost a life. For a boss that the site does not know yet, the journal only has the deaths.
- **See where players stood:** the heatmap colors the room from green to red, by how much time the whole raid, or the players that you choose, spent in each place.
- **Keep your logs:** imported logs stay in your browser, where you can sort them, filter them by raid and by boss, open them again or delete them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/players-dark.webp">
  <img src="docs/players-light.webp" alt="The analysis of a warlock, with what to improve: two debuffs that were missing now and then, and avoidable damage. Each has a strip that shows when that was">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/damage-done-dark.webp">
  <img src="docs/damage-done-light.webp" width="49%" alt="The damage of a raid in a chart, and in a table with a row for each player">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/deaths-dark.webp">
  <img src="docs/deaths-light.webp" width="49%" alt="A death, with everything that hurt or healed the player in the 10 seconds before it">
</picture>

Nobody in these pictures is real: the raid and its fights are invented. The icons of the spells and the classes belong to Blizzard, and the license of this project does not cover them.

## Development

You need [Node.js](https://nodejs.org/) 24 and Make. The browser tests also need Google Chrome.

```bash
git clone https://github.com/b4prog/ForeverLogs.git
cd ForeverLogs
make start
```

`make start` installs the dependencies the first time, then serves the site on <http://localhost:4200>.

| Command                | What it does                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| `make`                 | List the available tasks                                         |
| `make install`         | Install the dependencies                                         |
| `make start`           | Serve the site and reload on changes                             |
| `make build`           | Build the site into `dist/`                                      |
| `make test`            | Run the unit tests once                                          |
| `make test-watch`      | Run the unit tests again on every change                         |
| `make test-browser`    | Test the built site in Google Chrome                             |
| `make screenshots`     | Take the pictures of this README again                           |
| `make lint`            | Report code problems                                             |
| `make lint-fix`        | Fix the code problems that ESLint can fix                        |
| `make format`          | Format every file                                                |
| `make format-check`    | Report files that are not formatted                              |
| `make boss-list`       | Write the list of what the site knows about each boss            |
| `make boss-list-check` | Report if the list of the bosses is out of date                  |
| `make check`           | Run everything that CI runs                                      |
| `make version`         | Raise the version of the app by `PART=patch`, `minor` or `major` |
| `make check-logs`      | List the tries in your own logs and report problems              |
| `make boss-spells`     | List the spells of a boss in your own logs                       |
| `make spell-icons`     | Add the spells of your own logs to the list of icons             |
| `make clean`           | Remove every generated file, dependencies included               |

### Combat logs

Combat logs contain real player names, so they must never be committed. Put yours in `WoWCombatLog/`, or in folders inside it: git ignores all of that, and any file named `WoWCombatLog*.txt` elsewhere in the project.

`make check-logs` reads every log there with the code of the site, and lists the tries that it finds, with the damage, the healing and the deaths of the raid. It reports what the site cannot read or does not know, for example after an update of the game. It checks that shields absorbed as much as the hits say, that every deadly hit is the killing blow of a death, that every interrupt stopped a cast, and that the buffs and debuffs agree with the shields that absorbed damage and with what got dispelled or broken. It also checks that the replay shows every place, health and death as the log has it, and that the raid was on the floor of the rooms that the site has a drawing of. For each boss that the site knows, it lists how often its mechanics happened and when its phases started, and checks the names of the mechanics and the size of what they cover. For each specialization, it lists how good the results of its players were, and checks the names of its spells. It can only check names with logs from an English game. It stores every try the way the site does, to check that nothing gets lost and to tell how much space the tries take. It fails if there is anything to report or if reading 100 MB takes more than 3 seconds. You can also give it another folder:

```bash
make check-logs LOGS="/Applications/World of Warcraft/_forever_/Logs"
```

`make boss-spells BOSS=3341` lists what the enemies of a boss did in the same logs, which helps to add its mechanics to the site: when each spell came first, how often it was cast, how many players it hit and how close they were. Without a number, it lists the bosses that your logs have. It never prints the name of a player.

### Spell icons

The site shows the icon of each spell next to its name. The pictures belong to Blizzard, so this repository only has them in the screenshots above: the browser of the visitor loads them from Wowhead. `src/app/spell-icon/spell-icons.json` has the name of the icon of each spell. For a spell that it does not have, the site asks Wowhead with the ID of the spell, and remembers the answer in the browser. Without Wowhead, each spell has the same plain sign.

`make spell-icons` finds the spells in the fights of your own logs, asks Wowhead for those that the list does not have, and adds them. The list only gets the IDs of spells and the names of icons, so you can commit it. As with `make check-logs`, you can give it another folder.

### Class icons

The site shows the icon of the class next to the name of a player. As with the spells, the browser of the visitor loads the picture from Wowhead. Without Wowhead, each class has a drawing of our own from `src/app/class-icon/`.

### Visitor count

The site asks each visitor whether it may count their visits with Google Analytics. Until they allow it, their browser does not contact Google. After that, Google gets the kind of each page that they open, such as `fight`, and never its address, because that can have the start of a log and the IDs of players. The script of Google runs in a hidden frame with an address of its own, so that it does not report that of the page by itself. Google also gets the site that the visitor came from, and what its script tells about the browser. Visitors can change their answer in the guide.

`src/app/analytics/google-analytics-id.ts` has the measurement ID of the site. If you publish a copy of the site, put your own there, or leave it empty: then the site neither counts nor asks. `make start` never counts.

### Deployment

Every change merged into `main` is published to GitHub Pages as soon as its checks pass in CI. If it raised the version, CI then also creates the [release](https://github.com/b4prog/ForeverLogs/releases) of that version, with a list of the merged pull requests. The top of the site links to it. There is nothing to run by hand.

GitHub Pages only serves files, so the address of a page comes after a `#`, as in `/ForeverLogs/#/guide`. This is what makes refreshing or sharing any page work.

## Contributing

1. Create a branch and keep it to one topic.
2. If you change the app, raise its version with `make version`. [AGENTS.md](AGENTS.md) tells by how much.
3. Run `make check` before you push.
4. Start each commit message with its type, for example `[fix] Count absorbed hits once`.
5. Open a pull request. CI runs the same checks.
6. Comment `@coderabbitai review` on it to start the [CodeRabbit](https://docs.coderabbit.ai/) review, which is not automatic while the repository has fewer than 10 stars. CodeRabbit approves the pull request once it has reviewed the latest commit, its comments are resolved and its own checks pass. If you push again and no review starts, repeat the comment.

The coding rules are in [AGENTS.md](AGENTS.md). They apply to people and coding agents alike.

## License

ForeverLogs is available under the [MIT License](LICENSE).
