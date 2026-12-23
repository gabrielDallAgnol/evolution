"""
The world map of the plan, as cut-paper pictures for the whiteboard: one ground with its roads, and one small picture
for each place that stands on it. Colours are written with '#' here and turned into the board's form at the end.
"""
import math
import re
import xml.dom.minidom

HEAD = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 %d %d' fill='none' stroke='none' stroke-linecap='round' stroke-linejoin='round'>"


def peak(cx, by, w, h, dark='#7f8fb0', light='#aebbd4', snow=True):
    out = "<polygon points='%d,%d %d,%d %d,%d' fill='%s'/>" % (cx - w / 2, by, cx, by - h, cx + w * 0.12, by, dark)
    out += "<polygon points='%d,%d %d,%d %d,%d' fill='%s'/>" % (cx, by - h, cx + w / 2, by, cx + w * 0.12, by, light)
    if snow:
        s = h * 0.36
        k = w / 2 * (s / h)
        out += "<polygon points='%d,%d %d,%d %d,%d %d,%d %d,%d %d,%d' fill='#ffffff'/>" % (
            cx, by - h, cx + k, by - h + s, cx + k * 0.45, by - h + s * 0.78, cx + k * 0.05, by - h + s * 1.08,
            cx - k * 0.5, by - h + s * 0.74, cx - k, by - h + s)
    return out


def ground():
    w, h = 900, 720
    s = HEAD % (w, h)
    s += ("<desc>A map seen from above with north at the top: the old house in the middle of the home woods, the outcrop with the "
          "falls and the cave to its north-west, the pool, the stream running south, the deep wood, the gorge, the open downs, "
          "the marsh, the lake, the village shore, the island of the Spire, the causeway, the ring of mountains from west through "
          "north to east, the snow pass in the north-east, the elder wood in the east, the lost track, the pass road, the old road, "
          "the hidden river under the hills, reeds, and a compass.</desc>")
    # land
    s += "<g id='land'>"
    s += "<path d='M44 130 C150 24 420 -8 640 30 C826 62 902 204 880 400 C868 566 800 700 600 712 C400 724 160 700 70 580 C-12 470 -12 240 44 130 Z' fill='#efe3ae'/>"
    s += "<path d='M130 300 C210 250 300 260 360 330 C420 400 600 380 700 440 C770 486 740 560 600 574 C420 592 230 596 150 520 C96 470 84 350 130 300 Z' fill='#d7de8f'/>"
    s += "<path d='M168 430 C240 404 330 420 372 470 C410 520 380 566 300 570 C226 574 160 540 150 492 C144 462 150 442 168 430 Z' fill='#c3d47a'/>"
    s += "</g>"
    # mountains
    s += "<g id='mountains'>"
    s += "<path d='M44 372 C24 250 110 110 260 60 C400 16 600 14 720 70 C820 120 880 220 872 330 C840 250 790 180 700 150 C600 96 420 96 300 130 C170 170 96 262 90 372 Z' fill='#cdd6e6'/>"
    cx0, cy0, rx, ry = 450, 400, 392, 318
    peaks = [(196, 84, 70), (210, 96, 92), (224, 88, 78), (238, 104, 104), (252, 92, 84), (266, 110, 112), (280, 96, 90),
             (293, 108, 100), (318, 100, 96), (332, 90, 80), (345, 84, 66)]
    for deg, pw, ph in peaks:
        a = math.radians(deg)
        s += peak(cx0 + rx * math.cos(a), cy0 + ry * math.sin(a) + 26, pw, ph)
    s += "</g>"
    # woods
    s += "<g id='woods'>"
    s += "<path d='M262 204 C338 150 520 158 582 240 C622 300 600 382 520 410 C420 442 300 420 250 350 C208 290 214 238 262 204 Z' fill='#86b86b'/>"
    s += "<path d='M300 232 C360 196 480 204 530 262 C560 310 530 364 470 378 C400 394 320 374 292 322 C272 284 276 250 300 232 Z' fill='#6fa85d'/>"
    s += "<path d='M332 384 C400 360 500 380 512 440 C518 492 452 522 380 506 C320 492 300 422 332 384 Z' fill='#4f9156'/>"
    s += "<path d='M610 222 C690 190 800 222 822 300 C836 372 770 422 690 402 C620 384 580 300 610 222 Z' fill='#3f7d4e'/>"
    s += "<path d='M650 250 C710 232 780 256 790 308 C796 354 750 384 700 370 C650 356 628 290 650 250 Z' fill='#2f6a44'/>"
    for x, y, r in [(300, 270, 9), (352, 250, 8), (480, 236, 9), (520, 330, 8), (330, 350, 9), (470, 366, 8), (380, 430, 9),
                    (460, 452, 8), (420, 486, 7), (680, 280, 10), (740, 300, 11), (712, 344, 9), (770, 340, 8), (664, 330, 8)]:
        s += "<circle cx='%d' cy='%d' r='%d' fill='#2f6a44' fill-opacity='.55'/>" % (x, y, r)
    s += "</g>"
    # water
    s += "<g id='water'>"
    s += "<path d='M292 604 C372 552 560 540 720 560 C842 576 892 640 852 700 C800 728 420 728 330 700 C276 680 262 632 292 604 Z' fill='#86cdb6'/>"
    s += "<path d='M380 622 C460 582 640 576 760 600 C842 620 850 680 780 700 C640 720 460 714 400 690 C360 670 350 640 380 622 Z' fill='#4aa3d8'/>"
    s += "<path d='M480 642 C560 612 700 616 760 646 C790 666 760 690 690 695 C600 700 500 695 470 676 C455 662 460 650 480 642 Z' fill='#2f7fc0'/>"
    s += "<path d='M332 216 C352 250 342 280 378 300 C410 330 380 372 392 410 C404 450 448 468 436 510 C426 548 396 566 402 606' stroke='#4aa3d8' stroke-width='8'/>"
    s += "<ellipse cx='380' cy='302' rx='17' ry='11' fill='#4aa3d8'/>"
    for x, y in [(322, 640), (340, 668), (372, 700), (840, 640), (822, 610), (300, 660)]:
        s += "<path d='M%d %d l-3 -16 l5 12 l3 -18 l2 18 l5 -12 l-3 16 Z' fill='#3f8f7a'/>" % (x, y)
    s += "</g>"
    # roads
    s += "<g id='roads'>"
    s += "<path d='M430 322 C420 360 398 392 410 430 C420 470 452 492 430 532 C414 566 388 586 372 606' stroke='#ffffff' stroke-width='5' stroke-dasharray='14 10'/>"
    s += "<path d='M408 618 C470 612 560 606 628 602' stroke='#ffffff' stroke-width='5' stroke-dasharray='14 10'/>"
    s += "<path d='M452 286 C520 250 600 200 640 150 C660 126 674 110 686 98' stroke='#ffffff' stroke-width='5' stroke-dasharray='14 10'/>"
    s += "<path d='M462 302 C520 300 600 306 686 312' stroke='#ffffff' stroke-width='5' stroke-dasharray='14 10'/>"
    s += "<path d='M414 290 C392 266 362 242 338 224' stroke='#ffffff' stroke-width='5' stroke-dasharray='14 10'/>"
    s += "<path d='M250 170 C196 250 176 380 210 480 C232 546 270 600 318 636' stroke='#ffffff' stroke-width='3' stroke-dasharray='2 9'/>"
    s += "</g>"
    # compass
    s += "<g id='compass'><circle cx='838' cy='70' r='30' fill='#ffffff'/><circle cx='838' cy='70' r='24' fill='#f3ead0'/>"
    s += "<polygon points='838,48 846,72 838,66 830,72' fill='#c0392b'/><polygon points='838,92 830,70 838,76 846,70' fill='#5d5a7a'/>"
    s += "<text x='838' y='40' font-size='15' text-anchor='middle' fill='#5d5a7a'>N</text></g>"
    s += "</svg>"
    return w, h, s


def house():
    w, h = 130, 110
    s = HEAD % (w, h)
    s += "<desc>The old house in its yard seen from the south-east: log walls, a mended roof, a chimney with smoke, a lit window, the door, a garden bed with rows, a fence, a lantern and a path of stones.</desc>"
    s += "<g id='yard'><ellipse cx='66' cy='84' rx='62' ry='22' fill='#cfd98a'/><path d='M60 92 l10 -4 l8 6 l-12 4 Z' fill='#d8d2c2'/><path d='M78 100 l9 -3 l7 5 l-10 3 Z' fill='#d8d2c2'/></g>"
    s += "<g id='garden'><path d='M90 74 l30 -8 l6 12 l-30 8 Z' fill='#6b4a34'/><circle cx='100' cy='74' r='3' fill='#6fa85d'/><circle cx='108' cy='72' r='3' fill='#6fa85d'/><circle cx='116' cy='70' r='3' fill='#f2a33a'/><circle cx='104' cy='80' r='3' fill='#6fa85d'/><circle cx='112' cy='78' r='3' fill='#e4572e'/></g>"
    s += "<g id='house'><polygon points='22,86 22,52 62,44 62,80' fill='#b9774d'/><polygon points='62,80 62,44 86,52 86,84' fill='#d69a6a'/>"
    s += "<polygon points='16,54 44,26 68,40 62,46' fill='#8c4a3b'/><polygon points='44,26 92,50 86,56 62,46 68,40' fill='#a85a45'/>"
    s += "<polygon points='66,22 76,24 76,40 66,36' fill='#7a6a5e'/><polygon points='34,84 34,62 46,60 46,82' fill='#5b3a29'/>"
    s += "<polygon points='68,60 80,63 80,74 68,71' fill='#ffd76a'/></g>"
    s += "<g id='smoke'><circle cx='72' cy='16' r='6' fill='#ffffff' fill-opacity='.85'/><circle cx='80' cy='8' r='5' fill='#ffffff' fill-opacity='.7'/><circle cx='90' cy='4' r='4' fill='#ffffff' fill-opacity='.55'/></g>"
    s += "<g id='fence'><rect x='4' y='80' width='3' height='14' fill='#8a6243'/><rect x='14' y='86' width='3' height='14' fill='#8a6243'/><polygon points='4,84 17,90 17,93 4,87' fill='#a67c52'/><circle cx='52' cy='96' r='4' fill='#ffd76a'/><rect x='51' y='98' width='2' height='8' fill='#5b3a29'/></g>"
    s += "</svg>"
    return w, h, s


def cave():
    w, h = 130, 110
    s = HEAD % (w, h)
    s += "<desc>The outcrop from the south: grey rock in two tones, the dark mouth of the cave, the falls coming down over it, the pool below with spray, a small ember glowing inside, moss and a fern.</desc>"
    s += "<g id='rock'><polygon points='10,92 22,40 52,16 84,20 116,48 124,92' fill='#8a8f99'/><polygon points='52,16 84,20 116,48 124,92 86,92 70,44' fill='#a9afb9'/><polygon points='22,40 52,16 58,30 34,50' fill='#bcc2cc'/></g>"
    s += "<g id='mouth'><path d='M44 92 C42 64 54 48 68 48 C82 48 92 64 90 92 Z' fill='#2b2f3a'/><circle cx='64' cy='80' r='5' fill='#ff8c42'/><circle cx='64' cy='80' r='2.4' fill='#ffd76a'/></g>"
    s += "<g id='falls'><polygon points='56,22 80,24 86,92 50,92' fill='#bfe6ff' fill-opacity='.82'/><polygon points='62,24 68,24 70,92 60,92' fill='#ffffff' fill-opacity='.8'/></g>"
    s += "<g id='pool'><ellipse cx='68' cy='96' rx='40' ry='10' fill='#4aa3d8'/><circle cx='52' cy='92' r='3' fill='#ffffff'/><circle cx='84' cy='93' r='3.5' fill='#ffffff'/><circle cx='68' cy='90' r='2.5' fill='#ffffff'/></g>"
    s += "<g id='moss'><path d='M18 60 C26 54 34 56 38 62 C30 66 22 66 18 60 Z' fill='#6fa85d'/><path d='M100 50 C108 48 114 52 114 58 C106 60 100 56 100 50 Z' fill='#6fa85d'/><path d='M112 92 l-4 -14 l6 10 l2 -14 l3 14 l6 -8 l-5 12 Z' fill='#3f7d4e'/></g>"
    s += "</svg>"
    return w, h, s


def deep():
    w, h = 120, 100
    s = HEAD % (w, h)
    s += "<desc>A cavern under the hills: a dark floor, amber crystals standing in clusters, purple roots hanging, a great pale slime with a shining stone inside it, and a thread of water.</desc>"
    s += "<g id='floor'><ellipse cx='60' cy='70' rx='56' ry='26' fill='#3a3350'/><path d='M14 74 C40 66 70 86 106 72 L104 78 C72 92 40 74 16 80 Z' fill='#4aa3d8'/></g>"
    s += "<g id='roots'><path d='M20 8 C24 30 16 40 22 56 L26 56 C22 40 30 30 26 8 Z' fill='#7b4fa3'/><path d='M96 6 C92 26 100 36 94 50 L98 50 C104 36 98 26 102 6 Z' fill='#7b4fa3'/><path d='M58 2 C60 16 54 22 58 32 L62 32 C60 22 66 16 64 2 Z' fill='#9a6cc4'/></g>"
    s += "<g id='crystals'><polygon points='22,78 28,44 36,78' fill='#ffb347'/><polygon points='28,44 36,78 30,78' fill='#ffd89a'/><polygon points='34,80 42,56 48,80' fill='#f29f3a'/><polygon points='90,76 98,40 106,76' fill='#ffb347'/><polygon points='98,40 106,76 100,76' fill='#ffd89a'/><polygon points='80,80 86,58 92,80' fill='#f29f3a'/></g>"
    s += "<g id='slime'><path d='M40 82 C36 58 48 44 62 44 C76 44 88 58 84 82 C76 90 48 90 40 82 Z' fill='#8fdcec' fill-opacity='.85'/><path d='M48 62 C50 54 56 50 62 50 C56 54 52 58 50 64 Z' fill='#ffffff' fill-opacity='.8'/><polygon points='62,58 70,68 62,80 54,68' fill='#fff3b0'/><polygon points='62,58 70,68 62,70' fill='#ffd76a'/><circle cx='54' cy='72' r='2' fill='#2b2f3a'/><circle cx='70' cy='72' r='2' fill='#2b2f3a'/></g>"
    s += "</svg>"
    return w, h, s


def high_pass():
    w, h = 140, 110
    s = HEAD % (w, h)
    s += "<desc>The high pass seen from the road: two peaks with snow, a wall of snow closing the gap between them, a small hut with a warm window, a hot spring with steam, a signpost and tracks in the snow.</desc>"
    s += "<g id='peaks'>" + peak(40, 96, 84, 86, '#7f8fb0', '#aebbd4') + peak(104, 96, 80, 78, '#7f8fb0', '#aebbd4') + "</g>"
    s += "<g id='snow-gate'><path d='M52 96 C54 70 64 60 72 60 C82 60 90 72 92 96 Z' fill='#ffffff'/><path d='M60 96 C62 78 68 70 72 70 C70 80 68 88 68 96 Z' fill='#dfe8f5'/></g>"
    s += "<g id='hut'><polygon points='96,98 96,82 112,78 112,96' fill='#b9774d'/><polygon points='112,96 112,78 124,82 124,98' fill='#d69a6a'/><polygon points='92,82 106,68 128,80 124,84 112,78' fill='#8c4a3b'/><polygon points='115,86 121,88 121,94 115,92' fill='#ffd76a'/></g>"
    s += "<g id='spring'><ellipse cx='30' cy='100' rx='22' ry='7' fill='#bfe6ff'/><circle cx='24' cy='88' r='5' fill='#ffffff' fill-opacity='.8'/><circle cx='34' cy='80' r='4' fill='#ffffff' fill-opacity='.65'/><circle cx='28' cy='72' r='3' fill='#ffffff' fill-opacity='.5'/></g>"
    s += "<g id='sign'><rect x='70' y='92' width='3' height='14' fill='#5b3a29'/><polygon points='64,90 82,90 86,94 82,98 64,98' fill='#e9d9a6'/></g>"
    s += "</svg>"
    return w, h, s


def elder_tree():
    w, h = 130, 140
    s = HEAD % (w, h)
    s += "<desc>One great old tree standing over the wood: a thick trunk with roots, crowns of leaves in four greens, a walkway of planks round the trunk with a ladder, a lantern, small trees at its foot and leaves on the wind.</desc>"
    s += "<g id='small-trees'><ellipse cx='20' cy='118' rx='16' ry='14' fill='#3f7d4e'/><ellipse cx='110' cy='120' rx='16' ry='13' fill='#3f7d4e'/><ellipse cx='36' cy='126' rx='12' ry='10' fill='#4f9156'/></g>"
    s += "<g id='trunk'><polygon points='52,134 56,70 74,70 80,134' fill='#6b4a34'/><polygon points='66,70 74,70 80,134 68,134' fill='#8a6243'/><path d='M52 134 C44 132 40 136 34 138 L56 138 Z' fill='#6b4a34'/><path d='M80 134 C88 132 92 136 98 138 L76 138 Z' fill='#8a6243'/></g>"
    s += "<g id='crown'><ellipse cx='64' cy='48' rx='56' ry='40' fill='#2f6a44'/><ellipse cx='42' cy='42' rx='30' ry='24' fill='#3f7d4e'/><ellipse cx='86' cy='38' rx='30' ry='24' fill='#4f9156'/><ellipse cx='62' cy='26' rx='28' ry='20' fill='#6fa85d'/><ellipse cx='74' cy='20' rx='14' ry='9' fill='#9fd07f'/></g>"
    s += "<g id='walkway'><polygon points='40,92 92,92 96,98 36,98' fill='#e9d9a6'/><rect x='84' y='98' width='3' height='36' fill='#c9b37a'/><rect x='92' y='98' width='3' height='36' fill='#c9b37a'/><rect x='84' y='106' width='11' height='2' fill='#c9b37a'/><rect x='84' y='116' width='11' height='2' fill='#c9b37a'/><rect x='84' y='126' width='11' height='2' fill='#c9b37a'/><circle cx='44' cy='88' r='4' fill='#ffd76a'/></g>"
    s += "<g id='leaves'><path d='M108 62 c6 -4 10 0 8 6 c-4 2 -8 0 -8 -6 Z' fill='#c7e59a'/><path d='M118 78 c5 -3 9 0 7 5 c-3 2 -7 0 -7 -5 Z' fill='#c7e59a'/><path d='M10 70 c5 -3 9 0 7 5 c-3 2 -7 0 -7 -5 Z' fill='#c7e59a'/></g>"
    s += "</svg>"
    return w, h, s


def road_camp():
    w, h = 130, 100
    s = HEAD % (w, h)
    s += "<desc>A night camp on the old road beside the gorge: a broken plank bridge over the stream, a fire of crossed logs with flame, a lean-to shelter, a bedroll, a cart wheel and a signpost.</desc>"
    s += "<g id='gorge'><path d='M0 70 C30 58 60 78 130 62 L130 78 C70 92 34 72 0 86 Z' fill='#4aa3d8'/><polygon points='0,58 36,52 40,60 0,70' fill='#a9afb9'/><polygon points='92,52 130,48 130,62 96,60' fill='#a9afb9'/></g>"
    s += "<g id='bridge'><polygon points='30,48 52,50 50,56 30,54' fill='#8a6243'/><polygon points='82,50 100,46 100,52 84,56' fill='#8a6243'/><rect x='30' y='38' width='3' height='14' fill='#6b4a34'/><rect x='97' y='36' width='3' height='14' fill='#6b4a34'/><polygon points='56,54 62,58 60,62 54,58' fill='#a67c52'/></g>"
    s += "<g id='shelter'><polygon points='6,44 30,20 40,44' fill='#e9d9a6'/><polygon points='30,20 40,44 34,44' fill='#c9b37a'/><polygon points='10,44 26,42 28,46 12,48' fill='#c0392b'/></g>"
    s += "<g id='fire'><polygon points='50,40 68,34 70,38 52,44' fill='#6b4a34'/><polygon points='52,34 70,40 68,44 50,38' fill='#8a6243'/><path d='M60 36 C54 28 58 22 60 14 C64 22 68 26 62 36 Z' fill='#ff8c42'/><path d='M60 36 C58 30 60 26 61 22 C63 28 64 30 62 36 Z' fill='#ffd76a'/></g>"
    s += "<g id='sign'><rect x='112' y='22' width='3' height='24' fill='#5b3a29'/><polygon points='100,20 118,20 122,25 118,30 100,30' fill='#e9d9a6'/><circle cx='84' cy='38' r='7' fill='#6b4a34'/><circle cx='84' cy='38' r='4' fill='#e9d9a6'/></g>"
    s += "</svg>"
    return w, h, s


def lowmarsh():
    w, h = 170, 110
    s = HEAD % (w, h)
    s += "<desc>The village on the marsh shore: five small houses with coloured roofs, a windmill, two market stalls with striped awnings, a well, a jetty with a boat, reeds, smoke and a lantern post.</desc>"
    s += "<g id='shore'><ellipse cx='84' cy='86' rx='82' ry='22' fill='#d7de8f'/><path d='M110 96 C130 90 150 92 170 86 L170 110 L96 110 Z' fill='#4aa3d8'/></g>"
    s += "<g id='mill'><polygon points='20,80 24,44 36,44 40,80' fill='#e9d9a6'/><polygon points='22,44 30,34 38,44' fill='#8c4a3b'/><polygon points='30,40 34,12 36,13 32,41' fill='#ffffff'/><polygon points='30,40 58,44 58,46 30,42' fill='#ffffff'/><polygon points='30,40 26,68 24,67 28,39' fill='#ffffff'/><polygon points='30,40 2,36 2,34 30,38' fill='#ffffff'/></g>"
    houses = [(48, 78, '#a85a45'), (72, 70, '#d98e4a'), (94, 80, '#8c4a3b'), (118, 68, '#4f9156'), (60, 92, '#d98e4a')]
    s += "<g id='houses'>"
    for x, y, c in houses:
        s += "<polygon points='%d,%d %d,%d %d,%d %d,%d' fill='#f0e2c0'/>" % (x, y, x, y - 12, x + 16, y - 12, x + 16, y)
        s += "<polygon points='%d,%d %d,%d %d,%d' fill='%s'/>" % (x - 3, y - 12, x + 8, y - 22, x + 19, y - 12, c)
        s += "<rect x='%d' y='%d' width='4' height='7' fill='#5b3a29'/>" % (x + 6, y - 7)
    s += "</g>"
    s += "<g id='market'><polygon points='84,96 106,96 104,88 86,88' fill='#f25f5c'/><polygon points='90,96 94,96 93,88 90,88' fill='#ffffff'/><polygon points='98,96 102,96 100,88 97,88' fill='#ffffff'/><rect x='86' y='96' width='2' height='8' fill='#5b3a29'/><rect x='102' y='96' width='2' height='8' fill='#5b3a29'/><circle cx='74' cy='98' r='5' fill='#a9afb9'/><circle cx='74' cy='98' r='3' fill='#4aa3d8'/></g>"
    s += "<g id='jetty'><polygon points='124,92 150,98 148,102 122,96' fill='#8a6243'/><path d='M150 104 C156 108 164 108 168 102 L152 100 Z' fill='#c0392b'/><path d='M136 86 l-2 -12 l4 9 l2 -13 l2 13 l4 -9 l-2 12 Z' fill='#3f8f7a'/></g>"
    s += "</svg>"
    return w, h, s


def spire():
    w, h = 110, 210
    s = HEAD % (w, h)
    s += "<desc>The Spire standing on its island in the lake: a tall tapering tower in two tones, bell openings with yellow bells on several floors, a pale stair winding round the outside with small shrines, a light at the top, the island, the end of the causeway and ripples.</desc>"
    s += "<g id='island'><ellipse cx='56' cy='192' rx='50' ry='14' fill='#86cdb6'/><ellipse cx='56' cy='188' rx='34' ry='9' fill='#d7de8f'/><path d='M4 200 C12 196 20 204 28 200 L28 204 C20 208 12 200 4 204 Z' fill='#ffffff' fill-opacity='.8'/><path d='M84 204 C92 200 98 208 106 204 L106 208 C98 212 92 204 84 208 Z' fill='#ffffff' fill-opacity='.8'/></g>"
    s += "<g id='tower'><polygon points='38,188 46,30 56,30 56,188' fill='#5d5a7a'/><polygon points='56,188 56,30 66,30 76,188' fill='#7a769c'/><polygon points='44,30 56,6 68,30' fill='#46435e'/><polygon points='56,6 68,30 60,30' fill='#5d5a7a'/></g>"
    s += "<g id='bells'>"
    for y in [164, 136, 108, 80, 52]:
        s += "<rect x='51' y='%d' width='10' height='14' fill='#2b2f3a'/><circle cx='56' cy='%d' r='3.4' fill='#ffd76a'/>" % (y, y + 8)
    s += "</g>"
    s += "<g id='stair'><polygon points='38,180 78,168 78,173 38,185' fill='#e9d9a6'/><polygon points='76,152 40,140 40,145 76,157' fill='#e9d9a6'/><polygon points='42,124 74,112 74,117 42,129' fill='#e9d9a6'/><polygon points='72,96 44,84 44,89 72,101' fill='#e9d9a6'/><polygon points='46,68 70,56 70,61 46,73' fill='#e9d9a6'/>"
    s += "<circle cx='80' cy='166' r='4' fill='#ff8c42'/><circle cx='37' cy='138' r='4' fill='#4aa3d8'/><circle cx='77' cy='110' r='4' fill='#9fd07f'/><circle cx='41' cy='82' r='4' fill='#ffb347'/><circle cx='72' cy='54' r='4' fill='#fff3b0'/></g>"
    s += "<g id='light'><circle cx='56' cy='10' r='9' fill='#fff3b0' fill-opacity='.7'/><circle cx='56' cy='10' r='4' fill='#ffffff'/></g>"
    s += "</svg>"
    return w, h, s


def encode(svg):
    """The board's own form: one line, single quotes, colours as %23."""
    assert '"' not in svg, 'double quote in a picture'
    assert 'style=' not in svg and '<filter' not in svg
    assert '\n' not in svg
    xml.dom.minidom.parseString(svg)  # every tag closed
    out = svg.replace('%', '%25').replace('#', '%23')
    assert '#' not in out
    assert len(out) < 36000, len(out)
    assert not re.search(r'&(?!amp;|lt;|gt;)', out)
    return out


ALL = {'ground': ground, 'house': house, 'cave': cave, 'deep': deep, 'high_pass': high_pass, 'elder_tree': elder_tree,
       'road_camp': road_camp, 'lowmarsh': lowmarsh, 'spire': spire}

if __name__ == '__main__':
    import os
    here = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'scratch', 'board')
    os.makedirs(os.path.join(here, 'art'), exist_ok=True)
    for name, fn in ALL.items():
        w, h, svg = fn()
        encode(svg)
        with open(os.path.join(here, 'art', name + '.svg'), 'w') as f:
            f.write(svg.replace("'", '"'))
        print(name, w, h, len(svg))
