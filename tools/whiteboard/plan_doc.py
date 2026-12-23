"""
Writes docs/game-plan.md from the plan as data, so that the page and the whiteboard always say the same thing:

    python3 tools/whiteboard/plan_doc.py
"""
import os

from plan_data import plan

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHORT = {'builder': 'Builder', 'grower': 'Grower', 'fighter': 'Fighter', 'spirit': 'Spirit-friend', 'wanderer': 'Wanderer',
         'neighbour': 'Neighbour'}
ORDER = list(SHORT)
WORD = {'built': 'in the game', 'chapter_one': 'chapter one', 'planned': 'planned'}
out = []


def p(text=''):
    out.append(text)


def cell(text):
    return str(text).replace('\n', ' ').replace('|', '/')


def table(head, rows):
    p('| ' + ' | '.join(head) + ' |')
    p('|' + '---|' * len(head))
    for r in rows:
        p('| ' + ' | '.join(cell(c) for c in r) + ' |')
    p()


p('# The whole game: six lives, seven regions, one bell')
p()
p('Proposed on 23 December 2026. **Nothing on this page is agreed yet**, except what is marked as the owner\'s rule or as chapter')
p('one (agreed that day and being built in another session; its page, `docs/chapter-one.md`, is with that work and not yet in')
p('this branch). Fourteen questions only the owner can answer are [at the end](#for-the-owner-to-decide); the plan changes to fit')
p('the answers.')
p()
p('**Refined the same evening**, after the plan was held against some forty games and the conventions of isekai anime, and after')
p('three wishes of the owner that day: "I really want that the player feel that he is playing an anime where he has the control, a')
p('real isekai"; "make our systems more homogeneous ... squeeze a lot [out of] one system so you don\'t get overwhelmed"; and "go')
p('thru the 150 proposals and rank them". What changed is listed [below](#what-changed-after-the-comparison); all 190 proposals')
p('are ranked in [game-plan/proposals-ranked.md](game-plan/proposals-ranked.md). **The whiteboard has not been redrawn yet**: it')
p('still shows the plan as first written, until the owner has chosen between this refined plan and a smaller cut of it')
p('([seven systems](#if-it-were-cut-to-the-bone)).')
p()
p('The same plan is drawn on a whiteboard: <https://claude.ai/artifact/4qUsCSGSJ1w1rP8fPJJ2oE>. This page and the board are both')
p('made from one file, `tools/whiteboard/plan_data.py`: change the plan there, then run `plan_doc.py` and `make_board.py`')
p('(see [The whiteboard](#the-whiteboard)).')
p()
p('## How it was made, and what to trust')
p()
p('- Four readers digested [the story documents](game-plan/digest-story.md), [the systems](game-plan/digest-systems.md),')
p('  [the code](game-plan/digest-code.md) and [what things cost to make](game-plan/digest-production.md).')
p('- Six designers each deepened one way of playing inside a shared frame: [home](game-plan/design-home.md),')
p('  [the fighter and the Spire](game-plan/design-fighter.md), [the wanderer and the world](game-plan/design-wanderer.md),')
p('  [the neighbour and the cast](game-plan/design-neighbour.md), [spirits and growth](game-plan/design-spirits.md),')
p('  [the story](game-plan/design-story.md). The frame they worked in is [game-plan/frame.md](game-plan/frame.md).')
p('- Two critics attacked the result: [a council of six designers\' lenses](game-plan/critique-council.md) and')
p('  [completeness and whether it can be built](game-plan/critique-completeness.md).')
p('- They were merged by hand into this page. **Where a design disagrees with this page, this page wins**: the six designs')
p('  used different names for the same people (three peddlers, three mentors), and the critics\' fixes are applied here, not there.')
p('- A second round: seven researchers on reference games and a gap audit, two on isekai and on how games feel like anime, two')
p('  on the plan\'s own systems, each round with an adversary or judge. Their findings are in `game-plan/research/` as written.')
p('  Makers\' facts were checked by search summaries only, and none is quoted word for word.')
p('- **The hours are claimed, not counted.** The critics found the fighter (about five fresh hours) and the wanderer (an')
p('  hour\'s walk of main path) thinner than their designs said. An hours ledger is proposed below.')
p('- Nothing was built or run for this plan. Costs are S (hours), M (a day or two), L (many days), by')
p('  what the documents say each kind of thing took.')
p()
p('## The shape')
p()
p(plan['summary'].split(' Merged from six designs')[0])
p()
k = plan['isekai']
p('## An anime you control')
p()
p(k['sub'])
p()
for t in k['pillars']:
    p('- ' + t)
p()
p('### One day of play is one episode')
p()
table(['', 'What happens'], [['**%s**' % n, t] for n, t in k['episode']])
p('### The first ten minutes, as a first episode')
p()
p('For the session building chapter one to take or leave.')
p()
for i, t in enumerate(k['first_ten']):
    p('%d. %s' % (i + 1, t))
p()
p('### What an isekai promises, and how he gets it here')
p()
table(['The promise', 'How he gets it here', 'Learned from', 'In the plan before', 'Cost'],
      [['**%s**: %s' % (r['title'], r['promise']), r['how'], r['seen_in'], r['state'], r['cost']] for r in k['items']])
p(k['leave_out'])
p()

k = plan['core']
p('## One system, squeezed')
p()
p(k['sub'])
p()
for a, t in k['four']:
    p('- **%s.** %s' % (a, t))
p()
table(['', 'Its spirit and spell', 'Where it is large', 'Fixed at home for good', 'Carried by a plant'], k['signs'])
p('### The one table of pairs')
p()
table(['', 'Fire', 'Water', 'Wind', 'Stone'], k['meetings'])
p(k['meetings_note'])
p()
p('### What a book, a friend and a place are')
p()
table(['', 'How it grows', 'What that gives'], k['books'])
p('### What was merged')
p()
table(['The plan had', 'It now has'], k['merged'])
p('### What clashed, and what the plan now says')
p()
table(['Two things that could not both hold', 'What the plan now says'], k['clashes'])
p('### A budget against being overwhelmed')
p()
for t in k['budget']:
    p('- ' + t)
p()
p(k['holds'])
p()
p(k['left'])
p()

p('### If it were cut to the bone')
p()
p('Asked on 23 December how he would build it "considering everything", the writer of this plan answered with seven systems and')
p('no more until those are loved. It is offered beside the plan above, not in place of it; the owner has not chosen.')
p()
table(['System', 'What it is'], [
    ['**1. The day**', 'One day is one episode. Dawn pays out one card, dusk asks one question (sleep or stay out), the end card closes it.'],
    ['**2. The house, built by hand**', 'It grows by raisings: three things brought, a few mallet beats, friends helping.'],
    ['**3. The garden and the pot**', 'Six crops; a dish is any two, and does what both do.'],
    ['**4. Four spirits, six meetings**', 'Fire, water, wind and stone. Any two meet, and the same table works in a fight, at home and on the road. Light keeps off the gloom.'],
    ['**5. The night**', 'Gloom, cores, fights won by reading the creature, and a gentle answer to every fight.'],
    ['**6. Friends at the gate**', 'The peddler first, then a corner of the village with three people. A friend is a face, three steps and one thing they do for him.'],
    ['**7. The reader**', 'His one gift from home and the only menu: every card, the map, and one book for each way of living.'],
])
p('The bell is the thread of the story and no system: a stray bell near home, then one in his own yard where the ending can be')
p('reached, and the tower last. Left out for now: the High Pass and the Elder Wood, floors 4 to 10, a second body, any calendar or')
p('coin, light as a fifth element, ten of the thirteen villagers. Order: chapter one; the episode frame (it is cheap, and it is')
p('what the game is); split wood and the peddler; an evening with the spirits; the yard bell as a thin ending at home; the Deep;')
p('one stretch of road; the village corner; three floors.')
p()

p('## The rules it keeps')
p()
table(['Rule', 'What it means', 'Whose'], [['**%s**' % r['rule'], r['means'], "the owner's" if r['whose'] == 'owner' else 'proposed here'] for r in plan['rules']])

p('## What every life shares')
p()
table(['', '', 'State'], [['**%s**' % n, t, WORD[s]] for n, t, s in plan['shared']])

p('## The six lives')
p()
p('A life is a way of playing that is a game by itself, with its own skill (grown by doing), a book of five pages (each turned by')
p('one deed that fits one picture, never a count), a pride that can be seen, and a second use in another life for what each page opens.')
p()
for l in plan['lives']:
    p('### %s (skill: %s)' % (l['name'], l['skill']))
    p()
    p(l['pitch'])
    p()
    p('- **Pride:** ' + l['pride'])
    p('- **The hours (claimed):** ' + l['hours'])
    p('- **The book he sends her:** ' + l['book_sent'])
    p('- **Its parts:** ' + '; '.join('%s (%s)' % (s['name'], WORD[s['status']]) for s in l['systems']) + '.')
    p()
    table(['Page', 'Turned by', 'Opens', 'And for another life'], [[r['name'], r['reached_by'], r['opens'], 'the %s: %s' % (SHORT[r['gift_to']], r['gift'])] for r in l['ranks']])

p('## What each life gives the others')
p()
p('Read a row across: the second use of what each page opens. The number is the page. It arrives as the one card at dawn.')
p()
gift = {}
for l in plan['lives']:
    for i, r in enumerate(l['ranks']):
        gift[(l['id'], r['gift_to'])] = '%d: %s' % (i + 1, r['gift_short'])
table(['Gives, to:'] + [SHORT[x] for x in ORDER], [['**%s**' % SHORT[a]] + ['' if a == bb else gift[(a, bb)] for bb in ORDER] for a in ORDER])

p('## The world')
p()
p('North is up on the board\'s map; -x is west and +z is south in the code. **Far, not seamless:** about nine places of 300 to')
p('700 m, each loaded behind a title card (nothing loads a second place today). The first walk anywhere is on foot; after that')
p('Tolly\'s barrow, the raft on the river under the hills, or a lit road take him on one card that counts the days. He never')
p('swims: ice, a raft, a punt or a wading line. The map is blank until he walks it or looks far from a look-out. **Build')
p('first:** the Deep, one stretch of road, a corner of Lowmarsh.')
p()
table(['Region', 'Where', 'What it is', 'Seen from far', 'People', 'Creatures', 'What it sends home'],
      [['**%s · %s**%s' % (r['letter'], r['name'], ' (a later season)' if r.get('later') else ''), r['direction'], r['what'], r['landmarks'], r['people'],
        r['creatures'], r['sends_home']] for r in plan['regions']])
table(['Region', 'Awakens there', 'What closes the way', 'Its guardian', 'The fight', 'The peaceful answer'],
      [['**%s · %s**' % (r['letter'], r['name']), r['awakens'], r['gate'], r['guardian'], r['guardian_fight'], r['guardian_peace']] for r in plan['regions']])

p('## Five troubles, six answers')
p()
p('Only five things close a road or a floor, and each life has its own answer to each. So no life is ever locked out, and none is required.')
p()
table(['The trouble'] + [SHORT[x] for x in ORDER], [[r[0].replace('\n', ': ')] + r[1:] for r in plan['troubles']])

p('## The gentle way')
p()
p('Every fight has a peaceful answer, so a player who never strikes anything still sees it all.')
p()
table(['The fight', 'The peaceful answer'], plan['gentle'])

p('## Powers he unlocks')
p()
p('Each is good for a fight, for the house and for the road. A way (the road use) comes when the spirit awakens at its elder shrine,')
p('and no way is ever the key to a gate. A twin made without magic does the same job in another way.')
p()
table(['Power', 'From', 'In a fight', 'At home', 'On the road', 'Its twin without magic'], plan['powers'])

p('### Six techniques')
p()
p('All on roll, strike and block. Each buys a beat; none adds harm. The picture stops and names each when first done.')
p()
table(['Technique', 'What he presses and sees', 'How it is learned'], plan['techniques'])

p('## Two places that grow where you can see it')
p()
p('### The old house, stage by stage')
p()
table(['Stage', 'What it looks like, and what it lets him do', 'State'], [['**%s**' % n, d, WORD[s]] for n, d, s in plan['house_stages']])
p('### Lowmarsh, raising by raising')
p()
p('A raising: three things brought, from any lives; one evening with everyone; a festival. The first and the last are fixed, the middle three in his order.')
p()
table(['Raising', 'What changes'], [['**%s**' % n, d] for n, d in plan['raisings']])

p('## The story, in seasons')
p()
p('Told with places, pictures and end cards. Nobody speaks more than two short lines.')
p()
table(['Season', 'Beats', 'From her', 'Revealed', 'End card'],
      [['**%s · %s** (%s)' % (s['season'], s['title'], WORD[s['status']]), ' '.join(s['beats']), s['arrives'], s['revealed'], s['end_card']] for s in plan['story']])
e = plan['ending']
p('### What a book is now')
p()
p(e['what_a_book_is'])
p()
p('### The last bell')
p()
table(['The choice', 'What it means', 'For', 'Against'], [['**%s**' % o['option'], o['means'], o['for'], o['against']] for o in e['choice']])
p('**Tried once before.** ' + e['rehearsal'])
p()
p('**After.** ' + e['after'])
p()
table(['The life he led', 'The book he sends back'], [['**%s**' % SHORT[k['life']], k['book']] for k in e['books']])

sp = plan['spire']
p('## The Spire')
p()
p('**What it is.** ' + sp['what'])
p()
p("**Inside: the fighter's way.** " + sp['inside'])
p()
p('**Outside: the stair.** ' + sp['outside'])
p()
p('**The top.** ' + sp['top'])
p()
p(sp['foot'].replace('\n', ' '))
p()
table(['Floor', 'Scenery', "The floor's rule", 'Silencing its bell gives'], [['**%d · %s**' % (f['n'], f['name']), f['scenery'], f['rule'], f['gives']] for f in sp['floors']])
table(['Landing', 'Calms'], [['**%s**' % s['name'], s['calms']] for s in sp['shrines']])

p('## The people')
p()
p("Everyone shares the hero's one body and face, told apart by clothes, hair, colours and what they carry. No door opens: people")
p('stand and work at their places. A drawn portrait on the talk card carries each face.')
p()
table(['Name', 'Role', 'Where', 'Looks', 'Gives', 'Story', 'For', 'Cost', 'State'],
      [['**%s**' % c['name'], c['role'], c['where'], c['look'], c['gives'], c['story'],
        'every life' if len(c['serves']) == 6 else ', '.join(SHORT[s] for s in c['serves']), c['cost'], WORD[c['status']]] for c in plan['cast']])

p('## The order to build it in')
p()
p('After chapter one. Each step can be played and judged in one sitting and gives something to at least three lives. Two pilots')
p('come before most of it: a second person measured on a phone (one, five and twenty), and a second place loading.')
p()
table(['Step', 'What can be played', 'For', 'Needs first', 'Cost'], [['**%d · %s**' % (s['n'], s['name']), s['playable'], s['gives'], s['needs'], s['cost']] for s in plan['build_order']])

p('## What the game still lacks')
p()
table(['System', 'Why the plan needs it', 'Cost', 'Needs first'], plan['missing'])

p('## Cut these first')
p()
p('The critics found the plan too large for the hands that make it. These wait on a later list:')
p()
for c in plan['cut_first']:
    p('- ' + c)
p()

p('## For the owner to decide')
p()
for i, d in enumerate(plan['decisions']):
    p('%d. **%s** Proposed: %s' % (i + 1, d['question'], d['recommend']))
    for o in d['options']:
        p('   - *%s.* For: %s Against: %s' % (o['option'], o['for'], o['against']))
p()

k = plan['learned']
p('## What good games of this kind teach us')
p()
p(k['sub'])
p()
table(['The game', 'Made by', 'What it does best', 'In our plan before', 'What we take', 'What we leave'],
      [['**%s**' % r['game'], r['made_by'], r['best'], r['state'], r['take'], r['leave']] for r in k['games']])

k = plan['changed']
p('## What changed after the comparison')
p()
p(k['sub'])
p()
p('All 190 proposals behind these changes are ranked, best first, each with its verdict and the reason, in')
p('[game-plan/proposals-ranked.md](game-plan/proposals-ranked.md) and as a sheet that can be sorted:')
p('<https://claude.ai/artifact/4ih7ZqsdJwCDUiNsuH1gB5>. 17 come first, 80 soon, 39 later; 13 the plan already had; 41 were dropped.')
p()
table(['The change', 'What the plan now says', 'Learned from', 'Where it stands', 'Cost'],
      [['**%s**' % r['title'], r['change'], r['from'], r['where'], r['cost']] for r in k['rows']])

p('## Tools the designs proposed')
p()
p('None is built. Each is small, and each would have caught something the critics had to find by reading.')
p()
table(['Tool', 'What it shows', 'Cost'], [
    ['**A walk-alone check**', 'A script over `plan_data.py` that walks each life alone, and the player who never strikes, to the ending, and prints where each stops.', 'S'],
    ['**An hours ledger**', 'For each life, the new things in each stretch times the minutes each, beside the hours claimed.', 'S'],
    ['**A people stage** (`?people=1,5,20`)', 'Draws, triangles and processor time for one, five and twenty people on a phone, before any outfit is drawn.', 'S to M'],
    ['**A tell-apart sheet**', 'The whole cast at 40 pixels tall in the game\'s light: two who cannot be told apart get a new colour, hair or carried thing.', 'S'],
    ['**A minute check**', "A run that walks a place's paths and prints the longest stretch with nothing new.", 'S'],
    ['**A plan check for the books**', 'Every plan in a book can be finished from what play can make: it would have caught the twelve unbuildable ones.', 'S'],
])

p('## The whiteboard')
p()
p('The board is one page of about 390 pieces (blocks, arrows, tables, nine drawn pictures for the map), 4,600 wide and some 13,700')
p('tall, laid out by code so that it can be drawn again when the plan changes. Redrawn from the refined plan it would be about 480')
p('pieces and 23,000 tall, which is too much for one page: move the table of games to the sheet, or give the new parts pages of their own.')
p()
p('```bash')
p('python3 tools/whiteboard/plan_data.py && python3 tools/whiteboard/plan_doc.py && python3 tools/whiteboard/make_board.py && python3 tools/whiteboard/batches.py')
p('```')
p()
p('- `plan_data.py` is the plan. `plan_doc.py` writes this page. `make_board.py` lays the board out and writes one JSON file an')
p('  element into `scratch/board/out/`, with a rough picture of every box (`preview.svg`) and a list of anything that overlaps.')
p('- `batches.py` lists what has changed since the last send, fifty documents a call, for the whiteboard\'s own store')
p('  (`elements/<id>` and `board/meta`); `record.py <n>` notes a call that went through. A session sends them with the artifact')
p('  tools; `scratch/board/versions.json` holds each document\'s version, which the store asks for on every later write. In a')
p('  new checkout that file is gone: read the versions back from the board first.')
p('- Every element keeps the id it was first given (`tools/whiteboard/ids.json`, by part and number within the part), so a part')
p('  added later takes new ids and what the owner changed on the board is not written over by a neighbour\'s content.')
p('- Colours mean one thing each across the board: green is in the game today, blue is chapter one, orange is a question for the')
p('  owner, grey is planned. The board\'s rules allow four marks at most, so the six lives are told apart by place and name.')
p('- `mapart.py` draws the map: the ground and each place as its own cut-paper picture, so a place can be picked up and moved.')
p('- What was learned: table heights are guessed from the words (the board does not say how tall a table came out), so parts stand')
p('  well apart; an arrow needs 64 units clear between two shapes and 144 where it carries words; words with no box behind them must')
p('  not lie where an arrow runs (the "Pride" line of each life stands above its chips in the upper cards and below them in the lower).')
p()

path = os.path.join(ROOT, 'docs', 'game-plan.md')
with open(path, 'w') as f:
    f.write('\n'.join(out))
print('wrote', path, len('\n'.join(out)), 'characters')
