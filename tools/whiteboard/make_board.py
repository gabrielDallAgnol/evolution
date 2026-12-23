"""
Lays "The Spire game plan" out on its whiteboard from the plan as data (plan_data.py writes scratch/board/plan.json):

    python3 tools/whiteboard/make_board.py    ->  scratch/board/out/elements/*.json, meta.json, preview.svg

One JSON file an element, back to front, for the whiteboard's own store; batches.py then lists what to send.
How the board is laid out, and why, is in docs/game-plan.md ("The whiteboard").
"""
import json
import os
import sys

from boardlib import Board, block_h
import mapart

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'scratch', 'board')
plan = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(WORK, 'plan.json')))

IDS = os.path.join(HERE, 'ids.json')
b = Board(first=3, ids=json.load(open(IDS)) if os.path.exists(IDS) else None)
W = 4600
GAP = 210
ORDER = ['builder', 'grower', 'fighter', 'spirit', 'wanderer', 'neighbour']
LIVES = {l['id']: l for l in plan['lives']}
SHORT = {'builder': 'Builder', 'grower': 'Grower', 'fighter': 'Fighter', 'spirit': 'Spirit-friend', 'wanderer': 'Wanderer',
         'neighbour': 'Neighbour'}
COLOUR = {'built': 'green', 'chapter_one': 'blue', 'planned': 'gray'}
PART = [0]


def header(x, y, title, sub=None, wrap=2300):
    PART[0] += 1
    b.text(x, y, '%d. %s' % (PART[0], title), size='title')
    yy = y + 66 + 16
    if sub:
        b.text(x, yy, sub, size='large', wrap=wrap)
        yy += b.text_h(sub, 'large', wrap) + 10
    return yy + 60


# ---------------------------------------------------------------------------------------------------------------------
# Title, what this is, what the colours mean
# ---------------------------------------------------------------------------------------------------------------------
SUMMARY = plan['summary']
b.text(0, 0, 'The Spire: every path through the game', size='huge', eid='e1')
b.text(0, 150, SUMMARY, size='large', wrap=2600, eid='e2')
top = 150 + b.text_h(SUMMARY, 'large', 2600)

kx = 2860
b.text(kx, 150, 'What the colours mean', size='large')
key = [('green', '**In the game today**'), ('blue', '**Chapter one**: being built now'), ('gray', '**Planned** on this board'),
       ('orange', '**Decide**: only you can answer')]
for i, (c, t) in enumerate(key):
    b.block(kx + (i % 2) * 470, 214 + (i // 2) * 76, 440, t, h=56, color=c)
top = max(top, 214 + 2 * 76)
y = top + 190


# ---------------------------------------------------------------------------------------------------------------------
# One hero, six lives
# ---------------------------------------------------------------------------------------------------------------------
CW, GX, GY = 688, 440, 250
CHIP_W = 300
GRID = {'builder': (0, 0), 'grower': (1, 0), 'neighbour': (2, 0), 'wanderer': (0, 1), 'spirit': (1, 1), 'fighter': (2, 1)}
LINKS = [  # from life, its slot, to life, its slot, what passes
    ('builder', 1, 'grower', 0, 'pond, pantry and orchard beds'),
    ('grower', 4, 'builder', 5, 'thatch, vines and dyes'),
    ('grower', 1, 'neighbour', 0, 'a dish to share'),
    ('neighbour', 4, 'grower', 5, 'a calf, cuttings, a friend who waters'),
    ('wanderer', 1, 'spirit', 0, 'wayside shrines found'),
    ('spirit', 4, 'wanderer', 5, 'wind lines, crystal steps, currents'),
    ('spirit', 1, 'fighter', 0, 'a standing flame'),
    ('fighter', 4, 'spirit', 5, 'night cores'),
    ('builder', 4, 'wanderer', 0, 'ladder and rope'),
    ('wanderer', 1, 'builder', 5, 'plans from look-outs'),
    ('grower', 4, 'spirit', 0, "each spirit's plant"),
    ('spirit', 1, 'grower', 5, 'mist: a rainy morning'),
    ('neighbour', 4, 'fighter', 0, 'lantern-bearers'),
    ('fighter', 1, 'neighbour', 5, 'freed climbers settle'),
]
SHARED = [tuple(c) for c in plan['shared']]


def part_lives(x, y):
    b.scope('lives')
    y0 = header(x, y, 'One hero, six lives',
                'Each life is a game by itself. The arrows are fourteen of the gifts that pass between them; all thirty are in "What each life gives the others".',
                wrap=2900)
    chip_h = max(block_h(CHIP_W, '**%s**\n%s' % (s['name'], s['note'])) for l in plan['lives'] for s in l['systems'])
    chip_h = max(chip_h, max(block_h(340, '**%s**\n%s' % (n, t)) for n, t, _ in SHARED))
    ch = 3 * chip_h + 2 * 26 + 112
    chips = {}
    for lid in ORDER:
        life = LIVES[lid]
        col, row = GRID[lid]
        cx = x + col * (CW + GX)
        cy = y0 + row * (ch + GY)
        b.section(cx, cy, CW, ch, '%s · skill: %s' % (life['name'], life['skill']))
        chips_h = 3 * chip_h + 2 * 26
        if row == 0:
            b.text(cx + 24, cy + 22, '**Pride:** ' + life['pride'], wrap=CW - 48)
            first = cy + 22 + 64
        else:
            first = cy + 24
            b.text(cx + 24, first + chips_h + 16, '**Pride:** ' + life['pride'], wrap=CW - 48)
        for slot, sysm in enumerate(life['systems'][:6]):
            px = cx + 24 + (slot % 2) * (CHIP_W + 40)
            py = first + (slot // 2) * (chip_h + 26)
            chips[(lid, slot)] = b.block(px, py, CHIP_W, '**%s**\n%s' % (sysm['name'], sysm['note']), h=chip_h,
                                        color=COLOUR[sysm['status']], align='left')
    for (fl, fs, tl, ts, label) in LINKS:
        (fc, fr), (tc, tr) = GRID[fl], GRID[tl]
        if fr == tr:
            sides = ('right', 'left') if fc < tc else ('left', 'right')
        else:
            sides = ('bottom', 'top') if fr < tr else ('top', 'bottom')
        b.arrow(chips[(fl, fs)], chips[(tl, ts)], sides[0], sides[1], label=label)
    bottom = y0 + 2 * ch + GY
    sy = bottom + 120
    sw = 3 * CW + 2 * GX
    cw = int((sw - 48 - (len(SHARED) - 1) * 24) / len(SHARED))
    b.section(x, sy, sw, 24 + chip_h + 24, 'What every life shares')
    for i, (name, note, status) in enumerate(SHARED):
        b.block(x + 24 + i * (cw + 24), sy + 24, cw, '**%s**\n%s' % (name, note), h=chip_h, color=COLOUR[status], align='left')
    return sy + 24 + chip_h + 24, sw


# ---------------------------------------------------------------------------------------------------------------------
# The world: the map
# ---------------------------------------------------------------------------------------------------------------------
PLACES = [  # picture, region letter, x, y, w on the ground, side its name stands on
    ('deep', 'F', 180, 70, 100, 'left'), ('cave', 'cave', 255, 140, 110, 'left'), ('house', 'A', 395, 250, 130, 'left'),
    ('road_camp', 'B', 375, 420, 120, 'left'), ('lowmarsh', 'C', 270, 540, 160, 'left'),
    ('high_pass', 'E', 630, 30, 130, 'right'), ('elder_tree', 'G', 680, 220, 120, 'right'), ('spire', 'D', 605, 440, 100, 'right')]
ALT = {'ground': 'A map of the world: the home woods in the middle, mountains round the north, the old road south to a lake.',
       'deep': 'A cavern with amber crystals and a great pale slime.', 'cave': 'The outcrop with the falls over the mouth of the cave.',
       'house': 'The old house with its garden and smoke from the chimney.', 'road_camp': 'A camp fire beside a broken bridge.',
       'lowmarsh': 'A small village with a windmill and market stalls on the shore.',
       'high_pass': 'Two snowy peaks, a wall of snow between them, a hut and a hot spring.',
       'elder_tree': 'One great tree with a walkway round its trunk.', 'spire': 'A tall tower on an island, with bells and a stair winding round it.'}
MAP_NOTES = ('**Far, not seamless.** Each place opens small (150 m or so: one far shape, one trouble, one find, and one thing for every life) '
             'and widens only when it is full. Each is loaded behind a title card. The dotted line is the river under the hills: a way '
             'home from the marsh.\n'
             '**Getting about.** The first walk anywhere is on foot. After that everyone rides: Tolly\'s barrow, the raft or a lit road, '
             'on one card that counts the days, and home has changed on return. He never swims: ice, a raft, a punt or a wading line.\n'
             '**The map** is a book on the reader, blank until he walks a place or looks far from a look-out. Everyone he meets adds a '
             'mark to it in their own hand.\n'
             '**Build first:** the Deep, one stretch of road, a corner of Lowmarsh. The High Pass and the Elder Wood wait for a later season.')


def part_world(x, y, width):
    b.scope('world')
    y0 = header(x, y, 'The world', 'Seven regions round the old house. North is up.', wrap=width)
    gx, gy = x + 270, y0
    gw, gh, svg = mapart.ground()
    b.image(gx, gy, gw, gh, mapart.encode(svg), 'paper', ALT['ground'], groups=['g0'])
    regions = {r['letter']: r for r in plan['regions']}
    for i, (pic, letter, px, py, pw, side) in enumerate(PLACES):
        w0, h0, svg = mapart.ALL[pic]()
        ph = round(pw * h0 / w0)
        g = ['g%d' % (i + 1)]
        img = b.image(gx + px, gy + py, pw, ph, mapart.encode(svg), 'paper', ALT[pic], groups=g)
        if letter == 'cave':
            label = '**Where he wakes**\nthe cave behind the falls'
        else:
            label = '**%s · %s**\n%s' % (letter, regions[letter]['name'], regions[letter]['direction'])
        cy = gy + py + ph / 2
        th = b.text_h(label, 'body', 240)
        if side == 'left':
            t = b.text(x, round(cy - th / 2), label, wrap=240, align='right', groups=g)
            b.arrow(t, img, 'right', 'left')
        else:
            t = b.text(gx + gw + 30, round(cy - th / 2), label, wrap=240, groups=g)
            b.arrow(t, img, 'left', 'right')
        b.els[-1][1]['groups'] = g
    yy = gy + gh + 50
    b.text(x, yy, MAP_NOTES, wrap=width)
    return yy + b.text_h(MAP_NOTES, 'body', width)


def part_gentle(x, y, width):
    b.scope('gentle')
    y0 = header(x, y, 'The gentle way', 'Every fight has a peaceful answer, so a player who never strikes anything still sees it all.', wrap=width)
    rows = [['The fight', 'The peaceful answer']] + plan['gentle']
    t, th = b.table(x, y0, [('c1', 300), ('c2', width - 300)], rows)
    return y0 + th


# ---------------------------------------------------------------------------------------------------------------------
# Gifts, rules, what to cut
# ---------------------------------------------------------------------------------------------------------------------
def part_gifts(x, y):
    b.scope('gifts')
    y0 = header(x, y, 'What each life gives the others',
                'Read a row across: the second use of what each page opens, with the number of the page. A thing to do or to see, never only a number.', wrap=1950)
    gift = {}
    for l in plan['lives']:
        for i, r in enumerate(l['ranks']):
            gift[(l['id'], r['gift_to'])] = 'page %d: %s' % (i + 1, r['gift_short'])
    rows = [['Gives, to:'] + ['**%s**' % SHORT[l] for l in ORDER]]
    fills = {}
    for ri, a in enumerate(ORDER):
        rows.append(['**%s**' % SHORT[a]] + ['' if a == bb else gift[(a, bb)] for bb in ORDER])
        fills['r%d' % (ri + 2)] = {'c%d' % (ri + 2): '#ece9e1'}
    cols = [('c1', 170)] + [('c%d' % (i + 2), 300) for i in range(6)]
    t, th = b.table(x, y0, cols, rows, fills=fills)
    return y0 + th, 170 + 1800


def part_rules(x, y):
    b.scope('rules')
    y0 = header(x, y, 'The rules it keeps', 'Four are yours. Eight are proposed here.', wrap=1180)
    rows = [['Rule', 'What it means', 'Whose']] + [['**%s**' % r['rule'], r['means'], 'yours' if r['whose'] == 'owner' else 'proposed'] for r in plan['rules']]
    t, th = b.table(x, y0, [('c1', 330), ('c2', 700), ('c3', 150)], rows)
    return y0 + th, 1180


def part_cut(x, y, width):
    b.scope('cut')
    y0 = header(x, y, 'Cut these first', 'The critics found the plan too large. These wait on a later list.', wrap=width)
    t = '\n'.join('- ' + c for c in plan['cut_first'])
    b.text(x, y0, t, wrap=width)
    return y0 + b.text_h(t, 'body', width)


# ---------------------------------------------------------------------------------------------------------------------
# Regions, troubles
# ---------------------------------------------------------------------------------------------------------------------
def part_regions(x, y):
    b.scope('regions')
    y0 = header(x, y, 'The seven regions', 'What each place is, who is there, what it sends back to the house, and its guardian with both answers.')
    rows = [['Region', 'What it is', 'Seen from far', 'People', 'Creatures', 'What it sends home', 'Awakens there', 'What closes the way',
             'Its guardian', 'The fight', 'The peaceful answer']]
    fills = {}
    for i, r in enumerate(plan['regions']):
        if r['status'] == 'built':
            state = 'in the game; chapter one adds to it'
        else:
            state = 'planned: a later season' if r.get('later') else 'planned'
        rows.append(['**%s · %s**, %s (%s)' % (r['letter'], r['name'], r['direction'], state), r['what'], r['landmarks'], r['people'],
                     r['creatures'], r['sends_home'], r['awakens'], r['gate'], '**%s**' % r['guardian'], r['guardian_fight'], r['guardian_peace']])
        if r['status'] != 'planned':
            fills['r%d' % (i + 2)] = {'c1': COLOUR[r['status']]}
    cols = [('c1', 300), ('c2', 520), ('c3', 380), ('c4', 340), ('c5', 360), ('c6', 440), ('c7', 300), ('c8', 300), ('c9', 260), ('c10', 440),
            ('c11', 440)]
    t, th = b.table(x, y0, cols, rows, fills=fills)
    return y0 + th


def part_troubles(x, y):
    b.scope('troubles')
    y0 = header(x, y, 'Five troubles, six answers',
                'Only five things close a road or a floor, and each life has its own answer to each: so no life is locked out, and none is required. All five are met small near home first. No one thing answers more than two. The Wanderer\'s answers are things seen, open from the first day.')
    rows = [['The trouble'] + ['**%s**' % SHORT[l] for l in ORDER]] + [[r[0].replace('\n', ': ')] + r[1:] for r in plan['troubles']]
    cols = [('c1', 330)] + [('c%d' % (i + 2), 620) for i in range(6)]
    t, th = b.table(x, y0, cols, rows)
    return y0 + th


# ---------------------------------------------------------------------------------------------------------------------
# Every path, rank by rank; the two places that grow
# ---------------------------------------------------------------------------------------------------------------------
def lane_text(life):
    return '**%s** · skill: %s\n%s\n**The hours:** %s' % (life['name'], life['skill'], life['pitch'], life['hours'])


def rank_text(r):
    return '**%s**\n**By:** %s\n**Opens:** %s\n**And for the %s:** %s' % (r['name'], r['reached_by'], r['opens'], SHORT[r['gift_to']], r['gift'])


def book_text(life):
    return '**The book he sends her**\n%s' % life['book_sent']


def part_paths(x, y):
    b.scope('paths')
    y0 = header(x, y, 'Every path, page by page',
                'Five pages a life. A page is turned by one deed that fits one picture, with a form at home; what it opens also works in one other life. Any one of the six reaches the ending alone. The hours are claimed, not yet counted: the critics found the fighter and the wanderer thinner than their designs said.',
                wrap=3600)
    LW, RW, BW, FW, G = 430, 560, 400, 330, 64
    heights = []
    for lid in ORDER:
        life = LIVES[lid]
        hs = [block_h(RW, rank_text(r)) for r in life['ranks']] + [block_h(LW, lane_text(life)), block_h(BW, book_text(life))]
        heights.append(max(hs))
    yy = y0
    fx = x + LW + G + 5 * (RW + G) + BW + 110
    tops = []
    for lid, h in zip(ORDER, heights):
        life = LIVES[lid]
        prev = b.block(x, yy, LW, lane_text(life), h=h, color='gray', align='left')
        for i, r in enumerate(life['ranks']):
            cur = b.block(x + LW + G + i * (RW + G), yy, RW, rank_text(r), h=h, color='gray', align='left')
            b.arrow(prev, cur, 'right', 'left')
            prev = cur
        book = b.block(x + LW + G + 5 * (RW + G), yy, BW, book_text(life), h=h, color='gray', align='left')
        b.arrow(prev, book, 'right', 'left')
        tops.append((book, yy + h / 2))
        yy += h + 40
    total = yy - 40 - y0
    b.block(fx, y0, FW, '**The last bell**\nat the top of the Spire, or in his own yard\n\nOne choice, and one book sent.', h=total, color='gray', size='large')
    for book, cy in tops:
        b.arrow(book, [fx, round(cy)], 'right', None)
    return y0 + total


def part_grow(x, y):
    b.scope('grow')
    y0 = header(x, y, 'Two places that grow where you can see it',
                'The house and the village are the two prides anyone can read from across a field.')
    G = 64
    b.text(x, y0, 'The old house: three stages, then room by room in his own order', size='large')
    yy = y0 + 60
    st = plan['house_stages']
    bw = int((W - (len(st) - 1) * G) / len(st))
    texts = ['**%s**\n%s' % (n, d) for n, d, _ in st]
    h = max(block_h(bw, t) for t in texts)
    prev = None
    for i, (t, (_, _, status)) in enumerate(zip(texts, st)):
        cur = b.block(x + i * (bw + G), yy, bw, t, h=h, color=COLOUR[status], align='left')
        if prev and i <= 3:
            b.arrow(prev, cur, 'right', 'left')
        prev = cur
    yy += h + 90
    b.text(x, yy, 'Lowmarsh, raising by raising', size='large')
    b.text(x + 560, yy + 10, 'A raising: three things brought, from any lives; one evening with everyone; a festival. The first and the last are fixed, the middle three in his order.', wrap=2400)
    yy += 60
    rs = plan['raisings']
    texts = ['**%s**\n%s' % (n, d) for n, d in rs]
    h = max(block_h(bw, t) for t in texts)
    prev = None
    for i, t in enumerate(texts):
        cur = b.block(x + i * (bw + G), yy, bw, t, h=h, color='gray', align='left')
        if prev:
            b.arrow(prev, cur, 'right', 'left')
        prev = cur
    return yy + h


# ---------------------------------------------------------------------------------------------------------------------
# Powers, techniques
# ---------------------------------------------------------------------------------------------------------------------
def part_powers(x, y):
    b.scope('powers')
    y0 = header(x, y, 'Powers he unlocks',
                'Each is good for a fight, for the house and for the road. A twin made without magic does the same job in another way.', wrap=1870)
    rows = [['Power', 'From', 'In a fight', 'At home', 'On the road', 'Its twin without magic']] + plan['powers']
    t, th = b.table(x, y0, [('c1', 200), ('c2', 350), ('c3', 330), ('c4', 330), ('c5', 360), ('c6', 300)], rows)
    return y0 + th, 1870


def part_techniques(x, y):
    b.scope('techniques')
    y0 = header(x, y, 'Six techniques', 'All on roll, strike and block. Each buys a beat; none adds harm. The picture stops and names each when first done.', wrap=1500)
    rows = [['Technique', 'What he presses and sees', 'How it is learned']] + plan['techniques']
    t, th = b.table(x, y0, [('c1', 280), ('c2', 800), ('c3', 420)], rows)
    return y0 + th


# ---------------------------------------------------------------------------------------------------------------------
# The story, and the last bell
# ---------------------------------------------------------------------------------------------------------------------
def part_story(x, y):
    b.scope('story')
    y0 = header(x, y, 'The story, in seasons', 'Told with places, pictures and end cards. Nobody speaks more than two short lines.', wrap=2900)
    n = len(plan['story'])
    G = 64
    sw = min(640, int((W - (n - 1) * G) / n))
    texts = []
    for s in plan['story']:
        t = '**%s · %s**\n' % (s['season'], s['title']) + '\n'.join('- ' + bt for bt in s['beats'])
        t += '\n**From her:** %s\n**Revealed:** %s\n**End card:** %s' % (s['arrives'], s['revealed'], s['end_card'])
        texts.append(t)
    h = max(block_h(sw, t) for t in texts)
    prev = None
    for i, (s, t) in enumerate(zip(plan['story'], texts)):
        cur = b.block(x + i * (sw + G), y0, sw, t, h=h, color=COLOUR[s['status']], align='left')
        if prev and i < n - 1:
            b.arrow(prev, cur, 'right', 'left')
        prev = cur
    yy = y0 + h + 110
    e = plan['ending']
    b.text(x, yy, 'The last bell', size='large')
    yy += 64
    book = '**What a book is now**\n' + e['what_a_book_is']
    ow = 500
    opts = ['**%s**\n%s\n**For:** %s\n**Against:** %s' % (o['option'], o['means'], o['for'], o['against']) for o in e['choice']]
    after = '**Tried once before**\n%s\n\n**After**\n%s' % (e['rehearsal'], e['after'])
    hh = max([block_h(560, book), block_h(600, after)] + [block_h(ow, t) for t in opts])
    b.block(x, yy, 560, book, h=hh, color='gray', align='left')
    cx = x + 560 + 110
    b.text(cx, yy - 34, 'The choice (yours to settle: see "For you to decide")')
    for i, t in enumerate(opts):
        b.block(cx + i * (ow + 24), yy, ow, t, h=hh, color='gray', align='left')
    ax = cx + len(opts) * (ow + 24) + 86
    b.block(ax, yy, 600, after, h=hh, color='gray', align='left')
    tx = ax + 600 + 110
    rows = [['The life he led', 'The book he sends back']] + [['**%s**' % SHORT[k['life']], k['book']] for k in e['books']]
    t, th = b.table(tx, yy - 34, [('c1', 200), ('c2', W - (tx - x) - 200)], rows)
    return max(yy + hh, yy - 34 + th)


# ---------------------------------------------------------------------------------------------------------------------
# The Spire
# ---------------------------------------------------------------------------------------------------------------------
def part_spire(x, y):
    b.scope('spire')
    sp = plan['spire']
    y0 = header(x, y, 'The Spire', 'Two ways up: the floors inside for a fighter, the stair outside for everyone else.', wrap=1900)
    TW, FWd, SW = 500, 720, 500
    fx = x + TW + 70
    sx = fx + FWd + 150
    floors = sorted(sp['floors'], key=lambda f: -f['n'])
    ftexts = ['**%d · %s**: %s\n**Rule:** %s\n**Gives:** %s' % (f['n'], f['name'], f['scenery'], f['rule'], f['gives']) for f in floors]
    fh = max(block_h(FWd, t) for t in ftexts)
    top_t = '**The top: the last bell**\n' + sp['top']
    th = block_h(FWd, top_t)
    yy = y0
    b.block(fx, yy, FWd, top_t, h=th, color='gray', align='left')
    yy += th + 16
    ids, ys = {}, {}
    for f, t in zip(floors, ftexts):
        ids[f['n']] = b.block(fx, yy, FWd, t, h=fh, color='gray', align='left')
        ys[f['n']] = yy
        yy += fh + 16
    foh = block_h(FWd, sp['foot'])
    b.block(fx, yy, FWd, sp['foot'], h=foh, color='gray', align='left')
    bottom = yy + foh
    lt = "**What it is**\n%s\n\n**Inside: the fighter's way**\n%s" % (sp['what'], sp['inside'])
    b.text(x, y0, lt, wrap=TW)
    rt = '**Outside: the stair**\n%s' % sp['outside']
    b.text(sx, y0, rt, wrap=SW)
    cursor = y0 + b.text_h(rt, 'body', SW) + 40
    for s in sorted(sp['shrines'], key=lambda s: -s['at']):
        t = '**%s**\nCalms %s' % (s['name'], s['calms'])
        h = block_h(SW, t)
        want = ys[s['at']] + fh / 2 - h / 2
        py = max(cursor, round(want))
        sid = b.block(sx, py, SW, t, h=h, color='gray', align='left')
        b.arrow(sid, ids[s['at']], 'left', 'right')
        cursor = py + h + 24
    return max(bottom, cursor), sx + SW - x


# ---------------------------------------------------------------------------------------------------------------------
# The people
# ---------------------------------------------------------------------------------------------------------------------
def part_people(x, y, width):
    b.scope('people')
    y0 = header(x, y, 'The people',
                "Everyone shares the hero's one body and face, told apart by clothes, hair, colours, what they carry and a voice made in code. Lowmarsh opens with three people, and each raising brings one more. Each has a day post and a dusk post, and one line chosen by his last deed. Costs: S hours, M a day or two, L many days.",
                wrap=width)
    PW, G = 360, 24
    groups = ['At home', 'Lowmarsh', 'On the road', 'The Spire', 'Far away']
    per = {'At home': 6, 'Lowmarsh': 4}
    yy, xx, row_h = y0, x, 0
    for place in groups:
        people = [c for c in plan['cast'] if c['group'] == place]
        texts = ['**%s** · %s\n**Where:** %s\n**Looks:** %s\n**Gives:** %s\n**Story:** %s\n**For:** %s · cost %s' % (
            c['name'], c['role'], c['where'], c['look'], c['gives'], c['story'],
            'every life' if len(c['serves']) == 6 else ', '.join(SHORT[s] for s in c['serves']), c['cost']) for c in people]
        h = max(block_h(PW, t) for t in texts)
        per_row = per.get(place, 2)
        ncols = min(per_row, len(people))
        nrows = -(-len(people) // per_row)
        sw = 48 + ncols * PW + (ncols - 1) * G
        sh = 48 + nrows * h + (nrows - 1) * G
        if xx > x and xx + sw > x + width:
            xx = x
            yy += row_h + 90
            row_h = 0
        b.section(xx, yy, sw, sh, place)
        for i, (c, t) in enumerate(zip(people, texts)):
            b.block(xx + 24 + (i % per_row) * (PW + G), yy + 24 + (i // per_row) * (h + G), PW, t, h=h, color=COLOUR[c['status']], align='left')
        row_h = max(row_h, sh)
        xx += sw + 34
    return yy + row_h


# ---------------------------------------------------------------------------------------------------------------------
# The order to build it in
# ---------------------------------------------------------------------------------------------------------------------
def part_build(x, y):
    b.scope('build')
    y0 = header(x, y, 'The order to build it in',
                'Before any of it: the checks on this plan (walk each life alone; count the kinds of act in each hour). Each step can be played and judged in one sitting, and gives something to at least three lives. Two pilots come before most of it: a second person measured on a phone, and a second place loading.',
                wrap=3600)
    BW, G = 520, 64
    texts = ['**Now · Chapter one**\n**Play:** the cave, the river, the house and the animals: four spirits, gloom nights, the Great Slime, Old Tusk.\n**For:** the base every later step stands on.\n**Who:** another session is building it.']
    for s in plan['build_order']:
        texts.append('**%d · %s** (%s)\n**Play:** %s\n**For:** %s\n**Needs:** %s' % (s['n'], s['name'], s['cost'], s['playable'], s['gives'], s['needs']))
    h = max(block_h(BW, t) for t in texts)
    per_row = 6
    prev = None
    yy = y0
    for i, t in enumerate(texts):
        col, row = i % per_row, i // per_row
        cur = b.block(x + col * (BW + G), y0 + row * (h + 90), BW, t, h=h, color='blue' if i == 0 else 'gray', align='left')
        if prev and col > 0:
            b.arrow(prev, cur, 'right', 'left')
        prev = cur
        yy = y0 + row * (h + 90) + h
    return yy


# ---------------------------------------------------------------------------------------------------------------------
# For you to decide; what the game still lacks
# ---------------------------------------------------------------------------------------------------------------------
def part_decide(x, y):
    b.scope('decide')
    y0 = header(x, y, 'For you to decide', 'The board proposes an answer to each. Write yours on the line, and the plan changes to fit. Chapter one is being built on 4, 11, 12 and 14 now; 1 opens the far world.', wrap=2700)
    QW, OW, G = 620, 430, 24
    yy = y0
    ax = x + QW + G + 3 * (OW + G) + 60
    b.text(ax, yy - 50, 'Your answers', size='large', groups=['q1'])
    for i, d in enumerate(plan['decisions']):
        q = '**Decide %d: %s**\nThe board proposes: %s' % (i + 1, d['question'], d['recommend'])
        opts = ['**%s**\n**For:** %s\n**Against:** %s' % (o['option'], o['for'], o['against']) for o in d['options']]
        h = max([block_h(QW, q)] + [block_h(OW, t) for t in opts] + [96])
        b.block(x, yy, QW, q, h=h, color='orange', align='left')
        for j, t in enumerate(opts):
            b.block(x + QW + G + j * (OW + G), yy, OW, t, h=h, color='gray', align='left')
        line = '%d. %s' % (i + 1, d['question'])
        b.text(ax, yy + 4, line, wrap=640, groups=['q1'])
        b.text(ax, yy + 4 + b.text_h(line, 'body', 640) + 12, '', wrap=640, groups=['q1'], placeholder='Your answer')
        yy += h + 28
    return yy - 28, ax + 640 - x


def part_missing(x, y):
    b.scope('missing')
    y0 = header(x, y, 'What the game still lacks', 'Systems the plan needs and the code does not have. Costs: S hours, M a day or two, L many days.', wrap=1700)
    rows = [['System', 'Why the plan needs it', 'Cost', 'Needs first']] + plan['missing']
    t, th = b.table(x, y0, [('c1', 420), ('c2', 500), ('c3', 120), ('c4', 600)], rows)
    return y0 + th


# ---------------------------------------------------------------------------------------------------------------------
# An anime you control: the promise of an isekai, and the first ten minutes
# ---------------------------------------------------------------------------------------------------------------------
def part_isekai(x, y):
    b.scope('isekai')
    k = plan['isekai']
    y0 = header(x, y, 'An anime you control', k['sub'], wrap=3600)
    pill = '**What must stay true**\n' + '\n'.join('- ' + t for t in k['pillars'])
    b.text(x, y0, pill, wrap=2200)
    b.text(x + 2400, y0, '**Left out on purpose**\n' + k['leave_out'].replace('Left out on purpose: ', ''), wrap=1800)
    yy = y0 + max(b.text_h(pill, 'body', 2200), b.text_h(k['leave_out'], 'body', 1800) + 30) + 70
    G = 64

    def strip(title, texts, yy):
        b.text(x, yy, title, size='large')
        yy += 60
        n = len(texts)
        bw = int((W - (n - 1) * G) / n)
        h = max(block_h(bw, t) for t in texts)
        prev = None
        for i, t in enumerate(texts):
            cur = b.block(x + i * (bw + G), yy, bw, t, h=h, color='gray', align='left')
            if prev:
                b.arrow(prev, cur, 'right', 'left')
            prev = cur
        return yy + h + 90

    yy = strip('One day of play is one episode', ['**%s**\n%s' % (n, t) for n, t in k['episode']], yy)
    yy = strip('The first ten minutes, as a first episode (for the session building chapter one to take or leave)',
               ['**%d**\n%s' % (i + 1, t) for i, t in enumerate(k['first_ten'])], yy)
    b.text(x, yy, 'What an isekai promises, and how he gets it here', size='large')
    yy += 60
    rows = [['The promise', 'How he gets it here', 'Learned from', 'In the plan before', 'Cost']]
    rows += [['**%s**: %s' % (r['title'], r['promise']), r['how'], r['seen_in'], r['state'], r['cost']] for r in k['items']]
    t, th = b.table(x, yy, [('c1', 720), ('c2', 2100), ('c3', 760), ('c4', 330), ('c5', 110)], rows)
    return yy + th


# ---------------------------------------------------------------------------------------------------------------------
# One system, squeezed: four ideas, the table of pairs, what was merged, what clashed
# ---------------------------------------------------------------------------------------------------------------------
def part_core(x, y):
    b.scope('core')
    k = plan['core']
    y0 = header(x, y, 'One system, squeezed', k['sub'], wrap=3800)
    G = 64
    n = len(k['four'])
    bw = int((W - (n - 1) * G) / n)
    texts = ['**%s**\n%s' % (a, t) for a, t in k['four']]
    h = max(block_h(bw, t, 'body') for t in texts)
    for i, t in enumerate(texts):
        b.block(x + i * (bw + G), y0, bw, t, h=h, color='gray', align='left')
    yy = y0 + h + 90
    # the elements, and their meetings
    b.text(x, yy, 'Where each element shows', size='large')
    rows = [['', 'Its spirit and spell', 'Where it is large', 'Fixed at home for good', 'Carried by a plant']] + k['signs']
    t1, h1 = b.table(x, yy + 60, [('c1', 300), ('c2', 300), ('c3', 520), ('c4', 480), ('c5', 500)], rows)
    mx = x + 2100 + 170
    b.text(mx, yy, 'The one table of pairs', size='large')
    rows = [['', 'Fire', 'Water', 'Wind', 'Stone']] + k['meetings']
    fills = {'r%d' % (r + 2): {'c%d' % (c + 2): '#ece9e1' for c in range(r)} for r in range(1, 4)}
    t2, h2 = b.table(mx, yy + 60, [('c1', 170), ('c2', 380), ('c3', 560), ('c4', 560), ('c5', 560)], rows, fills=fills)
    b.text(mx, yy + 60 + h2 + 30, k['meetings_note'], wrap=2230)
    yy += 60 + max(h1, h2 + 30 + b.text_h(k['meetings_note'], 'body', 2230)) + 90
    # books, and the budget
    b.text(x, yy, 'What a book, a friend and a place are', size='large')
    rows = [['', 'How it grows', 'What that gives']] + k['books']
    t3, h3 = b.table(x, yy + 60, [('c1', 420), ('c2', 1100), ('c3', 720)], rows)
    bx = x + 2240 + 170
    bud = '**A budget against being overwhelmed**\n' + '\n'.join('- ' + t for t in k['budget']) + '\n\n' + k['holds']
    b.text(bx, yy, bud, wrap=2150)
    yy += max(60 + h3, b.text_h(bud, 'body', 2150)) + 90
    # merged, and clashes
    b.text(x, yy, 'What was merged', size='large')
    rows = [['The plan had', 'It now has']] + k['merged']
    t4, h4 = b.table(x, yy + 60, [('c1', 1180), ('c2', 1000)], rows)
    cx = x + 2180 + 170
    b.text(cx, yy, 'What clashed, and what the plan now says', size='large')
    rows = [['Two things that could not both hold', 'What the plan now says']] + k['clashes']
    t5, h5 = b.table(cx, yy + 60, [('c1', 1050), ('c2', 1180)], rows)
    yy += 60 + max(h4, h5) + 50
    b.text(x, yy, k['left'], wrap=W)
    return yy + b.text_h(k['left'], 'body', W)


# ---------------------------------------------------------------------------------------------------------------------
# What the best games of this kind teach, and what changed in the plan after the comparison
# ---------------------------------------------------------------------------------------------------------------------
def part_learned(x, y):
    b.scope('learned')
    k = plan['learned']
    y0 = header(x, y, 'What good games of this kind teach us', k['sub'], wrap=3600)
    rows = [['The game', 'Made by', 'What it does best', 'In our plan before', 'What we take', 'What we leave']]
    rows += [['**%s**' % r['game'], r['made_by'], r['best'], r['state'], r['take'], r['leave']] for r in k['games']]
    t, th = b.table(x, y0, [('c1', 380), ('c2', 420), ('c3', 1000), ('c4', 280), ('c5', 1250), ('c6', 1050)], rows)
    return y0 + th


def part_changed(x, y):
    b.scope('changed')
    k = plan['changed']
    y0 = header(x, y, 'What changed in the plan after the comparison', k['sub'], wrap=3600)
    if k.get('ranked'):
        b.text(x, y0, k['ranked'], size='large', wrap=3600)
        y0 += b.text_h(k['ranked'], 'large', 3600) + 50
    rows = [['The change', 'What the plan now says', 'Learned from', 'Where it stands on this board', 'Cost']]
    rows += [['**%s**' % r['title'], r['change'], r['from'], r['where'], r['cost']] for r in k['rows']]
    t, th = b.table(x, y0, [('c1', 520), ('c2', 2100), ('c3', 760), ('c4', 760), ('c5', 110)], rows)
    return y0 + th


# ---------------------------------------------------------------------------------------------------------------------
# Put it together
# ---------------------------------------------------------------------------------------------------------------------
if plan.get('isekai'):
    y = part_isekai(0, y) + GAP
if plan.get('core'):
    y = part_core(0, y) + GAP

ya, wa = part_lives(0, y)
xb = wa + 170
yb = part_world(xb, y, W - xb)
yb = part_gentle(xb, yb + GAP, W - xb)
y = max(ya, yb) + GAP

yg, wg = part_gifts(0, y)
yr, wr = part_rules(wg + 170, y)
yc = part_cut(wg + 170 + wr + 170, y, W - (wg + 170 + wr + 170))
y = max(yg, yr, yc) + GAP

y = part_regions(0, y) + GAP
y = part_troubles(0, y) + GAP
y = part_paths(0, y) + GAP
y = part_grow(0, y) + GAP

yp, wp = part_powers(0, y)
yt = part_techniques(wp + 170, y)
y = max(yp, yt) + GAP

y = part_story(0, y) + GAP

ys_, ws = part_spire(0, y)
ypp = part_people(ws + 170, y, W - ws - 170)
y = max(ys_, ypp) + GAP

y = part_build(0, y) + GAP

yd, wd = part_decide(0, y)
ym = part_missing(wd + 170, y)
y = max(yd, ym)

if plan.get('learned'):
    y = part_learned(0, y + GAP)
if plan.get('changed'):
    y = part_changed(0, y + GAP)

problems = b.check()
order = b.write(os.path.join(WORK, 'out'), 'The Spire game plan')
json.dump(b.ids, open(IDS, 'w'), indent=0, sort_keys=True)
b.preview(os.path.join(WORK, 'out', 'preview.svg'), 0.3)
x0, y0, x1, y1 = b.extent()
print('%d elements, board %d x %d' % (len(order), x1 - x0, y1 - y0))
for p in problems[:60]:
    print('  !', p)
print(len(problems), 'problems')
