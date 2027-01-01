# Instructions for coding agents

ForeverLogs analyzes World of Warcraft Forever raid combat logs entirely in the visitor's browser. It is an Angular 22 and TypeScript site without any server.

## Privacy and content

- Never commit a combat log, or a player name or GUID taken from one. Logs contain real player names. `WoWCombatLog/` holds local sample logs and is ignored by git.
- The same goes for a log that somebody shared from the site. Its file has the same names and lines.
- Test data must be invented or anonymized.
- Never send log content anywhere. Reading, storing and analyzing a log all happen in the browser. The only exceptions are the ID of a spell, which `src/app/spell-icon/` sends to Wowhead to get its icon, and the name of the icon of a spell or a class, which loads its picture from there. Never send anything else with them, such as a cookie or the address of the page. Google Analytics gets no log content at all: see [Analytics](#analytics).
- Never add Blizzard artwork or other game files to the repository. The icons of spells and classes come from Wowhead when a visitor needs them. The only exception is the pictures of the README in `docs/`, which show the site with these icons.

## Workflow

- Every task goes through the `Makefile`. Run `make` to list them.
- Run `make check` before you call a change done. CI runs the same command.
- `make check` also tests the built site in Google Chrome. Put a test in `browser-tests/` only if jsdom cannot run it, such as one that needs a worker, a dialog or logs that stay after a reload. Write a unit test for everything else.
- After a change to `src/app/combat-log/`, also run `make check-logs`. It reads the local logs, which CI does not have. In a git worktree, add `LOGS=` and the path of the folder that has them.
- `make clean` lists what it removes by name. Never replace it with `git clean -x`, which would delete the local logs in `WoWCombatLog/`.
- The README shows an invented raid. `browser-tests/invented-raid.ts` has its players, and each of its fights has a file next to it. After a change to a view that it shows, run `make screenshots`, look at the pictures in `docs/` and commit them.
- Dependencies cannot run install scripts, because `.npmrc` sets `ignore-scripts`. Keep it that way unless something fails without its script.
- TypeScript stays below 6.1 while the project is on Angular 22, which does not support newer versions.

## TypeScript

- Do not leave empty lines inside function bodies. Separate functions, types and imports with them instead.
- Do not nest ternaries.
- Keep functions small: ESLint rejects a cyclomatic complexity above 10 or a cognitive complexity above 15. Extract well-named helpers instead of disabling the rule.
- Avoid `any`. Use `unknown` when the type is uncertain.
- When a `switch` branches on a union type, give every member its own `case` and end with `default: return assertNever(value);`. In a function that returns nothing, use `default: assertNever(value);`. Never use `default` to group the remaining members. If the project has no `assertNever` helper yet, add it to a shared utility file:

  ```typescript
  export function assertNever(value: never): never {
    throw new Error(`Unexpected value: ${String(value)}`);
  }
  ```

## Combat log

- `src/app/combat-log/` has to work in a web worker and in Node, so it must not use Angular or the DOM.
- `log-event.ts` documents what the log means. Check a new statement against real logs before you add it there.
- `fight.ts` documents what the site keeps of a log: the fights, and nothing else. If the analysis needs something from outside of a fight, add it to `Fight`.
- Compare spells, creatures, encounters and places by ID. Their names are in the language of the game.
- Visitors keep their logs when the site changes. Whatever you change in `pack-fight.ts` or in `src/app/library/`, the site must still read the logs that earlier versions stored.

## Bosses

- `src/app/mechanics/` has a file for each boss with its mechanics and its phases, and `mechanic.ts` explains what belongs there. `find-occurrences.ts` finds each time that a mechanic happened in a fight, `find-phases.ts` finds its phases, and `find-journal.ts` tells all of that and the deaths in lines. `summarize-wipe.ts` counts from these lines what cost lives before the raid fell apart. Like `src/app/combat-log/`, all of this has to work in Node, so it must not use Angular or the DOM.
- The file of a boss only has data. If a mechanic needs something new, add it to `mechanic.ts` in a way that other bosses can use too, instead of writing code for a single boss.
- The log often has no pool on the ground, but only what leaves it there, such as a debuff that ends. Use a signal of the kind `pool` for that.
- Take the strategy from a guide that appeared after the raid opened, not from the Classic version of a boss.
- The ID of the damage often differs from the ID of the cast, which guides link to. Check it in a log: `make boss-spells BOSS=3341` lists what the enemies of a boss did in the local logs.
- Look at a clean kill. An attack that hits everybody there is not avoidable.
- After a change to a boss, run `make check-logs`. It compares the names of its mechanics with the local logs, and the size of each area with where everybody stood when it hit somebody. It also lists when each phase started, to compare with the guide. Never add an area that it cannot confirm.
- `tankBusters` names the attacks that hit tanks harder than anything else, for the view "Survivability". An attack belongs there if more than half of its hits are on tanks, and if it takes at least 20% of the health of most of them. `make check-logs` lists those that are missing, and reports those that do not fit.
- `docs/boss-mechanics.md` lists what the site knows about each boss. Never edit it by hand: run `make boss-list` after a change to a boss, and commit the list too. `make check` fails if it is out of date.
- A boss that no log has confirmed yet has `isFromGuides`, and neither areas nor phases. As soon as a local log has the boss, `make check-logs` mentions that. Then correct the IDs that this log has. A short try is not enough for more. Only when the logs have most of its mechanics, remove `isFromGuides`, and add the areas and the phases that they confirm.
- Test the logic with an invented boss, so that a corrected ID never breaks a test.

## Player analysis

- `src/app/player-analysis/` finds what each player did well and what to improve. `classes/` has a file for each class with its specializations. `spec.ts` explains what a specialization has, and `check.ts` what a check can look at. `analyze-player.ts` runs the checks, and `src/app/player-report/` puts their results into words and strips. Like `src/app/combat-log/`, the analysis has to work in Node, so it must not use Angular or the DOM.
- The file of a class only has data. If a specialization needs something new, add it to `check.ts` in a way that other classes can use too, instead of writing code for a single one.
- The log has the talents of each player, and the tree with the most points is the specialization. If a tree has two roles, as Feral does, the form that the player fought in tells which one it was.
- Take what matters for a specialization from a guide for World of Warcraft Forever, not from one for Classic. Write the advice in your own words: what to do, and why if that is not obvious.
- Each rank of a spell has its own ID, and a buff often has another one than its cast. If the game calls some spells of an ability something else, such as those that share its cooldown, the ability needs `hasOtherNames`.
- Only rate what the log can tell and what is up to the player. The time without an enemy in reach does not count. If a specialization fights from a distance, a check of a melee attack needs `isMelee` for that. What depends on the fight, or on the plan or the buffs of the raid, has `isInfo`, which shows the result without a rating.
- The log does not tell how much rage, energy or mana got lost at a full bar, except for what single spells give. So `check-loss.ts` estimates it, and `expect-gain.ts` learns from the rest of the try how much should have come. After a change to one of them, test the estimate where the loss is known: lower the maximum in the states of a player who hardly ever fills the bar, and compare it with what no longer fits.
- After a change to a specialization, run `make check-logs`. It compares the names of its spells with the local logs, and lists how the results of its players spread. A goal is good if skilled players reach it, and others often do not. If nearly everybody or nearly nobody does, look for a mistake first.
- A specialization that no log has confirmed yet has `isFromGuides`. As soon as a local log has such a player, `make check-logs` mentions that. Then correct its checks and goals, and remove `isFromGuides` once the results make sense.
- Test the logic with an invented specialization, so that a corrected ID never breaks a test.

## Survivability

- `src/app/defenses/` has the catalog of what protects players, helps them to survive or puts them at risk. `data/` has a file for each class, and for the races, items, sets, enchantments, consumables and enemies. `defense.ts` explains what an entry has, and `docs/defenses-research.md` tells where the entries come from, what does not belong there and how to add one.
- Take every ID and every number from the data of the game, never from memory or from a name alone. Leave out what you do not know. Only what a log has shown has `isInLogs`, and what is not clear has a `doubt`. An ID that is only left from Season of Discovery is no content of World of Warcraft Forever.
- The files in `data/` only have data. If an effect needs something new, add it to `defense.ts` in a way that others can use too, instead of writing code for a single one.
- `docs/defenses.md` lists the catalog. Never edit it by hand: run `make defense-list` after a change to the catalog, and commit the list too. `make check` fails if it is out of date.
- After a change to the catalog, run `make check-logs`, which compares its names with the local logs. `make unknown-effects` lists what these logs have and the catalog does not. It never prints the name of a player, and it has to stay that way.
- `src/app/survival-analysis/` finds how a player survived: the hits, the heals, the health, and what was active when. `survival-record.ts` puts all of it together. Like `src/app/combat-log/`, it has to work in Node, so it must not use Angular or the DOM. `src/app/survival-view/` shows it. `make check-logs` also compares it with the tables of the damage, the healing and the deaths.
- What was active is no proof that it prevented something. So never tell how much damage an effect prevented, except for a shield, whose part the log has. Stances, long buffs and what the raid keeps on a boss do not count as protection: see `isCounted`.
- Say what the log does not tell, such as the start of an effect from before the pull or the health between two events, instead of showing a guess as a fact.
- A new range must show at once, also in a long fight. So find what stays the same for the whole fight only once, and do nothing but pick from it when the range or the pointer moves.
- Test the logic with the invented catalog in `testing/invented-survival.ts`, so that a corrected ID never breaks a test.

## Shared logs

- `src/app/share/` makes a file of a log or of a single try, which shows it without the site: the viewer with the fights in it. `src/viewer.ts` starts the viewer, `src/app/viewer/` has its routes, and `tools/build-viewer.mjs` puts all of it into one page.
- The viewer only has the pages that show a log. It must have neither the import nor the guide nor Google Analytics, and it must contact nobody but Wowhead for the icons. So what it imports must not lead to these, and `src/app/layout/` has what it shares with the site.
- The pages of a log get it from `LOG_SOURCE`, which is the database of the browser on the site, and the page itself in a shared file. Hide what only the site can do if `isSharedFile` is true.
- A shared file opens from a disk. So its page must not have a base address, and nothing in it can load another file of the site, such as a picture.
- The log comes before the script in the page. If the end of the file is missing, the viewer does not start, and the page keeps the text that tells what to do.
- A tab that is still open from before an update puts its log into the new viewer. So the place for the log in `src/viewer.html` stays the same, and the viewer must read what earlier versions of the site wrote there, as the site does with the logs that they stored.
- A single try keeps its numbers in `numbers`, because the file has nothing of the other tries.

## Spell icons

- `src/app/spell-icon/spell-icons.json` has the name of the icon of each spell that we know, and no picture. Do not edit it by hand: `make spell-icons` adds the spells of the local logs and of `src/app/defenses/` to it.
- Show an icon with `<app-spell-icon>`, next to the name of the spell. Only the drawing of a replay has icons without a name. The icon is hidden from screen readers.
- The site has to work without Wowhead. The unit tests and the browser tests cannot reach it.

## Class icons

- `src/app/class-icon/` shows the icon of the game from Wowhead, and our own drawing of each class until it is there or without Wowhead.
- Show an icon with `<app-class-icon>`, next to the name of the player. The icon is hidden from screen readers, so the name of the class has to be there as text.

## Analytics

- `src/app/analytics/` counts visits with Google Analytics, but only after the visitor allowed it. Before that, or after a no, the browser must not contact Google.
- Of a page, Google only gets the fixed name that its route has as `countedAs`. It also gets the site that the visitor came from, without the page there, and what its script tells about the browser. Never send the address or the title of a page, because they have the start of a log, the GUIDs of players and the names of bosses.
- The script of Google can report the address of its page on its own, whatever the site tells it. So it runs in the hidden frame `public/analytics.html`, whose address never changes. Never load it in the page itself. The frame is no barrier, because it has to belong to the site to have cookies.
- The tests only have a stand-in for the script of Google. After a change to what the site tells it, also try the real script with the real ID: it must report each page once, name its cookies `foreverlogs_ga`, and leave none after a no. Catch its reports, so that they do not count.
- Before the answer, a visitor must be able to read who gets the visits and what for, what a no changes, and that a yes can be taken back. The question names Google Analytics and the purpose, and "Learn more" leads straight to the rest in the guide. Keep all of it: without it, a yes is no valid consent for the CNIL.
- To say no must stay as easy as to say yes, and the guide must let the visitor change the answer. If Google gets anything new, the guide has to tell that.

## Rooms

- `src/app/room/` has a drawing of the room of each raid boss, and `room.ts` documents what a drawing has. `draw-floor.ts` draws any other room from where the players were, so a new raid works before somebody draws its rooms.
- The drawings are our own outlines, with the places and sizes measured on the maps of Warcraft Logs' replays. Never add such a map, or any other picture of the game, to the repository.
- After a change to a drawing, run `make check-logs`. It tells how much of the positions in the local logs is on the floor. Also run it for a new log alone, with `LOGS=` and its folder, because the average of all logs can hide a fault.
- Seen from above, a wall or a rim hides the floor below it, so a map shows less floor than there is. If players stood outside of a drawing again and again, the drawing is wrong.
- `src/app/replay/` plays a fight in its room. `track.ts` and `find-tracks.ts` document what it shows where the log has nothing, such as between two positions of a player. `cast-track.ts` and `find-channels.ts` do the same for the casts, because the log does not tell which spells are channels. `mechanic-replay.ts` tells what it shows of the mechanics of a boss, and `describe-line.ts` puts the lines of the journal into words, as `describe-wipe.ts` does with what cost lives in a wipe.
- `src/app/heatmap/` shows where players were for most of a fight, from green for less time to red for the most. Each color is the smallest area with a part of their time, and not an amount of time, because players on top of each other would make all other places look empty.
- Whatever depends on the time of a replay is computed again for each picture that the browser shows. Do only what has to be done there, and everything else once.

## Angular

- Components are standalone and use `OnPush` by default. Set neither explicitly.
- Hold state in signals and derive it with `computed()`. Change a signal with `set` or `update`.
- Use `input()`, `output()` and `model()` instead of decorators.
- Use `inject()` instead of constructor injection, and `@Service` for new singleton services.
- Put host bindings in the `host` object instead of `@HostBinding` and `@HostListener`.
- Use `@if`, `@for` and `@switch` in templates, and `class` and `style` bindings instead of `ngClass` and `ngStyle`.
- Prefer inline templates for small components.
- Load feature routes lazily.

## Site

- GitHub Pages serves the site as static files under `/ForeverLogs/`. Keep the address of a page after the `#`, and the address of a file relative.
- The router opens every link that starts with `#` as a page. To jump to a part of a page, focus it from a button, as "Skip to content" does. If it is on another page, give the `routerLink` a `fragment`, as "Learn more" does.
- The home page has the import and the list of logs, and nothing else. Explanations belong in the guide.
- Search engines only know the home page, because the address of any other page is after the `#`. They show its title and its description from `src/index.html`. `src/app/app.routes.ts` has the same title, so always change both. What they must not quote, such as the question about cookies, has `data-nosnippet`, which only works on a `div`, a `section` or a `span`.
- Never remove `google-site-verification` from `src/index.html`. It proves to Google Search Console whose site this is, and Google checks it regularly. It tells Google nothing about visitors.
- The page grows with the window, up to `96rem`. Let a list use that width with more columns. Only running text stops at `44rem`, because longer lines are hard to read.
- Take colors from the variables in `src/styles.css`, which have a light and a dark value. Check the contrast of a new color in both themes, also with each light behind the page at its full strength, because it shines through the glass.
- A card has the class `glass`. What lies on top of something else, such as a dialog or the header, has the class `floating`. Only `floating` blurs what is behind it, because a replay would have to blur a card again for each picture.
- Nothing shines through `--surface`. Use it only for what has to hide something, such as the names of a table that scrolls, and for the outlines of signs.
- Do not multiply a `min()`, `max()` or `clamp()` that has a percentage, as in `calc(2 * min(50%, 20rem))`. If a visitor zooms the page, Safari multiplies the result by that zoom once more. Multiply what is inside of it instead. No test notices this, because the browser tests only run in Chrome.
- All sites on `b4prog.github.io` share the same browser storage. Start every storage key and database name with `foreverlogs`.

## Accessibility

Every page must meet WCAG 2.2 AA: keyboard access, visible focus, sufficient contrast and correct ARIA attributes. Never convey information by color alone.

## Commits and pull requests

- Write commit subjects as `[type] Subject in the imperative`, for example `[feat] Split a log into encounters`.
- Use exactly one type: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` or `revert`.
- Keep a pull request to one topic, and describe what it changes and why.
- Every pull request that changes the app also raises the version in `package.json` and `package-lock.json`. The app is everything that `make build` puts into `dist/`, so documentation, tests and tools keep the version. Use `make version PART=patch` for a fix or another small change, `PART=minor` for a new feature, and `PART=major` if something breaks for visitors, such as the logs that they stored.
- After a merge, CI publishes the site and, for a new version, its tag and its release on GitHub. Create neither by hand. A merge that keeps the version has no release.
- Raise the version of `main` only once for each pull request, by its largest change. If `main` gets a new one before the merge, raise that one instead, because two changes of the app never share a version.
- After opening a pull request, comment `@coderabbitai review` on it. While the repository has fewer than 10 stars, CodeRabbit does not start by itself and allows about one review per hour. Push finished work before you comment, and comment again when later commits need a review.
- Look for the review itself. The CodeRabbit check is also green when a review was skipped or rate limited.
- Answer every CodeRabbit comment in its thread. Say what you changed and in which commit, or why you did not change anything.
