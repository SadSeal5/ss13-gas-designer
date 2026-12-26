# SS13 gas setup designer

For atmospherics in [/tg/station](https://github.com/tgstation/tgstation) based Space Station 13 servers. The numbers come from the code of
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation), other forks may differ. The pages are in English and
Turkish; they follow the browser's language and have a switch.

Say how much Nitrium, Pluoxium (the gas that replaces oxygen), Hyper-Noblium or another gas you want. It draws simple setups for it tile
by tile with the game's own sprites, with every setting, the items to get, the build order and what to do in each stage:

| Setup | What it is |
| --- | --- |
| Ghetto gas | One canister on one tile is the reactor, Portable Pipe Scrubbers take the gas out of its pipe. No room, no scrubbers in the floor |
| Expert | One chamber of 3 tiles with ATMOS holofans around it for every gas. A valve makes a ring of its pipes: scrubbers, thermomachine, injector |
| Professional Atmosian | 3×3 holofan chambers for tritium and BZ and a purple line with a thermomachine for every other gas, all at the same time |

The **resource planner** (`gas_designer.html`) is the second page: the most efficient way to make any gas, mix or crystallizer product
from the gas you have, with a map of atmospherics on MetaStation or DeltaStation. It draws no setups.

**Use it here: https://sadseal5.github.io/ss13-gas-designer/**

Or download `gas_setup_designer.html` and open it in a browser. It works offline. So does `gas_designer.html`, keep the `img` folder
next to it for the maps. The settings are in the address,
copy it to share a plan.

## How it works

| File | Job |
| --- | --- |
| `build.py` | Reads gases, reactions, recipes and defines from the DM code into `src/data.js` and packs everything into the two pages |
| `src/reactions.js` | The gas reactions of the game, in half second ticks and in the order of the game |
| `src/stages.js` | Every way to make a gas, played at many temperatures, ratios and pressures |
| `src/layouts.js` | Where every pipe and machine of the setups stands |
| `src/rigs.js` | Plays a setup: pipes, canisters, scrubbers, thermomachines, the air and floor of the burn chamber |
| `src/setups.js` | What to fill in for every gas, and the stages a target needs |
| `src/guide.js` | The instructions: settings, steps, shopping list, breathing |
| `src/setup.js`, `src/setup.html`, `src/setup.css` | The setup page |
| `src/planner.js` | A linear program that chooses stages, then looks around the best ones and finds an order in which they can start |
| `src/ui.js`, `src/index.html`, `src/style.css` | The resource planner |
| `art.py` | Draws `img/*.png` from the game's maps and cuts the small pictures in `src/art.js` and `src/kit.js` out of its icons |
| `ported.json` | Fingerprints of the game procs that were rewritten by hand, to notice when one changes |

- "Least raw gas" adds up the share of the stock every gas takes, so rare gas counts as more expensive. "Fastest" looks at the total
  time, "Balanced" at both.
- The plans are good, but not proven to be the best there is.

## Not covered

- The setups are simulated, not tried on a server. The tiles below the holofans count as a vacuum: they stop gas, but not heat. Filling and carrying a scrubber are taken as 30 seconds each, building is not counted.
- Setups for gases other than the ones in the list, for crystals and for the HFR.
- In the resource planner: laying pipes and pump speed. Filling and emptying is taken as 30 seconds a batch.
- Heat, iron and damage of the HFR. Its rates are theoretical upper limits, heating up is taken as 300 seconds a power level.
- The gas burned to reach high temperatures. The page only says how much energy it takes.
- 32 bit rounding of the game. Healium, Proto-Nitrate and Halon mixes that run out exactly can get stuck, a bit more of one gas helps.

At HFR power levels 1 to 5 the plasma, BZ and Proto-Nitrate in the moderator increase instead of being used up
(`moderator_common_process`). The designer does what the code does.

## After changing atmos code

```
python build.py path/to/game
npm test
```

If `build.py` names a proc that changed, repeat the change in `src/reactions.js`, `src/stages.js` or `src/rigs.js` by hand, then run it with
`--accept`. `--check` only tells whether everything is up to date. After changes to `src/` alone, `python build.py` is enough.

After changes to the maps or icons, run `python art.py path/to/game` and then `python build.py`. It needs BYOND on Windows.
`python art.py path/to/game --kit` only redraws the pieces of the setups and works everywhere.

`test/byond/samples.json` has results of the real game code. `node test/byond/record.js path/to/game` records them again, it needs
BYOND on Windows.

## License

The code is a derivative of the game's atmospherics code and is licensed under the GNU AGPL v3, see `LICENSE`.

The pictures in `img`, `src/art.js` and `src/kit.js` are made from the icons and maps of [/tg/station](https://github.com/tgstation/tgstation) and
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation), under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
