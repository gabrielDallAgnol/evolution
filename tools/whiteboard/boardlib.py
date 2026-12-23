"""
A small layout helper for filling the whiteboard "The Spire game plan".

It keeps every element in a list (back to front), works out how tall a block must be for its words, and at the end
checks that nothing lies on anything else, then writes one JSON file per element for db_write_files.
Sizes follow the board's own rule of thumb: a letter is about half its size wide, a line 1.35 times its size tall.
"""
import json
import math
import os
import re

SIZES = {'small': 14, 'body': 16, 'large': 28, 'title': 48, 'huge': 96}
PAD_X = 14
PAD_Y = 12


def plain(text):
    """The words as they show: marks for bold, italic, code and links taken away."""
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)
    t = t.replace('***', '').replace('**', '').replace('`', '')
    t = re.sub(r'(?<!\*)\*(?!\*)', '', t)
    return t


def lines_of(text, width, size, letter=0.5):
    """How many lines the words take when wrapped at a width."""
    px = SIZES[size] * letter
    per_line = max(4, int(width / px))
    count = 0
    for para in plain(text).split('\n'):
        indent = 0
        if para.startswith('- ') or re.match(r'^\d+\. ', para):
            indent = 2
        words = para.split(' ')
        used = indent
        lines = 1
        for w in words:
            need = len(w) + (1 if used > indent else 0)
            if used + need > per_line and used > indent:
                lines += 1
                used = indent + len(w)
            else:
                used += need
        count += lines
    return count


def text_box(text, size='body', wrap=None):
    """Width and height a text takes."""
    px = SIZES[size]
    if wrap:
        n = lines_of(text, wrap, size)
        longest = wrap
    else:
        rows = plain(text).split('\n')
        n = len(rows)
        longest = max(len(r) for r in rows) * px * 0.5
    return longest, math.ceil(n * px * 1.35)


def block_h(w, text, size='body', least=44):
    n = lines_of(text, w - 2 * PAD_X, size)
    return max(least, int(math.ceil((n * SIZES[size] * 1.35 + 2 * PAD_Y) / 4.0) * 4))


class Board:
    """
    Every element is made inside a named part (`scope`), and keeps the id it was first given: `ids` maps
    "part:its number in that part" to the id on the board. So a part added later, or a block added at the end of a
    part, takes new ids and leaves every other element's id alone, and what people changed on the board is not
    written over by a neighbour's content.
    """

    def __init__(self, first=1, page=None, ids=None):
        self.els = []          # (id, dict)
        self.boxes = {}        # id -> (x, y, w, h, kind)
        self.n = first - 1
        self.page = page
        self.problems = []
        self.ids = dict(ids or {})
        self.part = 'top'
        self.count = 0
        for v in self.ids.values():
            self.n = max(self.n, int(v[1:]))

    def scope(self, name):
        self.part = name
        self.count = 0

    def _add(self, data, box=None, kind='thing', eid=None):
        self.count += 1
        key = '%s:%d' % (self.part, self.count)
        if eid is None:
            eid = self.ids.get(key)
        if eid is None:
            self.n += 1
            eid = 'e%d' % self.n
        self.ids[key] = eid
        if self.page:
            data = dict(page=self.page, **data)
        self.els.append((eid, data))
        if box:
            self.boxes[eid] = (box[0], box[1], box[2], box[3], kind)
        return eid

    # --- things -------------------------------------------------------------------------------------------------
    def text(self, x, y, text, size='body', wrap=None, color=None, align=None, eid=None, groups=None, placeholder=None):
        d = {'type': 'text', 'x': x, 'y': y, 'text': text, 'size': size}
        if wrap:
            d['wrap'] = wrap
        if color:
            d['color'] = color
        if align:
            d['textAlign'] = align
        if groups:
            d['groups'] = groups
        if placeholder is not None:
            d['placeholder'] = placeholder
        w, h = text_box(text if text else (placeholder or 'x'), size, wrap)
        if placeholder is not None:
            h = max(h, int(SIZES[size] * 1.35 * 2))
        return self._add(d, (x, y, w, h), 'text', eid)

    def text_h(self, text, size='body', wrap=None):
        return text_box(text, size, wrap)[1]

    def block(self, x, y, w, text, h=None, color='gray', kind='rounded', size='body', align=None, stroke=None,
              hollow=False, least=44):
        if h is None:
            h = block_h(w, text, size, least)
        else:
            need = block_h(w, text, size, least)
            if need > h + 2:
                self.problems.append('block too small for its words (%d < %d): %s' % (h, need, text[:50]))
        d = {'type': 'shape', 'kind': kind, 'x': x, 'y': y, 'w': w, 'h': h, 'color': color, 'size': size, 'text': text}
        if align:
            d['textAlign'] = align
        if stroke:
            d['stroke'] = stroke
        if hollow:
            d['hollow'] = True
        return self._add(d, (x, y, w, h), 'block')

    def section(self, x, y, w, h, title, color=None):
        d = {'type': 'container', 'x': x, 'y': y, 'w': w, 'h': h, 'text': title}
        if color:
            d['color'] = color
        return self._add(d, (x, y, w, h), 'section')

    def arrow(self, frm, to, from_side=None, to_side=None, label=None, dash=False, head=None, color=None, bends=None):
        d = {'type': 'arrow', 'from': frm, 'to': to}
        if bends:
            d['bends'] = bends
        else:
            if from_side:
                d['fromSide'] = from_side
            if to_side:
                d['toSide'] = to_side
        if label:
            d['label'] = label
        if dash:
            d['dash'] = True
        if head:
            d['head'] = head
        if color:
            d['color'] = color
        return self._add(d, None, 'arrow')

    def table(self, x, y, cols, rows, size='body', fills=None, aligns=None, row_lines=None):
        """cols: [(key, width)], rows: [[cell, ...]] with the header first. Returns id and its guessed height."""
        cd = {}
        for i, (key, w) in enumerate(cols):
            cd[key] = {'at': i + 1, 'w': w}
        rd = {}
        height = 0
        px = SIZES[size]
        for r, cells in enumerate(rows):
            row = {'at': r + 1}
            most = 1
            for (key, w), cell in zip(cols, cells):
                row[key] = cell
                most = max(most, lines_of(cell, w - 24, size, 0.52))
            rd['r%d' % (r + 1)] = row
            height += most * px * 1.35 + 18
        d = {'type': 'table', 'x': x, 'y': y, 'cols': cd, 'rows': rd, 'size': size}
        if fills:
            d['fills'] = fills
        if aligns:
            d['aligns'] = aligns
        width = sum(w for _, w in cols)
        eid = self._add(d, (x, y, width, int(height)), 'table')
        return eid, int(height)

    def image(self, x, y, w, h, svg, style, alt, groups=None):
        d = {'type': 'image', 'x': x, 'y': y, 'w': w, 'h': h, 'by': 'claude', 'style': style, 'alt': alt,
             'src': 'data:image/svg+xml,' + svg}
        if groups:
            d['groups'] = groups
        return self._add(d, (x, y, w, h), 'image')

    def line(self, x, y, points, color='ink', width=3):
        return self._add({'type': 'stroke', 'x': x, 'y': y, 'points': points, 'color': color, 'width': width}, None, 'line')

    # --- checks -------------------------------------------------------------------------------------------------
    def check(self, gap=10):
        ids = [i for i in self.boxes if self.boxes[i][4] != 'section']
        secs = [i for i in self.boxes if self.boxes[i][4] == 'section']
        def hit(a, b, g):
            ax, ay, aw, ah, _ = self.boxes[a]
            bx, by, bw, bh, _ = self.boxes[b]
            return ax < bx + bw + g and bx < ax + aw + g and ay < by + bh + g and by < ay + ah + g
        texts = dict(self.els)
        def name(i):
            d = texts[i]
            return '%s %s "%s"' % (i, d['type'], str(d.get('text', ''))[:40].replace('\n', ' '))
        for a_i in range(len(ids)):
            for b_i in range(a_i + 1, len(ids)):
                a, b = ids[a_i], ids[b_i]
                if self.boxes[a][4] == 'image' or self.boxes[b][4] == 'image':
                    continue
                ga, gb = texts[a].get('groups'), texts[b].get('groups')
                if ga and gb and ga == gb and self.boxes[a][4] == 'text' and self.boxes[b][4] == 'text':
                    continue
                if hit(a, b, gap):
                    self.problems.append('too close: %s  /  %s' % (name(a), name(b)))
        for i in ids:
            x, y, w, h, k = self.boxes[i]
            for s in secs:
                sx, sy, sw, sh, _ = self.boxes[s]
                inside = x >= sx + 20 and y >= sy + 20 and x + w <= sx + sw - 20 and y + h <= sy + sh - 20
                outside = x >= sx + sw or x + w <= sx or y >= sy + sh or y + h <= sy - 34
                if not inside and not outside:
                    self.problems.append('half in a section: %s  in  %s' % (name(i), name(s)))
        for a_i in range(len(secs)):
            for b_i in range(a_i + 1, len(secs)):
                a, b = secs[a_i], secs[b_i]
                ax, ay, aw, ah, _ = self.boxes[a]
                bx, by, bw, bh, _ = self.boxes[b]
                if ax < bx + bw + 20 and bx < ax + aw + 20 and ay - 34 < by + bh + 20 and by - 34 < ay + ah + 20:
                    self.problems.append('sections touch: %s  /  %s' % (name(a), name(b)))
        return self.problems

    def extent(self):
        xs = [b[0] for b in self.boxes.values()] + [b[0] + b[2] for b in self.boxes.values()]
        ys = [b[1] for b in self.boxes.values()] + [b[1] + b[3] for b in self.boxes.values()]
        return min(xs), min(ys), max(xs), max(ys)

    # --- out ----------------------------------------------------------------------------------------------------
    def write(self, folder, title, keep_order=None):
        os.makedirs(os.path.join(folder, 'elements'), exist_ok=True)
        for old in os.listdir(os.path.join(folder, 'elements')):
            os.remove(os.path.join(folder, 'elements', old))
        order = []
        for eid, d in self.els:
            raw = json.dumps(d, ensure_ascii=False)
            if len(raw) > 190000:
                self.problems.append('element too large: ' + eid)
            with open(os.path.join(folder, 'elements', eid + '.json'), 'w') as f:
                f.write(raw)
            order.append(eid)
        with open(os.path.join(folder, 'meta.json'), 'w') as f:
            json.dump({'v': 1, 'title': title, 'order': order}, f)
        return order

    def preview(self, path, scale=0.25):
        """A rough picture of every box, for the one who lays the board out."""
        x0, y0, x1, y1 = self.extent()
        x0 -= 60; y0 -= 60; x1 += 60; y1 += 60
        out = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="%d %d %d %d" font-family="sans-serif">'
               % ((x1 - x0) * scale, (y1 - y0) * scale, x0, y0, x1 - x0, y1 - y0), '<rect x="%d" y="%d" width="%d" height="%d" fill="#fbfaf7"/>' % (x0, y0, x1 - x0, y1 - y0)]
        fills = {'gray': '#e9e7e1', 'green': '#bfe3c0', 'blue': '#bcd7f5', 'orange': '#f7c79a', 'yellow': '#f7e59a',
                 'pink': '#f5c1d5', 'purple': '#d9c8f2'}
        def esc(s):
            return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
        centres = {}
        for eid, d in self.els:
            if eid in self.boxes:
                x, y, w, h, k = self.boxes[eid]
                centres[eid] = (x, y, w, h)
        for eid, d in self.els:
            t = d['type']
            if t == 'container':
                out.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#ffffff" stroke="#999" stroke-width="2" rx="12"/>' % (d['x'], d['y'], d['w'], d['h']))
                out.append('<text x="%d" y="%d" font-size="20" fill="#555">%s</text>' % (d['x'], d['y'] - 8, esc(d['text'])))
            elif t == 'shape':
                out.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="#666" rx="10"/>' % (d['x'], d['y'], d['w'], d['h'], fills.get(d.get('color', 'gray'), d.get('color', '#eee'))))
                px = SIZES[d.get('size', 'body')]
                self._svg_text(out, d['text'], d['x'] + PAD_X, d['y'] + PAD_Y, d['w'] - 2 * PAD_X, d.get('size', 'body'), esc)
            elif t == 'text':
                w, h = text_box(d['text'] or d.get('placeholder', ''), d.get('size', 'body'), d.get('wrap'))
                out.append('<rect x="%d" y="%d" width="%d" height="%d" fill="none" stroke="#c9d" stroke-dasharray="6 4"/>' % (d['x'], d['y'], w, h))
                self._svg_text(out, d['text'] or d.get('placeholder', ''), d['x'], d['y'], d.get('wrap') or 99999, d.get('size', 'body'), esc)
            elif t == 'table':
                x, y, w, h = centres[eid]
                out.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#fff" stroke="#36c" stroke-width="2"/>' % (x, y, w, h))
                cx = x
                for key, col in sorted(d['cols'].items(), key=lambda kv: kv[1]['at']):
                    out.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#9bd"/>' % (cx, y, cx, y + h))
                    out.append('<text x="%d" y="%d" font-size="16" font-weight="bold">%s</text>' % (cx + 8, y + 22, esc(d['rows']['r1'][key])))
                    cx += col['w']
            elif t == 'image':
                out.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#dfe" stroke="#393"/>' % (d['x'], d['y'], d['w'], d['h']))
            elif t == 'arrow':
                def pt(end, side):
                    if isinstance(end, list):
                        return end
                    x, y, w, h = centres[end]
                    return {'top': (x + w / 2, y), 'bottom': (x + w / 2, y + h), 'left': (x, y + h / 2), 'right': (x + w, y + h / 2)}.get(side, (x + w / 2, y + h / 2))
                a = pt(d['from'], d.get('fromSide')); b = pt(d['to'], d.get('toSide'))
                out.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#c33" stroke-width="3"/>' % (a[0], a[1], b[0], b[1]))
                out.append('<circle cx="%d" cy="%d" r="7" fill="#c33"/>' % (b[0], b[1]))
                if d.get('label'):
                    out.append('<text x="%d" y="%d" font-size="15" fill="#a00" text-anchor="middle">%s</text>' % ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 6, esc(d['label'])))
        out.append('</svg>')
        with open(path, 'w') as f:
            f.write('\n'.join(out))

    def _svg_text(self, out, text, x, y, width, size, esc):
        px = SIZES[size]
        per_line = max(4, int(width / (px * 0.5)))
        yy = y + px
        for para in plain(text).split('\n'):
            words = para.split(' ')
            line = ''
            for w in words:
                if len(line) + len(w) + 1 > per_line and line:
                    out.append('<text x="%d" y="%d" font-size="%d">%s</text>' % (x, yy, px, esc(line)))
                    yy += px * 1.35
                    line = w
                else:
                    line = (line + ' ' + w) if line else w
            out.append('<text x="%d" y="%d" font-size="%d">%s</text>' % (x, yy, px, esc(line)))
            yy += px * 1.35
