"""Draws the pictures of the page from the game's own maps and icons.

    python art.py path/to/game [object_tree.xml]
    python art.py path/to/game --kit

The first writes img/*.png and src/art.js for the resource planner, the second src/kit.js for the setups. --kit does not need BYOND. The types come from BYOND's compiler (dm.exe -o), which only reads the game;
give its output as a file to skip that step.
"""
import base64
import html
import json
import os
import re
import struct
import subprocess
import sys
import zlib
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DM = r'C:\Program Files (x86)\BYOND\bin\dm.exe'
N, S, E, W = 1, 2, 4, 8
STEP = {N: (0, 1), S: (0, -1), E: (1, 0), W: (-1, 0), 5: (1, 1), 6: (1, -1), 9: (-1, 1), 10: (-1, -1)}
BACK = {N: S, S: N, E: W, W: E}

# The atmospherics departments, by the areas that belong to them.
ENGINEERING = '/area/station/engineering/'
INCINERATOR = '/area/station/maintenance/disposal/incinerator'
MAPS = {
    'meta': ('MetaStation/MetaStation.dmm', [ENGINEERING + 'atmos', ENGINEERING + 'atmospherics_engine', INCINERATOR]),
    'delta': ('Deltastation/DeltaStation2.dmm', [ENGINEERING + 'atmos', INCINERATOR]),
}


# --- Types ----------------------------------------------------------------------------------------

def read_types(lines):
    """Every type with the values it sets itself."""
    types, stack, name = {}, [], None
    for line in lines:
        text = line.strip()
        depth = len(line) - len(line.lstrip('\t'))
        found = re.match(r'<(turf|obj|area|mob|object|var)\b[^>]*>([^<]*)', text)
        if found:
            while stack and stack[-1][0] >= depth:
                stack.pop()
            if found[1] == 'var':
                name = found[2].strip()
            else:
                path = (stack[-1][1] if stack else '') + '/' + found[2].strip()
                stack.append((depth, path))
                types.setdefault(path, {})
                name = None
        elif name and stack and (found := re.match(r'<val\b[^>]*>(.*)</val>', text)):
            types[stack[-1][1]][name] = html.unescape(found[1])
            name = None
    return types


def string(value):
    return ''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', value or ''))


def bits(value):
    """The compiler leaves the operators out: 1<<0 | 1<<5 is written 1015."""
    value = value or ''
    return sum(1 << int(shift) for shift in re.findall(r'1(1\d|[02-9]|1(?!\d))', value))


def number(value, default=0):
    value = value or ''
    top_down = re.fullmatch(r'(\d+(?:\.\d+)?)10000', value)
    try:
        return float(top_down[1]) + 10000 if top_down else float(value)
    except ValueError:
        return default


class Types:
    def __init__(self, types):
        self.own = types
        self.cache = {}

    def get(self, path):
        if path not in self.cache:
            parent = path.rsplit('/', 1)[0]
            above = self.get(parent) if parent else self.own.get('/atom', {}) | self.own.get('/atom/movable', {})
            self.cache[path] = above | self.own.get(path, {})
        return self.cache[path]


# --- Icons ----------------------------------------------------------------------------------------

def read_png(path):
    raw = open(path, 'rb').read()
    pos, idat, meta, palette, alpha = 8, b'', '', [], b''
    while pos < len(raw):
        size, = struct.unpack('>I', raw[pos:pos + 4])
        kind, body = raw[pos + 4:pos + 8], raw[pos + 8:pos + 8 + size]
        pos += 12 + size
        if kind == b'IHDR':
            width, height, depth, color = struct.unpack('>IIBB', body[:10])
        elif kind == b'PLTE':
            palette = [body[i:i + 3] for i in range(0, len(body), 3)]
        elif kind == b'tRNS':
            alpha = body
        elif kind == b'zTXt':
            meta = zlib.decompress(body.split(b'\0', 1)[1][1:]).decode()
        elif kind == b'IDAT':
            idat += body
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[color]
    stride, bpp = (width * channels * depth + 7) // 8, max(1, channels * depth // 8)
    data, rows, last = zlib.decompress(idat), [], bytearray(stride)
    for y in range(height):
        mode, line = data[y * (stride + 1)], bytearray(data[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        if mode:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b, c = last[i], last[i - bpp] if i >= bpp else 0
                if mode == 1:
                    line[i] = (line[i] + a) & 255
                elif mode == 2:
                    line[i] = (line[i] + b) & 255
                elif mode == 3:
                    line[i] = (line[i] + (a + b) // 2) & 255
                else:
                    pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                    line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        last = line
        out = []
        for x in range(width):
            if color in (0, 3):
                i = (line[x * depth // 8] >> (8 - depth - x * depth % 8)) & ((1 << depth) - 1)
                if color == 3:
                    out.append((*palette[i], alpha[i] if i < len(alpha) else 255))
                else:
                    grey = i * 255 // ((1 << depth) - 1)
                    out.append((grey, grey, grey, 0 if alpha and i == alpha[1] else 255))
            else:
                p = line[x * channels:(x + 1) * channels]
                out.append({2: lambda: (*p, 255), 4: lambda: (p[0], p[0], p[0], p[1]), 6: lambda: tuple(p)}[color]())
        rows.append(out)
    return width, height, rows, meta


class Icons:
    def __init__(self, game):
        self.game = game
        self.files = {}

    def file(self, name):
        if name not in self.files:
            width, _, rows, meta = read_png(os.path.join(self.game, name))
            w = int((re.search(r'width = (\d+)', meta) or [0, 32])[1])
            h = int((re.search(r'height = (\d+)', meta) or [0, 32])[1])
            states, index = {}, 0
            for part in meta.split('state = "')[1:]:
                state = part.split('"\n')[0]
                info = dict(re.findall(r'(\w+) = (.+)', part))
                dirs, frames = int(info.get('dirs', 1)), int(info.get('frames', 1))
                states.setdefault(state, (index, dirs))
                index += dirs * frames
            self.files[name] = (width // w, w, h, rows, states)
        return self.files[name]

    def has(self, name, state):
        return state in self.file(name)[4]

    def get(self, name, state, facing=S):
        """The first frame of a state as rows of pixels, or nothing if there is none."""
        columns, w, h, rows, states = self.file(name)
        if state not in states:
            state = ''
            if state not in states:
                return None
        index, dirs = states[state]
        order = [S, N, E, W, 6, 10, 5, 9][:dirs]
        if facing not in order:
            facing = {5: E, 6: E, 9: W, 10: W}.get(facing, S) if dirs > 1 else S
        index += order.index(facing)
        x, y = index % columns * w, index // columns * h
        return [row[x:x + w] for row in rows[y:y + h]]


def rgba(color):
    found = re.fullmatch(r'#([0-9a-fA-F]{3,8})', color or '')
    if not found:
        return {'red': (255, 0, 0, 255), 'white': None}.get(color)
    code = found[1]
    if len(code) < 6:
        code = ''.join(c * 2 for c in code)
    return tuple(int((code + 'FF')[i:i + 2], 16) for i in (0, 2, 4, 6))


class Canvas:
    def __init__(self, width, height):
        self.width, self.height = width, height
        self.rows = [[(0, 0, 0, 0)] * width for _ in range(height)]

    def paint(self, picture, left, top, color=None, alpha=255):
        if color:
            alpha = alpha * color[3] // 255
        for y, line in enumerate(picture, top):
            if not 0 <= y < self.height:
                continue
            row = self.rows[y]
            for x, (r, g, b, a) in enumerate(line, left):
                if not a or not 0 <= x < self.width:
                    continue
                if color:
                    r, g, b = r * color[0] // 255, g * color[1] // 255, b * color[2] // 255
                a = a * alpha // 255
                R, G, B, A = row[x]
                if a < 255 and A:
                    under = A * (255 - a) // 255
                    total = a + under
                    if not total:
                        continue
                    r, g, b = ((n * a + o * under) // total for n, o in ((r, R), (g, G), (b, B)))
                    a = total
                row[x] = (r, g, b, a)


def write_png(rows):
    """With a palette of at most 256 colours, which these pictures are fine with."""
    def coarse(p, step):
        return (0, 0, 0, 0) if p[3] < 128 else (*(min(255, (c + step // 2) // step * step) for c in p[:3]), 255)
    step = 1
    while True:
        colours = {}
        for row in rows:
            for p in row:
                key = coarse(p, step)
                if key not in colours:
                    colours[key] = len(colours)
            if len(colours) > 4096:
                break
        if len(colours) <= 4096:
            break
        step += 2
    # Keep the common colours, give the others the nearest one of them.
    counts = defaultdict(int)
    for row in rows:
        for p in row:
            counts[coarse(p, step)] += 1
    keep = sorted(counts, key=lambda c: -counts[c])
    if len(keep) > 256:
        chosen = keep[:160]
        # The rest of the room goes to colours that would be changed the most.
        def far(c, others):
            return min(sum((x - y) ** 2 for x, y in zip(c, o)) for o in others)
        left = {c: far(c, chosen) for c in keep[160:]}
        while len(chosen) < 256:
            worst = max(left, key=lambda c: left[c] * counts[c] ** 0.5)
            chosen.append(worst)
            del left[worst]
            for c in left:
                left[c] = min(left[c], sum((x - y) ** 2 for x, y in zip(c, worst)))
        keep = chosen
    keep.sort(key=lambda c: c[3])
    place = {c: i for i, c in enumerate(keep)}
    for c in counts:
        if c not in place:
            place[c] = min(range(len(keep)), key=lambda i: sum((x - y) ** 2 for x, y in zip(c, keep[i])))
    data = b''.join(b'\0' + bytes(place[coarse(p, step)] for p in row) for row in rows)

    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', len(rows[0]), len(rows), 8, 3, 0, 0, 0))
            + chunk(b'PLTE', b''.join(bytes(c[:3]) for c in keep)) + chunk(b'tRNS', bytes(c[3] for c in keep if c[3] < 255))
            + chunk(b'IDAT', zlib.compress(data, 9)) + chunk(b'IEND', b''))


# --- Maps -----------------------------------------------------------------------------------------

def read_map(path):
    """The types on every tile, with what the map changes on them."""
    text = open(path, encoding='utf-8').read()
    keys = {}
    for key, body in re.findall(r'^"(\w+)" = \((.*?)\)\n(?="|\n|\()', text, re.S | re.M):
        content = []
        for path, _, changes in re.findall(r'^(/[\w/]+)(\{(.*?)\n\t\})?', body, re.S | re.M):
            content.append((path, dict(re.findall(r'^\t(\w+) = (.*?);?$', changes, re.M))))
        keys[key] = content
    tiles = {}
    for x, _, rows in re.findall(r'^\((\d+),(\d+),1\) = \{"\n(.*?)\n"\}', text, re.S | re.M):
        rows = rows.split('\n')
        for i, key in enumerate(rows):
            tiles[int(x), len(rows) - i] = keys[key]
    return tiles


class Thing:
    def __init__(self, path, values, at):
        self.path, self.values, self.at = path, values, at
        self.dir = int(number(values.get('dir'), S)) or S
        self.icon = (values.get('icon') or '').strip("'")
        self.state = string(values.get('icon_state'))
        self.plane, self.layer = number(values.get('plane'), -4), number(values.get('layer'), 3)
        self.x, self.y = (int(number(values.get(a)) + number(values.get(b))) for a, b in (('pixel_x', 'pixel_w'), ('pixel_y', 'pixel_z')))
        self.color = string(values.get('color'))
        self.alpha = int(number(values.get('alpha'), 255))
        self.groups = set(string(values.get('smoothing_groups')).split(',')) - {''}
        self.joins = set(string(values.get('canSmoothWith')).split(',')) - {''}
        self.smooth = bits(values.get('smoothing_flags'))
        self.pipe_layer = int(number(values.get('piping_layer'), 3))
        self.over, self.under = [], []
        self.ends = self.directions()

    def isa(self, *paths):
        return any(('/' + p + '/') in self.path + '/' for p in paths)

    def directions(self):
        """The directions its pipes go to."""
        if self.isa('pipe/smart/manifold4w'):
            return 15
        d = self.dir
        straight = N | S if d in (N, S) else E | W if d in (E, W) else d
        if self.isa('pipe/smart/manifold'):
            return 15 & ~d
        if self.isa('pipe/smart/simple', 'pipe/bridge_pipe', 'pipe/layer_manifold', 'components/binary', 'pipe/heat_exchanging/simple'):
            return straight
        if self.isa('components/trinary'):
            side = {N: E, S: W, E: S, W: N}[d]
            return straight | (BACK[side] if '_f' in self.state or 'flipped' in self.path else side)
        if self.isa('components/unary', 'pipe/heat_exchanging/junction'):
            return d
        return 0


HIDDEN = ('effect/landmark', 'effect/mapping_helpers', 'effect/spawner/random', 'effect/turf_decal/raven', 'effect/abstract', 'effect/decal/cleanable',
          'sign/poster', 'effect/spawner/costume',
          'machinery/atmospherics/pipe/multiz')


class Station:
    def __init__(self, types, icons, path, wanted):
        self.types, self.icons = types, icons
        self.areas, self.tiles = {}, {}
        tiles = read_map(path)
        inside = [at for at, content in tiles.items() if any(
            (p + '/').startswith(tuple(w + '/' for w in wanted)) for p, _ in content)]
        x0, y0 = (min(at[i] for at in inside) - 1 for i in (0, 1))
        x1, y1 = (max(at[i] for at in inside) + 1 for i in (0, 1))
        self.box = x0, y0, x1, y1
        for at, content in tiles.items():
            if x0 - 1 <= at[0] <= x1 + 1 and y0 - 1 <= at[1] <= y1 + 1:
                self.tiles[at] = list(self.things(at, content))
        self.dress()

    def things(self, at, content):
        for path, changes in content:
            if path.startswith('/area'):
                self.areas[at] = path
                continue
            if path.startswith('/obj/item/kirbyplants/random'):
                path = '/obj/item/kirbyplants'
            values = self.types.get(path) | changes
            if 'effect/spawner/structure' in path:
                for spawned in re.findall(r'/obj(?:/(?!obj/)\w+)+', values.get('spawn_list', '')):
                    yield Thing(spawned, self.types.get(spawned), at)
            elif not path.startswith('/mob') and not any(('/' + p) in path for p in HIDDEN):
                yield Thing(path, values, at)

    def near(self, at, direction):
        dx, dy = STEP[direction]
        return self.tiles.get((at[0] + dx, at[1] + dy), [])

    def joined(self, thing):
        def meets(direction):
            return any(thing.joins & other.groups for other in self.near(thing.at, direction)
                       if other.path.startswith('/turf') or any(j.startswith('-') for j in thing.joins))
        junction = sum(d for d in (N, S, E, W) if meets(d))
        if not thing.smooth & 2:
            for d, flag in ((5, 16), (6, 32), (10, 64), (9, 128)):
                if junction & d == d and meets(d):
                    junction |= flag
        return junction

    def pipe_to(self, thing, direction):
        """What a pipe is connected to on that side."""
        for other in self.near(thing.at, direction):
            if not other.ends & BACK[direction]:
                continue
            if thing.pipe_layer != other.pipe_layer and not thing.isa('layer_manifold') and not other.isa('layer_manifold'):
                continue
            mine, theirs = string(thing.values.get('pipe_color')), string(other.values.get('pipe_color'))
            if thing.isa('pipe/smart') and other.isa('pipe/smart') and mine != theirs and '#FFFFFF' not in (mine.upper(), theirs.upper()):
                continue
            return other
        return None

    def dress(self):
        """Sets what the game only works out when a round starts."""
        for at, things in self.tiles.items():
            turf = next(t for t in things if t.path.startswith('/turf'))
            covered = turf.path.startswith('/turf/closed') or number(turf.values.get('underfloor_accessibility')) < 1
            if any(t.isa('structure/lattice/catwalk', 'structure/lattice') for t in things):
                covered = False
            for t in list(things):
                self.dress_one(t, things)
                buried = t.isa('structure/cable', 'structure/disposalpipe', 'machinery/duct', 'machinery/power/terminal') or (
                    t.isa('machinery/atmospherics/pipe') and number(t.values.get('hide')))
                if covered and buried and not t.isa('structure/disposalpipe/broken'):
                    things.remove(t)
                if covered and t.isa('components/unary/vent_pump', 'components/unary/vent_scrubber'):
                    t.under = []

    def dress_one(self, t, things):
        icons = self.icons
        if t.smooth & 3:
            state = f"{string(t.values.get('base_icon_state'))}-{self.joined(t)}"
            if t.icon and icons.has(t.icon, state):
                t.state = state
        elif t.isa('turf/open/floor') and not icons.has(t.icon, t.state):
            t.state = string(t.values.get('base_icon_state')) or t.state
        elif t.isa('structure/cable') and not t.isa('multilayer'):
            level = {'layer1': 1, 'layer3': 4}.get(t.path.split('/')[-1], 2)
            links = [d for d in (N, S, E, W) if any(
                o.isa('structure/cable') and o.path == t.path for o in self.near(t.at, d))]
            node = any(o.isa('machinery/power') or o.isa('structure/grille') for o in things) and len(links) > 1
            t.state = f'l{level}-' + ('-'.join(map(str, links)) or 'noconnection') + ('-node' if node else '')
        elif t.isa('pipe/smart'):
            links = sum(d for d in (N, S, E, W) if t.ends & d and self.pipe_to(t, d))
            short = 0
            if links in (0, N, S, E, W):
                if links:
                    short = BACK[links] & t.ends
                for d in (N, S, E, W):
                    if links | short not in (0, N, S, E, W):
                        break
                    if t.ends & d and not links & d:
                        short |= d
            t.icon = 'icons/obj/pipes_n_cables/!pipes_bitmask.dmi'
            t.state, t.dir = f'{links | short << 4}_{t.pipe_layer}', S
            t.layer += (t.pipe_layer - 3) * 0.0005
        elif t.isa('pipe/bridge_pipe'):
            t.state = 'bridge_center'
        elif t.isa('pipe/layer_manifold'):
            t.state = 'manifoldlayer_center'
            for d in (N, S, E, W):
                other = t.ends & d and self.pipe_to(t, d)
                if other:
                    for level in range(1, 6) if other.isa('layer_manifold') else [other.pipe_layer]:
                        t.over.append(('icons/obj/pipes_n_cables/layer_manifold_underlays.dmi', f'intact_{d}_{level}', S,
                                       string(other.values.get('pipe_color'))))
        elif t.isa('atmospherics/components'):
            self.dress_component(t)
        elif t.isa('door/airlock'):
            cover = string(t.values.get('airlock_material')) or ('glass' if number(t.values.get('glass')) else '')
            t.over.append((t.values['overlays_file'].strip("'"), f'{cover}_closed', S, '') if cover else (t.icon, 'fill_closed', S, ''))
        elif t.isa('portable_atmospherics/canister'):
            t.over.append(('icons/obj/pipes_n_cables/canisters.dmi', 'can-3', S, ''))

    def dress_component(self, t):
        level = t.pipe_layer
        t.color = ''
        for d in (N, S, E, W):
            if t.ends & d:
                other = self.pipe_to(t, d)
                color = string((other or t).values.get('pipe_color'))
                kind = 'intact' if other else 'exposed'
                t.under.append(('icons/obj/pipes_n_cables/pipe_underlays.dmi', f'{kind}_{d}_{level}', S, color))
        found = re.fullmatch(r'(.+?)_map(_on|_siphon_on)?-\d', t.state)
        flipped = '_f' if '_f' in t.state else ''
        if found:
            on = bool(found[2])
            base = found[1]
            names = {
                'vent': ('vent_in' if '_siphon' in t.state else 'vent_out') if on else 'vent_off',
                'scrub': 'scrub_on' if on else 'scrub_off',
                'inje': 'inje_on' if on else 'inje_off',
            }
            candidates = [names.get(base), f"{base}_{'on' if on else 'off'}-{level}", f"{base}_{'on' if on else 'off'}-0", base]
            t.state = next((s for s in candidates if s and self.icons.has(t.icon, s)), t.state)
        elif t.isa('components/trinary'):
            base = re.match(r'(filter|mixer)_(on|off)', t.state)
            if base:
                t.state = f'{base[0]}-{level}{flipped}' if self.icons.has(t.icon, f'{base[0]}-{level}{flipped}') else f'{base[0]}-0{flipped}'

    def draw(self):
        x0, y0, x1, y1 = self.box
        canvas = Canvas((x1 - x0 + 1) * 32, (y1 - y0 + 1) * 32)
        order = []
        for (x, y), things in self.tiles.items():
            for i, t in enumerate(things):
                if t.isa('turf/open/space', 'turf/open/openspace') or not t.icon or number(t.values.get('invisibility')) > 0:
                    continue
                plane = -4.5 if t.plane == -5 else t.plane
                order.append((plane, t.layer, -y, x, i, t))
        for _, _, _, _, _, t in sorted(order, key=lambda o: o[:5]):
            left, bottom = (t.at[0] - x0) * 32 + t.x, (y1 - t.at[1] + 1) * 32 - t.y
            looks = [(u[0], u[1], u[2], u[3]) for u in t.under] + [(t.icon, t.state, t.dir, t.color)]
            looks += [(o[0], o[1], o[2], o[3]) for o in t.over]
            for name, state, facing, color in looks:
                try:
                    picture = self.icons.get(name, state, facing)
                except FileNotFoundError:
                    picture = None
                if picture:
                    canvas.paint(picture, left, bottom - len(picture), rgba(color), t.alpha)
        return canvas


# --- What the page needs --------------------------------------------------------------------------

def boxes(tiles, box):
    """The tiles as few [column, row, width, height], counted from the top left of the picture."""
    left, out = set(tiles), []
    while left:
        group, edge = set(), [min(left)]
        while edge:
            x, y = edge.pop()
            if (x, y) in left:
                left.remove((x, y))
                group.add((x, y))
                edge += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
        xs, ys = {x for x, _ in group}, {y for _, y in group}
        out.append([min(xs) - box[0], box[3] - max(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1])
    return out


def places_of(station):
    """Where the tanks and the machines of a department are."""
    found = defaultdict(list)
    for at, things in station.tiles.items():
        area = station.areas.get(at, '')
        burn = area == INCINERATOR
        fusion = area.endswith(('atmospherics_engine', 'hfr_room'))
        if not (burn or area.startswith(ENGINEERING + 'atmos')):
            continue
        for t in things:
            tank = re.fullmatch(r'/turf/open/floor/engine/(n2|o2|plasma|co2|n2o)', t.path)
            if tank:
                found[tank[1]].append(at)
            elif burn and t.path == '/turf/open/floor/engine/vacuum':
                found['burn'].append(at)
            elif fusion and re.fullmatch(r'/obj/effect/turf_decal/(box/white|bot/left|bot/right)', t.path):
                found['hfr'].append(at)
            elif area == ENGINEERING + 'atmos' and t.isa('components/unary/thermomachine'):
                found['heat'].append(at)
            elif t.isa('machinery/electrolyzer'):
                found['electrolyzer'].append(at)
            elif t.isa('components/binary/crystallizer'):
                found['crystallizer'].append(at)
    return {name: boxes(tiles, station.box) for name, tiles in sorted(found.items())}


MACHINES = {
    'heater': ('/obj/machinery/atmospherics/components/unary/thermomachine/heater/on', None),
    'freezer': ('/obj/machinery/atmospherics/components/unary/thermomachine/freezer/on', None),
    'crystallizer': ('/obj/machinery/atmospherics/components/binary/crystallizer', 'crystallizer-on'),
    'electrolyzer': ('/obj/machinery/electrolyzer', 'electrolyzer-standby'),
    'hfr': ('/obj/machinery/atmospherics/components/unary/hypertorus/core', None),
    'supermatter': ('/obj/machinery/power/supermatter_crystal', None),
    'fire': ('/obj/effect/hotspot', 'fire'),
    'exchanger': ('/obj/machinery/atmospherics/pipe/heat_exchanging/simple', 'pipe11-3'),
}


def sprites_of(game, types, icons):
    """Small pictures of gases (their canisters), crystallizer products and machines."""
    def source(path):
        return open(os.path.join(game, path), encoding='utf-8').read()
    wanted = {name: look for name, look in MACHINES.items()}
    ids = dict(re.findall(r'#define (GAS_\w+) "(\w+)"', source('code/__DEFINES/atmospherics/atmos_gasses.dm')))
    for name, path in re.findall(r'(GAS_\w+) = (/obj/[\w/]+)', source('code/_globalvars/lists/canisters.dm')):
        wanted[ids[name]] = (path, None)
    recipes = source('code/modules/atmospherics/machinery/components/gas_recipe_machines/atmos_machines_recipes.dm')
    for name, path in re.findall(r'\tid = "(\w+)".*?products = list\((/obj/[\w/]+)', recipes, re.S):
        wanted['item:' + name] = (path, None)
    out = {}
    for name, (path, state) in wanted.items():
        thing = Thing(path, types.get(path), (0, 0))
        picture = icons.get(thing.icon, state or thing.state, S)
        if picture is None or (state or thing.state) not in icons.file(thing.icon)[4]:
            raise SystemExit(f'No picture for {name}: {thing.icon} {state or thing.state}')
        canvas = Canvas(len(picture[0]), len(picture))
        canvas.paint(picture, 0, 0, rgba(thing.color))
        rows = [row for row in canvas.rows if any(p[3] for p in row)]
        used = [x for x in range(canvas.width) if any(row[x][3] for row in rows)]
        rows = [row[used[0]:used[-1] + 1] for row in rows]
        out[name] = [len(rows[0]), len(rows), 'data:image/png;base64,' + base64.b64encode(write_png(rows)).decode()]
    return out


# --- The pieces of the setups ---------------------------------------------------------------------

ATMOS = 'icons/obj/machines/atmospherics/'
PIPES = 'icons/obj/pipes_n_cables/'
MAP_ICONS = 'icons/map_icons/objects.dmi'
UNARY = '/obj/machinery/atmospherics/components/unary/'
PORTABLE = '/obj/machinery/portable_atmospherics/canister'
# In the order of src/layouts.js.
FACING = [N, E, S, W]
TURNED = {
    'pump': [('binary_devices.dmi', 'pump_on-1')],
    'volume': [('binary_devices.dmi', 'volpump_on-1')],
    'valve': [('binary_devices.dmi', 'mvalve_off-1')],
    'mixer': [('trinary_devices.dmi', 'mixer_on-0')],
    'filter': [('trinary_devices.dmi', 'filter_on-0')],
    'injector': [('unary_devices.dmi', 'inje_cap'), ('unary_devices.dmi', 'inje_on')],
    'scrubber': [('unary_devices.dmi', 'scrub_cap'), ('unary_devices.dmi', 'scrub_wide')],
    'connector': [('unary_devices.dmi', 'connector'), ('unary_devices.dmi', 'connector_cap')],
}
CANISTERS = {
    'empty': '', 'o2': '/oxygen', 'n2': '/nitrogen', 'co2': '/carbon_dioxide', 'plasma': '/plasma', 'n2o': '/nitrous_oxide', 'bz': '/bz',
    'tritium': '/tritium', 'pluoxium': '/pluoxium', 'nitrium': '/nitrium', 'hypernoblium': '/nob', 'freon': '/freon', 'healium': '/healium',
    'water_vapor': '/water_vapor',
}
STACKS = 'icons/obj/stack_objects.dmi'
PARTS = 'icons/obj/devices/stock_parts.dmi'
PLAIN = {
    'pipe_scrubber': (PIPES + 'atmos.dmi', 'pipe_scrubber_active'),
    'air_scrubber': (PIPES + 'atmos.dmi', 'scrubber_1'),
    'igniter': ('icons/obj/machines/floor.dmi', 'igniter1'),
    'switch': ('icons/obj/machines/wallmounts.dmi', 'button'),
    'sensor': ('icons/obj/wallmounts.dmi', 'gsensor1'),
    'floor': ('icons/turf/floors.dmi', 'floor'),
    'plating': ('icons/turf/floors.dmi', 'plating'),
    'box': ('icons/turf/decals.dmi', 'box'),
    'holofan': ('icons/effects/holosigns.dmi', 'holo_firelock'),
    'projector': ('icons/obj/devices/tool.dmi', 'signmaker_atmos'),
    'portable_pump': (PIPES + 'atmos.dmi', 'siphon_1'),
    'engine': ('icons/turf/floors.dmi', 'engine'),
    'rpd': ('icons/obj/tools.dmi', 'rpd'),
    'wrench': ('icons/obj/tools.dmi', 'wrench'),
    'welder': ('icons/obj/tools.dmi', 'welder'),
    'crowbar': ('icons/obj/tools.dmi', 'crowbar'),
    'screwdriver': ('icons/obj/tools.dmi', 'screwdriver_caravan'),
    'multitool': ('icons/obj/devices/tool.dmi', 'multitool'),
    'analyzer': ('icons/obj/devices/scanner.dmi', 'analyzer'),
    'iron': (STACKS, 'sheet-metal_3'),
    'plasteel': (STACKS, 'sheet-plasteel_3'),
    'glass': (STACKS, 'sheet-glass_3'),
    'rods': (STACKS, 'rods'),
    'cable': (STACKS, 'coil', '#FF4444'),
    'matter_bin': (PARTS, 'matter_bin'),
    'laser1': (PARTS, 'micro_laser'),
    'laser3': (PARTS, 'ultra_high_micro_laser'),
    'laser4': (PARTS, 'quadultra_micro_laser'),
    'bin3': (PARTS, 'super_matter_bin'),
    'bin4': (PARTS, 'bluespace_matter_bin'),
    'igniter_part': ('icons/obj/devices/new_assemblies.dmi', 'igniter'),
    'board': ('icons/obj/devices/circuitry_n_data.dmi', 'circuit_board', '#F1A45A'),
}


def kit(game):
    """Every piece in the directions that a setup uses it, without BYOND."""
    icons, pictures = Icons(game), {}

    def draw(name, *layers):
        canvas = Canvas(32, 32)
        for file, state, facing, color in layers:
            if not icons.has(file, state):
                sys.exit(f'{file} has no {state}')
            canvas.paint(icons.get(file, state, facing), 0, 0, rgba(color))
        pictures[name] = 'data:image/png;base64,' + base64.b64encode(write_png(canvas.rows)).decode()

    for name, layers in TURNED.items():
        for i, facing in enumerate(FACING):
            # A valve has two directions only.
            turned = {S: N, W: E}.get(facing, facing) if name == 'valve' else facing
            draw(f'{name}{i}', *((ATMOS + file, state, turned, None) for file, state in layers))
    for i, facing in enumerate(FACING):
        for name, state in ('heater', ''), ('freezer', '/freezer/on'):
            draw(f'{name}{i}', (ATMOS + 'thermomachine.dmi', 'pipe', facing, None), (MAP_ICONS, UNARY + 'thermomachine' + state, S, None))
    alarm = 'icons/obj/machines/wallmounts.dmi'
    meter = PIPES + 'meter.dmi'
    draw('meter', (meter, 'meter_base', S, None), (meter, 'pressure2_3', S, None), (meter, 'buttons2', S, None))
    draw('alarm', (alarm, 'alarmp', S, None), (alarm, 'alarm0', S, None))
    for links in range(1, 16):
        if links & (links - 1):
            draw(f'pipe{links}', (PIPES + '!pipes_bitmask.dmi', f'{links}_3', S, None))
    for joined in range(16):
        draw(f'wall{joined}', ('icons/turf/walls/reinforced_wall.dmi', f'reinforced_wall-{joined}', S, None))
    for gas, path in CANISTERS.items():
        draw('gas:' + gas, (MAP_ICONS, PORTABLE + path, S, None))
    for name, (file, state, *color) in PLAIN.items():
        draw(name, (file, state, S, color[0] if color else None))
    text = '// Written by art.py --kit, do not edit.\nexport const KIT = ' + json.dumps(pictures, indent=2) + ';\n'
    open(os.path.join(HERE, 'src', 'kit.js'), 'w', encoding='utf-8', newline='\n').write(text)
    print(len(pictures), 'pictures,', len(text) // 1024, 'KB')


def main():
    game = sys.argv[1]
    if '--kit' in sys.argv:
        return kit(game)
    if len(sys.argv) > 2:
        lines = open(sys.argv[2], encoding='utf-8', errors='replace')
    else:
        lines = subprocess.run([DM, '-o', 'tgstation.dme'], cwd=game, capture_output=True, encoding='utf-8', errors='replace').stdout.splitlines()
    types, icons = Types(read_types(lines)), Icons(game)
    os.makedirs(os.path.join(HERE, 'img'), exist_ok=True)
    maps = {}
    for name, (file, wanted) in MAPS.items():
        station = Station(types, icons, os.path.join(game, '_maps', 'map_files', file), wanted)
        data = write_png(station.draw().rows)
        open(os.path.join(HERE, 'img', name + '.png'), 'wb').write(data)
        print(name, station.box, len(data) // 1024, 'KB')
        x0, y0, x1, y1 = station.box
        maps[name] = {'width': x1 - x0 + 1, 'height': y1 - y0 + 1, 'places': places_of(station)}
    art = {'maps': maps, 'sprites': sprites_of(game, types, icons)}
    text = '// Written by art.py, do not edit.\nexport const ART = ' + json.dumps(art, indent=2) + ';\n'
    # Short lists of numbers on one line.
    text = re.sub(r'\[\s+((?:-?\d+,\s+)+-?\d+)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m[1]) + ']', text)
    open(os.path.join(HERE, 'src', 'art.js'), 'w', encoding='utf-8', newline='\n').write(text)
    print(len(art['sprites']), 'sprites,', len(text) // 1024, 'KB')


if __name__ == '__main__':
    main()
