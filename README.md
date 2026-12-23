# SS13 gas designer

For atmospherics in [/tg/station](https://github.com/tgstation/tgstation) based Space Station 13 servers. The numbers come from the code of
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation), other forks may differ. The page is in English and
Turkish; it follows the browser's language and has a switch.

Pick a gas, a mix or a crystallizer product and get the most efficient way to make it from the gas you have: a pipe diagram and
every stage with its ratios, temperature, pressure, time and dangers.

**Use it here: https://sadseal5.github.io/ss13-gas-designer/**

Or download `gas_designer.html` and open it in a browser. It is a single file and works offline. The settings are in the address,
copy it to share a plan.

## How it works

| File | Job |
| --- | --- |
| `build.py` | Reads gases, reactions, recipes and defines from the DM code into `src/data.js` and packs everything into `gas_designer.html` |
| `src/reactions.js` | The gas reactions of the game, in half second ticks and in the order of the game |
| `src/stages.js` | Every way to make a gas, played at many temperatures, ratios and pressures |
| `src/planner.js` | A linear program that chooses stages, then looks around the best ones and finds an order in which they can start |
| `src/ui.js`, `src/index.html`, `src/style.css` | The page |
| `ported.json` | Fingerprints of the game procs that were rewritten by hand, to notice when one changes |

- "Least raw gas" adds up the share of the stock every gas takes, so rare gas counts as more expensive. "Fastest" looks at the total
  time, "Balanced" at both.
- The plans are good, but not proven to be the best there is.

## Not covered

- Laying pipes and pump speed. Filling and emptying is taken as 30 seconds a batch.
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

If `build.py` names a proc that changed, repeat the change in `src/reactions.js` or `src/stages.js` by hand, then run it with
`--accept`. `--check` only tells whether everything is up to date. After changes to `src/` alone, `python build.py` is enough.

`test/byond/samples.json` has results of the real game code. `node test/byond/record.js path/to/game` records them again, it needs
BYOND on Windows.

## License

The code is a derivative of the game's atmospherics code and is licensed under the GNU AGPL v3, see `LICENSE`.
