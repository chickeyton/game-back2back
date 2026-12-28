# Back to Back · AI development guide

Read the [README](README.md) for controls and design principles. The [background story](story.md) contains spoilers. **Edit `dist/` directly.** It holds the source. The game has no build step or backend.

## Run locally

From the repository root, start a server and open [the game](http://127.0.0.1:8000/).

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Use the same host and port to revisit a save. Test new campaigns and imports in an isolated browser profile so you don't overwrite a player's progress.

## Where to edit

| Files in `dist/` | Responsibility |
| --- | --- |
| [index.html](dist/index.html), [boot.js](dist/boot.js) | Entry point, script order and cache keys. Scripts share global bindings. Keep the test loaders in sync if you change the order. |
| [data.js](dist/data.js) | Survivors, gear, spells, maps, stats, supplies, profile creation, storage and save migration |
| [missions.js](dist/missions.js) | Maze layouts, terrain, hazards, rescue posts and mission timing |
| [combat.js](dist/combat.js) | `deploy()`, `stepGame()`, attacks, damage, spells and rewards |
| [defense.js](dist/defense.js), [autopilot.js](dist/autopilot.js) | Multi-squad deployment, switching, shared state, following and automatic casting |
| [depot.js](dist/depot.js), [squads.js](dist/squads.js) | Equipment, shop, map selection, rosters and formations |
| [ui.js](dist/ui.js), [command.js](dist/command.js) | Menus, input, squad controls and clickable labels |
| [world.js](dist/world.js) | Canvas rendering, camera and combat HUD |
| [sprites.js](dist/sprites.js), [terrain-art.js](dist/terrain-art.js) | Pixel art and environments |
| [game.css](dist/game.css), [defense.css](dist/defense.css) | Layout, styling and responsive rules |

## Rules to preserve

- **Squads.** Survival uses `defensePlan`. Each of the three slots stores its leader first. A survivor can belong to only one squad. The Depot selection determines who starts in control.
- **Loadouts.** Normal New Game starts with Joe. Only `newProfile(true)` grants the equipped showcase roster. Preserve player edits even when a weapon runs out of supplies.
- **Combat state.** Test both a single squad and `run.groups`. Use `controlled()` for the current squad. Keep callbacks to `withUnit()` synchronous because it temporarily replaces `run`.
- **Timing.** `profile.minutes` sets the final boss arrival. The fight clock stops during introductions. Defeat takes priority over completion, even on the final pickup tick.
- **Rescue and loot.** Only controlled members can rescue. Any living squad can collect drops. Guards chase nearby squads and route back to their original posts after withdrawal. Only wave mini-bosses and final bosses drop permanent gear. `showPickups()` pauses once per tick with a rescue or gear, then shows any pending outcome. Rescues persist immediately and loot is committed at debrief.
- **Spells.** Sentry is exclusive to robots and Mend to human medics. Check eligibility with `canEquipSpell()` and level with `unlockedSpell()`.
- **Damage and rewards.** Each survivor has a hitbox and Defense. Damage reduces that squad's HP. All squads share supplies. Each squad splits its own kill XP among its members.
- **Simulation.** Off-screen squads keep fighting. Drawing a frame must never advance combat.
- **Saves.** Map indices and gear IDs persist across versions. `chapters` lists the eight districts in unlock order. Slot 3 is retired. Preserve old IDs and test `restoreProfile()` when changing data. `depotSave()` omits active fights. Continue returns to the Depot.
- **Balance changes.** Edit the source of a stat first. Check Depot previews, AI decisions, HUD text and the Field Manual. For releases, refresh the relevant cache keys in `index.html`. The loader forwards its query string to the scripts.

## Verify a change

Run gameplay tests with Node.js 24 from the repository root.

```sh
node --test tests/*.test.cjs
```

For a focused check, run a single suite.

```sh
node --test tests/squad-defense.test.cjs
```

Optional browser tests use Playwright and Chromium.

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node --test tests/ui.browser.cjs
```

The browser suite defaults to `dist/index.html`. Set `GAME_URL` to the local server URL to test over HTTP. Set `CHROME_PATH` to use an existing Chrome executable. For scripted campaigns, see [playthrough.cjs](tests/playthrough.cjs).

Try a solo rescue, a guarded rescue, a multi-squad wipe and a boss kill with the full pickup countdown. Check narrow and desktop layouts after UI changes. Report what passed and what you couldn't test.

## Sharing a fork

Keep changes local unless asked to publish. This project is for downloading and forking. Pull requests aren't expected. Preserve the [MIT license](LICENSE) and both font notices. Record the source and license of new assets. Keep private saves, credentials and machine-specific paths out of Git.
