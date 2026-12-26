# SS13 gas setup designer

[Türkçe](README.tr.md)

**Use it here: https://sadseal5.github.io/ss13-gas-designer/**

Say how much Nitrium, Pluoxium (the gas that replaces oxygen), Hyper-Noblium or another gas you want. The page draws three simple
atmospherics setups for it, tile by tile with the game's own sprites, and tells you every setting, every item, the build order and
what to do at each stage.

![The page with the Expert setup](docs/page.en.png)

It is for [/tg/station](https://github.com/tgstation/tgstation) based Space Station 13 servers. The numbers come from the code of
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation), other forks may differ.

- [Quick start](#quick-start)
- [The three setups](#the-three-setups)
- [The gases](#the-gases)
- [Breathing the mix](#breathing-the-mix)
- [Safety](#safety)
- [Old gas in the pipes](#old-gas-in-the-pipes)
- [When something goes wrong](#when-something-goes-wrong)
- [The resource planner](#the-resource-planner)
- [Using it offline and sharing plans](#using-it-offline-and-sharing-plans)
- [How it works](#how-it-works)
- [Not covered](#not-covered)
- [Working on the code](#working-on-the-code)
- [License](#license)

## Quick start

1. Open the page. It starts with 225 mol Nitrium, 225 mol Pluoxium and 50 mol Hyper-Noblium. Change the amounts, take gases out with
   ×, add others, or press one of the ready-made mixes.
2. Choose the parts in your thermomachines, T1 to T4. If a gas needs better ones, the page says so.
3. Choose a setup: Ghetto gas, Expert or Professional Atmosian. The time is on each tab.
4. Go through the stages from left to right. The map shows everything you have to build and stays the same, the
   station of the stage is lit. Every stage has its settings and its steps with boxes to tick.
5. Click a part of the map to read what it is and how to set it. "Rotate plan 90°" turns the map to fit your room.
6. The shopping list and the build order are further down. "Copy recipe" copies all steps as text, for example for a note in the game.

## The three setups

Times are for the mix the page starts with and T1 parts, except for the T3 thermomachine that Hyper-Noblium needs. Building is not
counted.

| | Ghetto gas | Expert | Professional Atmosian |
| --- | --- | --- | --- |
| Reaction in | one canister on one tile | one chamber of 3 tiles | two 3×3 chambers and three purple lines |
| Time | about 75 minutes | about 49 minutes | about 17 minutes |
| Room | 8×5 tiles | 9×6 tiles | 9×7, 5×10, two 7×4 and 8×4 tiles |
| Thermomachines | 1 | 1 | 7 |
| Holofan projectors | none | 2 | 4 |
| Portable Pipe Scrubbers | 3 | 1, for cleaning | none |
| Works on | one gas after the other | one gas after the other | all gases at the same time |

Every setup that makes a mix also needs a small mixing line, 4×2 tiles for three gases.

### Ghetto gas

![Ghetto gas](docs/ghetto.en.png)

The reaction happens in a canister on a connector. There is no room and no scrubber in the floor: Portable Pipe Scrubbers take the gas
out of the pipe. A normal Portable Air Scrubber does not work, it takes gas from the air and breaks in a fire after about 16 seconds.

- For tritium the reactor canister comes off and the gas burns in the pipe.
- Carry full scrubbers to the unload connector and switch their direction to out.

### Expert

![Expert](docs/expert.en.png)

One chamber with ATMOS holofans around it makes every gas.

- **Valve closed:** the injector feeds a tritium fire, both scrubbers take out only tritium.
- **Valve open:** pipes and chamber are one ring. The scrubbers suck the gas in, the thermomachine cools or heats it, the injector blows
  it back. BZ and Nitrium are made like this.
- Pluoxium and Hyper-Noblium stay in the pipes until they are done, that is faster.
- At the end the scrubbers pick out only the product, so no filter is needed.

### Professional Atmosian

![Professional Atmosian](docs/pro.en.png)

All stations are built once and nothing is rebuilt between the stages. Every gas has pipes of its own.

- **Tritium:** a 3×3 chamber with five scrubbers for tritium and two for the exhaust.
- **BZ:** a 3×3 chamber, because BZ forms faster the more room it has.
- **Every other gas:** a purple line with canisters, a thermomachine, a canister in which the reaction happens, and a filter.

## The gases

What the game asks for, and how the setups get there. Temperatures are in kelvin.

| Gas | Made from | Forms at | How |
| --- | --- | --- | --- |
| BZ | Nitrous Oxide, Plasma | below 313 K | Cold and at low pressure in a big space |
| Tritium | Plasma, Oxygen | in a fire | Far more oxygen than plasma, 96 times as much or more |
| Pluoxium | Carbon Dioxide, Oxygen, a little Tritium | 50 to 273 K | Done in seconds at 80 K |
| Nitrium | Tritium, Nitrogen, BZ | above 1500 K | A bit of oxygen burns some of the tritium for the heat, then cool to 400 K |
| Hyper-Noblium | Nitrogen, Tritium, with BZ | below 15 K | T3 thermomachine at 13 K, the BZ keeps it from heating up |
| Freon | Plasma, Carbon Dioxide, BZ | above 473 K | 573 K |
| Healium | Freon, BZ | 25 to 300 K | 80 K |

You only bring Oxygen, Nitrogen, Carbon Dioxide, Plasma and Nitrous Oxide. Everything in between, like BZ and Tritium, is a stage of its
own and already counted.

## Breathing the mix

Pluoxium counts as 8 times as much oxygen in your lungs, so a little of it is enough and the rest of the tank can be Nitrium. The page
works out the release pressure for your mix. For the one it starts with:

- Set the tank to **16 kPa**. Nitrium is at 7.2 kPa then.
- Nitrium makes you fast above 5 kPa, poisons you above 10 kPa and damages the lungs above 15 kPa.

## Safety

- **Holofans hold gas, not heat.** Before anything burns, suck the air off the tiles below the holofans with a Portable Air Pump. Heat
  does not go through a vacuum. Without this the fire heats all of atmospherics.
- **One projector keeps 6 holofans.** A left click with it in your hand clears all of them. A right click makes them nearly clear for 40
  seconds.
- **Holofans let people through** and an EMP can break them. Keep others away while something burns.
- **Burning tritium gives off radiation.** Stay 6 tiles away or wear a radiation suit.
- Wear a hardsuit and internals. Check every line with an analyzer for leaks before you turn anything on.
- Leave a wall at two corners of the chamber, or build next to one. The air alarm and the ignition switch need it.

## Old gas in the pipes

A canister that you take off leaves gas behind: up to 336 mol in the port of the mixer or pump next to it. The next canister gets that gas. 100
mol of old oxygen in the ghetto reactor are enough for Nitrium to reach 36,000 K instead of 7,000 K, and a canister melts at 10,000 K.

- **Ghetto gas and Expert** use the same pipes for every gas. Each stage starts with cleaning: put a Portable Pipe Scrubber with every gas
  selected on each connector on which the gas changes, for a few seconds. The steps name them, the time is counted.
- **Professional Atmosian** needs no cleaning. The pipes of a station never see another gas.
- After a tritium fire turn the mixer off first and let the injector empty the purple pipe, or plasma and oxygen stay in it.
- As little as 5 mol of Hyper-Noblium stop every reaction above 20 K. Clean well before you use the setup again.
- The amounts to make already include the gas that stays behind.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| Two pipes next to each other joined | Paint each line in the colour of the map, different colours do not join |
| No tritium comes out | There is too little oxygen. Keep more than 96 times as much oxygen as plasma |
| The fire does not start | Check that igniter and switch have the same ID, and that the mixer is no longer at 100% oxygen |
| No Hyper-Noblium | The gas has to be below 15 K. T1 and T2 thermomachines cannot do that, T3 gets to 13 K |
| Nitrium gets less again | Below 343 K it falls apart while there is oxygen. Stop at 400 K and take it out |
| A reaction does not start or gets far too hot | There is old gas in the pipes, see above |
| BZ slows down | It gets warmer than 313 K or the pressure is too high. Cool it and use less gas at once |
| The air alarm shows the wrong place | Click the air sensor and then the unlocked alarm with a multitool |
| A Pipe Scrubber stops | It is full at 2533 kPa. Empty it at the unload connector |

## The resource planner

[The second page](https://sadseal5.github.io/ss13-gas-designer/gas_designer.html) covers the other gases, mixes, crystallizer products and
the HFR. It finds the most efficient way to make them from the gas you have, and shows where to do it on MetaStation or DeltaStation. It
draws no setups.

- "Least raw gas" adds up the share of the stock every gas takes, so rare gas counts as more expensive. "Fastest" looks at the total
  time, "Balanced" at both.
- The plans are good, but not proven to be the best there is.

## Using it offline and sharing plans

Download `gas_setup_designer.html` and open it in a browser. It is a single file and works offline. So does `gas_designer.html`, keep the
`img` folder next to it for the maps.

All choices are in the address, copy it to share a plan:

```
https://sadseal5.github.io/ss13-gas-designer/#gas=nitrium:300,pluoxium:300&setup=expert&tier=3&lang=en
```

| Name | Values |
| --- | --- |
| `gas` | `nitrium`, `pluoxium`, `hypernoblium`, `tritium`, `bz`, `freon`, `healium`, each with `:` and the moles, up to 5000 |
| `setup` | `ghetto`, `expert`, `pro` |
| `tier` | `1` to `4` |
| `lang` | `en`, `tr`. Without it the page follows the language of the browser |

## How it works

Nothing on the page is a fixed recipe. For every amount it plays the setup in half second ticks, with the reactions, pipes,
thermomachines, scrubbers, pumps, chamber floor and igniter rewritten from the game's code. It fills in pressures and percentages that
you can type into the machines, and tries again with more gas or more rounds until enough comes out. The volumes of the pipes come from
the drawing itself.

## Not covered

- The setups are simulated, not tried on a server. The tiles below the holofans count as a vacuum: they stop gas, but not heat. Filling and carrying a scrubber are taken as 30 seconds each, cleaning a connector as 20, building is not counted.
- Setups for gases other than the ones in the list, for crystals and for the HFR.
- In the resource planner: laying pipes and pump speed. Filling and emptying is taken as 30 seconds a batch.
- Heat, iron and damage of the HFR. Its rates are theoretical upper limits, heating up is taken as 300 seconds a power level.
- The gas burned to reach high temperatures. The page only says how much energy it takes.
- 32 bit rounding of the game. Healium, Proto-Nitrate and Halon mixes that run out exactly can get stuck, a bit more of one gas helps.

At HFR power levels 1 to 5 the plasma, BZ and Proto-Nitrate in the moderator increase instead of being used up
(`moderator_common_process`). The designer does what the code does.

## Working on the code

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
| `docs` | The pictures of this file |
| `test` | Reactions, stages, planner, texts, and that every setup fits together and makes what it says |
| `ported.json` | Fingerprints of the game procs that were rewritten by hand, to notice when one changes |

The site is GitHub Pages from the `main` branch: whatever is there is online a minute or two later. `index.html` sends visitors to the setup
page, and links from before there were setups to the resource planner.

### After changing atmos code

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

The pictures in `img`, `docs`, `src/art.js` and `src/kit.js` are made from the icons and maps of [/tg/station](https://github.com/tgstation/tgstation) and
[PsychonautStation](https://github.com/psychonaut-station/PsychonautStation), under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
