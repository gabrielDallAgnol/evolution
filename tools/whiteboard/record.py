"""After a call of db_write_files went through: python3 record.py NN v1 v2 ...  (or NN =K to say every version is K)."""
import json, os, sys, hashlib
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'scratch', 'board')
OUT = os.path.join(WORK, 'out')
vpath = os.path.join(WORK, 'versions.json'); hpath = os.path.join(WORK, 'sent.json')
versions = json.load(open(vpath)) if os.path.exists(vpath) else {}
sent = json.load(open(hpath)) if os.path.exists(hpath) else {}
batch = json.load(open(os.path.join(OUT, 'batch_%02d.json' % int(sys.argv[1]))))
vs = sys.argv[2:]
for i, e in enumerate(batch):
    if vs and vs[0].startswith('='):
        v = int(vs[0][1:])
    elif vs:
        v = int(vs[i])
    else:
        v = e.get('ifVersion', 0) + 1
    versions[e['path']] = v
    sent[e['path']] = hashlib.sha1(open(e['file_path']).read().encode()).hexdigest()
json.dump(versions, open(vpath, 'w')); json.dump(sent, open(hpath, 'w'))
print('recorded', len(batch))
