# Back to Back

![Three squads fight through wave seven of Survival on the docks at Tideworks](screenshots/survival.png)

<a href="screenshots/rescue.png"><img src="screenshots/rescue.png" width="49%" alt="A newly rescued survivor introduces herself at Last Stop"></a>
<a href="screenshots/squad-editor.png"><img src="screenshots/squad-editor.png" width="49%" alt="The Depot squad editor shows Alpha’s formation around Joe and his equipped gear"></a>

**A single-player, top-down squad survival game for desktop browsers.** Build a formation, steer your squad through a ruined city, and let your survivors cover each other with automatic attacks.

CIVIC opened a passage to another world for eleven seconds. Three years later, Joe is still living alone in a bus depot with a hunting rifle and a yellow bus that occasionally starts. One night the radio crackles.

> **Unknown** — Is anybody still out there?
>
> **Joe** — Depends. Are you human?
>
> **Unknown** — Mostly.
>
> **Joe** — …Good enough. Where are you?

Read the [background story](story.md) for the origins of the Overlap and the people you’ll meet. The original campaign outline is included as lore.

## Run locally

Download the [ZIP](https://github.com/chickeyton/game-back2back/archive/refs/heads/main.zip) and extract it, or clone the repository. Open a terminal in the folder containing this README. With Python 3 installed, run

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

On Windows you can use `py` in place of `python`. On macOS or Linux, try `python3`.

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) and press **Ctrl+C** in the terminal when you're finished. The game runs directly from `dist/`. There is no build or package installation step.

## How to play

Choose **New Game** to start with Joe. For a quick look at the whole game, choose **New Game (All Unlocked)**. It starts with 13 fully equipped survivors in three editable squads and every map open. Export an existing campaign before replacing it.

1. In **Depot → Squad**, choose a leader and drag followers around the formation ring. The leader fires forward. Followers fire outward. Turn by moving, then stop to hold your facing.
2. In **Maps**, pick one of eight Survival districts. Choose **1×**, **2×** or **5×** enemies and **5 min** or **10 min** until the boss arrives. Select **Deploy**.
3. All squads deploy together. Other squads follow the one you control. Both weapon slots attack automatically. Each squad has its own HP and everyone draws from the same supplies.
4. At Last Stop, head right and turn north across the tracks to find your first survivor. Later survivors have mini-boss guards. They chase nearby squads and return if you move too far away. Defeat them, then touch the survivor with any member of the squad you control. The game pauses for introductions. Click **OK** or press **Enter** or **Space**. Add recruits to a squad back at the Depot.
5. Wave mini-bosses and final bosses drop equipment. Rescue guards drop med kits only. Walk over equipment with any squad to collect it. Each pickup pauses combat until you click **OK** or press **Enter** or **Space**. At zero, the final boss arrives. Defeat it and stay alive for the final **10 seconds** while collecting gear. Losing every squad at any point fails the mission.
6. Rescue everyone in a district or complete its mission to unlock the next district.

| Control | Action |
| --- | --- |
| WASD or arrow keys | Move the controlled squad |
| <kbd>,</kbd> / <kbd>.</kbd> or click a squad or its label | Switch squads |
| 1 / 2 / 3 / 4 | Toggle hold fire for ammo, explosives, fuel or energy cells |
| U / I / O | Rush / Frost / Sentry |
| J / K / L | Mend / Barrier / Shockwave |
| Esc | Pause |

Spells unlock individually at level 10. Only robots can use Sentry. Only human medics can use Mend. See **Field Manual** in the main menu for details.

**Saving.** Each rescue is saved immediately in your browser. Success, defeat and **Return with loot** keep XP, scrap and collected gear. Reloading abandons the current fight. Use **Export Save** and **Import Save** to move your progress between browsers or addresses.

## Ten design principles

1. **Reward teamwork.** A second survivor hitting the same enemy earns a damage bonus.
2. **Make positioning matter.** A shield bearer can intercept a charge meant for a teammate.
3. **Keep movement simple.** Players steer and choose when to cast. Survivors handle aiming and firing.
4. **Give every leader a reason to lead.** Changing the leader changes the squad's tactics.
5. **Give weapons distinct jobs.** A shotgun clears a crowd. A rifle rewards a clear lane.
6. **Put a price on power.** Stronger weapons spend more supplies. Keep useful free options.
7. **Make larger squads a trade-off.** More survivors cover more angles but turn more slowly.
8. **Keep the battlefield readable.** Show firing sectors in the editor and leave room to see threats in combat.
9. **Give each map a decision.** Crossing a flooded bed can save distance but cost an escape route.
10. **Respect the player's time.** A defeat keeps earned XP and gear. A retry should invite a new plan.

## Develop your own version with an AI agent

Fork or download the game and open the repository folder in your coding agent. Start with one small change. For example,

> Read [dev_context.md](dev_context.md). Give the pump shotgun one extra tile of range. Show me where the value comes from, update the relevant test, and verify the change in the Depot and in a fight. Leave other weapons alone.

This repository is shared for playing, learning and making your own forks. Pull requests aren't expected.

## License and credits

The project is available under the [MIT License](LICENSE). Keep the license and copyright notice with redistributed copies.

The two background illustrations were generated with OpenAI image tools. The sprites, terrain and interface use project-local drawing code. The game includes eight short WAV effects and no music tracks.

The bundled fonts retain their **SIL Open Font License 1.1** terms. Keep the notices for [Space Grotesk](dist/body-license.txt) and [Jersey 10](dist/jersey-license.txt) with the fonts.
