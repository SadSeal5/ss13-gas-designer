"""Builds gas_setup_designer.html and gas_designer.html out of src/ and the atmos code of the game.

    python build.py path/to/game            # write src/data.js and the pages
    python build.py path/to/game --check    # fail if they are out of date
    python build.py path/to/game --accept   # the changed procs below were ported to src/
    python build.py                         # only pack src/ into the pages again

Numbers (gases, defines, requirements, recipes) are read from the DM files on every build.
The procs that use them are rewritten in src/ by hand, ported.json has the fingerprints
of the originals to tell when one of them changed.
"""

import argparse
import ast
import hashlib
import json
import operator
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODULE = "code/modules/atmospherics/"
MACHINERY = MODULE + "machinery/"
COMPONENTS = MACHINERY + "components/"
FUSION = COMPONENTS + "fusion/"
RECIPES = MODULE + "machinery/components/gas_recipe_machines/"
CRYSTALLIZER = RECIPES + "crystallizer.dm"
ELECTROLYZER = MODULE + "machinery/components/electrolyzer/electrolyzer_reactions.dm"
THERMOMACHINE = MODULE + "machinery/components/unary_devices/thermomachine.dm"

DEFINES = (
    "code/__DEFINES/atmospherics/atmos_core.dm",
    "code/__DEFINES/atmospherics/atmos_gasses.dm",
    "code/__DEFINES/atmospherics/atmos_mapping_helpers.dm",
    "code/__DEFINES/atmospherics/atmos_piping.dm",
    "code/__DEFINES/reactions.dm",
    "code/__DEFINES/supermatter.dm",
    CRYSTALLIZER,
)
# Everything src/ was written after: file -> what the names of the procs contain.
PORTED = {
    MODULE + "gasmixtures/reactions.dm": "/react",
    MODULE + "gasmixtures/gas_mixture.dm": ("/gas_mixture/proc/react", "/proc/garbage_collect", "/proc/return_pressure"),
    ELECTROLYZER: "/react",
    CRYSTALLIZER: ("/proc/inject_gases", "/proc/internal_check", "/proc/heat_calculations", "/process_atmos"),
    THERMOMACHINE: ("/RefreshParts", "/process_atmos"),
    MACHINERY + "datum_pipeline.dm": ("/datum/pipeline/process", "/proc/reconcile_air"),
    COMPONENTS + "unary_devices/outlet_injector.dm": "/process_atmos",
    COMPONENTS + "unary_devices/vent_scrubber.dm": "/proc/scrub",
    COMPONENTS + "binary_devices/pump.dm": "/process_atmos",
    COMPONENTS + "binary_devices/volume_pump.dm": "/process_atmos",
    COMPONENTS + "trinary_devices/mixer.dm": "/process_atmos",
    COMPONENTS + "trinary_devices/filter.dm": "/process_atmos",
    MODULE + "environmental/LINDA_system.dm": "/turf/open/can_atmos_pass",
    MACHINERY + "portable/pipe_scrubber.dm": ("/process_atmos", "/proc/scrub"),
    MACHINERY + "portable/canister.dm": "/process_atmos",
    MODULE + "environmental/LINDA_turf_tile.dm": ("/super_conduct", "/neighbor_conduct_with_src", "/finish_superconduction"),
    "code/game/machinery/igniter.dm": "/igniter/process",
    FUSION + "hfr_main_processes.dm": ("/proc/fusion_process", "/proc/moderator_fuel_process", "/proc/moderator_common_process"),
}
MODULES = ("data.js", "reactions.js", "stages.js", "planner.js")
SETUP = ("data.js", "reactions.js", "stages.js", "layouts.js", "rigs.js", "setups.js", "guide.js")
# Page -> its template, style, engine and the scripts that need the page.
PAGES = {
    "gas_setup_designer.html": ("setup.html", "setup.css", SETUP, ("kit.js", "setup.js")),
    "gas_designer.html": ("index.html", "style.css", MODULES, ("art.js", "ui.js")),
}

OPERATORS = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.Pow: operator.pow, ast.USub: operator.neg, ast.UAdd: operator.pos,
}  # fmt: skip


game = Path()


def read(path: str) -> str:
    """A DM file without its comments."""
    text = (game / path).read_text(encoding="utf-8")
    pattern = r'"(?:\\.|[^"\\\n])*"|/\*.*?\*/|//[^\n]*'
    return re.sub(pattern, lambda m: m[0] if m[0][0] == '"' else " ", text, flags=re.S)


class Defines:
    def __init__(self, paths: tuple[str, ...]) -> None:
        self.raw: dict[str, str] = {}
        for path in paths:
            for name, value in re.findall(r"^#define (\w+)[ \t]+(.+?)[ \t]*$", read(path), re.M):
                self.raw[name] = value

    def __call__(self, expression: str):
        """The value of a DM expression made of numbers, strings and defines."""
        expression = expression.strip().replace("&&", " and ").replace("||", " or ")
        return self._node(ast.parse(expression, mode="eval").body)

    def _node(self, node: ast.AST):
        match node:
            case ast.Constant(value=value):
                return value
            case ast.Name(id="INFINITY"):
                return None
            case ast.Name(id=name) if name in self.raw:
                return self(self.raw[name])
            case ast.BinOp(left=left, op=op, right=right):
                return OPERATORS[type(op)](self._node(left), self._node(right))
            case ast.UnaryOp(op=op, operand=operand):
                return OPERATORS[type(op)](self._node(operand))
        raise ValueError(f"Cannot evaluate {ast.dump(node)}")

    def numbers(self) -> dict[str, float]:
        found = {}
        for name in self.raw:
            try:
                value = self(name)
            except (ValueError, SyntaxError, KeyError, TypeError, ZeroDivisionError, OverflowError):
                continue
            if isinstance(value, (int, float)) and not isinstance(value, bool):
                found[name] = value
        return found


def blocks(source: str, base: str) -> dict[str, str]:
    """The indented body of every definition of a type below `base`, in the order of the file."""
    found = {}
    for path, body in re.findall(rf"^{re.escape(base)}/(\w+)[ \t]*\n((?:[ \t]+[^\n]*\n|[ \t]*\n)*)", source, re.M):
        found[path] = found.get(path, "") + body
    return found


def field(body: str, name: str) -> str | None:
    match = re.search(rf"^\t(?:var/)?{name}\s*=\s*(.+?)\s*$", body, re.M)
    return match and match[1]


def assoc(body: str, name: str) -> list[list[str]] | None:
    """`name = list(/datum/gas/bz = 5, ...)` as pairs of source text."""
    match = re.search(rf"\b{name}\s*=\s*list\((.*?)\)\s*$", body, re.S | re.M)
    if not match:
        return None
    parts = [part.strip() for part in match[1].split(",") if part.strip()]
    return [[side.strip().strip('"') for side in part.split(" = ")] for part in parts]


def procs(path: str, wanted: str | tuple[str, ...]) -> dict[str, str]:
    wanted = (wanted,) if isinstance(wanted, str) else wanted
    pattern = r"^(/[\w/]+)\([^\n]*\)[ \t]*\n((?:[ \t]+[^\n]*\n|[ \t]*\n|#[^\n]*\n)*)"
    return {
        name: hashlib.sha256("".join(body.split()).encode()).hexdigest()[:16]
        for name, body in re.findall(pattern, read(path) + "\n", re.M)
        if name.endswith(wanted)
    }


def extract() -> dict:
    define = Defines(DEFINES)
    gas_blocks = blocks(read(MODULE + "gasmixtures/gas_types.dm"), "/datum/gas")
    ids = {path: define(field(body, "id")) for path, body in gas_blocks.items()}

    def gas(path: str) -> str:
        return ids[path.removeprefix("/datum/gas/")]

    gases = {}
    for path, body in gas_blocks.items():
        flags = field(body, "cargo_flags") or ""
        color = field(body, "primary_color").strip('"')
        gases[ids[path]] = {
            "path": path,
            "name": define(field(body, "name")),
            "heat": define(field(body, "specific_heat")),
            "rarity": define(field(body, "rarity")),
            "color": color if color.startswith("#") else named_color(color),
            "dangerous": "GAS_DANGEROUS" in flags,
        }

    # subtypesof() has them in the order they are first seen by the compiler: reaction_factors.dm comes first.
    base = "/datum/gas_reaction/standard"
    source = read(MODULE + "gasmixtures/reactions.dm")
    order = re.findall(rf"^{base}/(\w+)/init_factors", read(MODULE + "gasmixtures/reaction_factors.dm"), re.M)
    bodies = blocks(source, base)
    reactions = {}
    for path in [*order, *(path for path in bodies if path not in order)]:
        body = bodies[path]
        init = re.search(rf"^{base}/{path}/init_reqs\(\)\s*\n(.*?)^\t\)", source, re.S | re.M)[0]
        needs, limits = {}, {}
        for key, value in assoc(init, "requirements"):
            if key.startswith("/"):
                needs[gas(key)] = define(value)
            else:
                limits[key] = define(value)
        reactions[define(field(body, "id"))] = {
            "path": path,
            "name": define(field(body, "name")),
            "priority": define(field(body, "priority_group")),
            # The rarest gas has the reaction in its list.
            "key": min(needs, key=lambda g: gases[g]["rarity"]),
            "needs": needs,
            "min": limits.get("MIN_TEMP"),
            "max": limits.get("MAX_TEMP"),
        }

    recipes = {}
    for path, body in blocks(read(RECIPES + "atmos_machines_recipes.dm"), "/datum/gas_recipe/crystallizer").items():
        product, amount = assoc(body, "products")[0]
        recipes[define(field(body, "id"))] = {
            "name": define(field(body, "name")),
            "min": define(field(body, "min_temp") or "TCMB"),
            "max": define(field(body, "max_temp") or "INFINITY"),
            "energy": define(field(body, "energy_release")),
            "needs": {gas(key): define(value) for key, value in assoc(body, "requirements")},
            "product": product,
            "amount": define(amount),
        }

    fuels = {}
    for path, body in blocks(read(FUSION + "hfr_fuel_datums.dm"), "/datum/hfr_fuel").items():
        fuels[define(field(body, "id"))] = {
            "name": define(field(body, "name")),
            "heat": define(field(body, "positive_temperature_multiplier")),
            "maxTemperature": define(field(body, "temperature_change_multiplier")),
            "consumption": define(field(body, "fuel_consumption_multiplier")),
            "production": define(field(body, "gas_production_multiplier")),
            "fuel": [gas(pair[0]) for pair in assoc(body, "requirements")],
            "primary": [gas(pair[0]) for pair in assoc(body, "primary_products")],
            "tiers": [gas(pair[0]) for pair in assoc(body, "secondary_products")],
        }

    tanks = {}
    for name in ("N2O", "CO2", "PLASMA", "O2", "N2"):
        key, amount = define(f"ATMOS_TANK_{name}").split(";")[0].split("=")
        tanks[key] = float(amount)

    used = set()
    for name in {*MODULES, *SETUP} - {"data.js"}:
        if (HERE / "src" / name).exists():
            used |= set(re.findall(r"\bD\.([A-Z][A-Z0-9_]+)", (HERE / "src" / name).read_text(encoding="utf-8")))
    numbers = define.numbers()
    if missing := used - numbers.keys():
        sys.exit(f"Defines used by src/ that are not there anymore: {', '.join(sorted(missing))}")
    machine = read(THERMOMACHINE)
    return {
        "defines": {name: numbers[name] for name in sorted(used)},
        "gases": gases,
        "reactions": reactions,
        "recipes": recipes,
        "fuels": fuels,
        "tankMoles": tanks,
        "thermomachine": {
            "heating": define(re.search(r"var/base_heating = (\S+)", machine)[1]),
            "cooling": define(re.search(r"var/base_cooling = (\S+)", machine)[1]),
        },
    }


def named_color(name: str) -> str:
    source = read("code/__DEFINES/colors.dm")
    return re.search(rf'^#define {name}\s+"(#\w+)"', source, re.M)[1]


def current_ports() -> dict[str, str]:
    return {name: mark for path, wanted in PORTED.items() for name, mark in procs(path, wanted).items()}


def shared(engine: str) -> str:
    """The files of an engine end up in one scope, so every name in it can only be used once."""
    names = re.findall(r"^(?:const|let|function|class) (\w+)", engine, re.M)
    if twice := sorted({name for name in names if names.count(name) > 1}):
        sys.exit(f"In more than one file of src/: {', '.join(twice)}")
    return engine


def bundle(name: str, data: str) -> str:
    """One page that also works from the disk: no modules, no requests."""
    template, style, engine, ui = PAGES[name]

    def script(name: str) -> str:
        text = data if name == "data.js" else (HERE / "src" / name).read_text(encoding="utf-8")
        text = re.sub(r"^import\b.*?;\n", "", text, flags=re.M | re.S)
        text = re.sub(r"^export \{.*?\};\n", "", text, flags=re.M | re.S)
        text = re.sub(r"^export (?=const|function|class)", "", text, flags=re.M).strip()
        return text

    page = (HERE / "src" / template).read_text(encoding="utf-8")
    parts = {
        "STYLE": (HERE / "src" / style).read_text(encoding="utf-8").strip(),
        "ENGINE": shared("\n\n".join(map(script, engine))),
        "UI": "\n\n".join(map(script, ui)),
    }
    for part, text in parts.items():
        page = page.replace(f"/*{part}*/", text)
    return page


def main() -> None:
    global game
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("game", nargs="?", type=Path, help="folder of the game code")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--accept", action="store_true")
    args = parser.parse_args()
    data_file = HERE / "src/data.js"
    if not args.game:
        if args.check or args.accept:
            parser.error("this needs the folder of the game code")
        for name in PAGES:
            page = bundle(name, data_file.read_text(encoding="utf-8"))
            (HERE / name).write_text(page, encoding="utf-8", newline="\n")
            print(f"Wrote {name}")
        return
    game = args.game
    if not (game / MODULE).is_dir():
        parser.error(f"no game code in {game}")

    marks = HERE / "ported.json"
    known = json.loads(marks.read_text(encoding="utf-8")) if marks.exists() else {}
    ports = current_ports()
    if args.accept:
        marks.write_text(json.dumps(ports, indent="\t") + "\n", encoding="utf-8", newline="\n")
        known = ports
    changed = [name for name in {**known, **ports} if known.get(name) != ports.get(name)]
    for name in changed:
        print(f"Changed since it was ported to src/: {name}")

    data = "// Written by build.py, do not edit.\nexport const DATA = " + json.dumps(extract(), indent=2) + ";\n"
    outputs = {data_file: data, **{HERE / name: bundle(name, data) for name in PAGES}}
    stale = [p for p, text in outputs.items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    if args.check:
        for path in stale:
            print(f"Out of date: {path.relative_to(HERE).as_posix()}")
        sys.exit(bool(stale or changed))
    for path in stale:
        path.write_text(outputs[path], encoding="utf-8", newline="\n")
        print(f"Wrote {path.relative_to(HERE).as_posix()}")


if __name__ == "__main__":
    main()
