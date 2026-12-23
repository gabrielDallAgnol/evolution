"""
Turns out/ into the calls for db_write_files: batches of 50 files, board/meta first, then elements back to front.
versions.json holds the version of every document already on the board ({"board/meta": 1, "elements/e1": 1}).
python3 batches.py  ->  out/batch_NN.json (the `files` argument of each call), and what would be deleted.
"""
import json, os, sys, hashlib
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'scratch', 'board')
OUT = os.path.join(WORK, 'out')
vpath = os.path.join(WORK, 'versions.json')
versions = json.load(open(vpath)) if os.path.exists(vpath) else {}
hpath = os.path.join(WORK, 'sent.json')
sent = json.load(open(hpath)) if os.path.exists(hpath) else {}
meta = json.load(open(os.path.join(OUT, 'meta.json')))
todo = []
def entry(path, file_path):
    raw = open(file_path).read()
    digest = hashlib.sha1(raw.encode()).hexdigest()
    if sent.get(path) == digest:
        return None
    e = {'op': 'set', 'path': path, 'file_path': file_path}
    if path in versions:
        e['ifVersion'] = versions[path]
    return e
e = entry('board/meta', os.path.join(OUT, 'meta.json'))
if e: todo.append(e)
for eid in meta['order']:
    e = entry('elements/' + eid, os.path.join(OUT, 'elements', eid + '.json'))
    if e: todo.append(e)
gone = [p for p in versions if p.startswith('elements/') and p.split('/')[1] not in meta['order']]
for old in os.listdir(OUT):
    if old.startswith('batch_'):
        os.remove(os.path.join(OUT, old))
n = 0
for i in range(0, len(todo), 50):
    n += 1
    json.dump(todo[i:i + 50], open(os.path.join(OUT, 'batch_%02d.json' % n), 'w'))
print(len(todo), 'documents to write in', n, 'calls;', len(gone), 'to delete:', gone[:20])
