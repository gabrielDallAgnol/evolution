# Critique: completeness, consistency and whether it can be built

> One of two critiques of the six designs for [the whole-game plan](../game-plan.md), 23 December 2026. Its fixes are applied on that page, not in the designs it quotes.

## 1. Contradictions, and the version to keep

- **Peddler.** "Tam" with a cart "on the east track" (Home), "Bram's cart" (Wanderer), "Tolly" with a barrow "at the yard's south edge" (Neighbour, whose Bram is the smith). Keep Tolly, south, where Lowmarsh is; first seen after Old Tusk, because chapter one is agreed with nobody in it.
- **Cast.** Two dozen names for some seventeen people: map-maker Sorrel or Pim, ferryman Eddy or Marlo, hermit Tarn or Old Yew, mentor Odo, Garrick or Sedge. Keep Neighbour's table (it has posts, looks, costs) and Story's "Sedge is both".
- **Rival.** Rook, for whom "none come" (Fighter); Wren the villager (Neighbour); Wren who "Woke here as he did" (Story); duelled on floor 8, "never duelled", or answered with a mended bell. Keep one Wren and make those her three keys. Who woke is question 1.
- **Fifth spirit.** "Wick", awake after hour 15 (Spirits); "Mote", on the bedpost after Old Tusk (Story); at the Spire (spine). Keep Story's timing and Spirits' rule: one mote after Old Tusk, three wake Wick. Drop Story's five ranks, a seventh ladder made of other lives' deeds.
- **Guardians.** Lake: "Mudjaw, the catfish", "Old Whiskers, a pike", "Net-Tearer", "the Old Pike"; pass: "white sow" or "gloom-taken ram"; Deep: slime or "great newt"; Elder Wood: crow, stag or owl. Keep Fighter's four, on bodies that exist; Wanderer's "no new body shape" sits under "new bodies wolf, ram, glow-newt, deer".
- **Gifts.** Spirits' matrix contradicts the lives' own tables: Fighter's rank 2 gives "slime-glass for panes" there and "Old Tusk turns a fourth bed" in Fighter. Keep each life's own table, whose gifts hang on deeds, and generate the matrix from it.
- **Who teaches.** The saw opens at Home rank 3, is "Alder's saw" at Neighbour rank 2 and is bought as "a saw blade": keep the thing from Lowmarsh, the verb from Home. The counter is "Found by doing it once" (Fighter) and "the old climber's counter" (Spirits): keep found.
- **The stair.** Offerings "and the spirits' ways" (spine, Spirits) or as two separate keys (Wanderer): keep Wanderer's, or the stair asks five lives of everyone.
- **Books and floors.** Home's "plans arrive as morning cards", Story's reader books "about one an hour", Wanderer's "small picture book by the bedroll": keep Story's. The Echo is on floor 7 (Fighter), the Gloom Self "on floor 8" (Story): keep 7, one name.
- **Geography.** Spirits' fire way "Melts snow gates", yet Ember awakens behind the Snow Gate: keep Wanderer's rule that no way is a gate key. Lowmarsh "three nights off" fails: 2 km at his run is seven minutes, a day nine; each stretch needs a rule that brings dusk.

## 2. Dead ends

- **Home.** Stops at rank 3: the saw is the carpenter's, the chimney plan the Deep's, the goat the pass's. If Tam "unpacks every region", bell-bronze, which only floor 9 gives, is for sale and other lives' gifts are void. Fix: Tolly's round lengthens with the house's stage; tokens, trophies and bell-bronze never ride.
- **Fighter.** Never stuck, but "only focus on combat" starts after a hearth, a bed, three road nights and Lowmarsh. It is thin: hours 6 to 15 hold five floors of ten minutes, three dens and three guardians, perhaps three hours of new things in nine. Fix: one changed return to each silenced floor.
- **Wanderer.** Rank 4 opens *Ride*, "the raft, the lit road", yet a raft is already the make-key at the causeway and the Black Lake. Rank 5 and the ending need the top landing: ten bells, five offerings (one a friend's token: Neighbour rank 4) or four awakenings.
- **Neighbour.** Each raising wants "three things brought (from any three lives)", yet his plot has "bed, hearth, shelf" and nowhere to grow or make: the village-only player walks home for every dish. Only Story says how he reaches the bell. Fix: a reed bed and a trestle on the plot at Hand; Gather is his key to the top.
- **Spirit-friend.** Wick needs three pages, "one in each life's book": two other lives. The Fifth Landing wants "the elder's token": Neighbour rank 4. Fix: pages by place, not by life.
- **Never strikes.** Stuck inside chapter one: Ember's second step wants three cores. Home and Spirits give the light's-edge rule; Story's answer, Mote's *Clear*, comes at its rank 2 and names no core. The Great Slime's answer needs "rolling with full arms", a move nobody has priced. Past chapter one every gate opens for him.

## 3. Systems that are missing

|System | Why | Size | Depends on|
|---|---|---|---|
|People who stand and talk | every life | M, twice | his code out of `game.ts`|
|Requests | want-cards, raisings | S | cards, goals|
|A map | sheets, friends' marks | M | places made by rule|
|Coin and trade | Tolly, stalls | S | question 4|
|Loading a second place | all beyond the yard | M pilot | shaders and lights made at start|
|Saving the world's state | camps, cairns, raisings, loose logs | M | one save interface|
|Travel back | Spire-only and village-only play | S | loading, saving, a day count|
|A calendar | market days, festivals | S | `days.ts`|
|Music | festivals, beats | unknown | the owner's choice|
|Companions that follow | cow, goat, does, guardians led away | M | a walking grid per place|
|Hero struck by features; features struck by him | floors, guardians, bells | S (`hitHero`); M | `life.ts` opened to features|
|A feature's thing to carry | torch, parcel, embers, a dish | M | the gap in adding-a-feature|
|Swimming: none | lake, raft, punt, Rill's wave | S edge; M standing on what moves | a ruling|
|Height and climbing | outcrop top, stair, crown walks, rope ladders | M to L | the land is flat|
|A second body | the cast's women | L | owner's sheets, new downloads|
|Far people | market, Long Table | M | the people stage|
|Difficulty and comfort | timing windows, gloom, shake, lettering size | S | pause screen|
|The phone | C (claimed by three designs), F, Tab, 5: no button; nine places in 60 MB | M | every milestone|

## 4. Over the production digest's budget

- **Bodies.** Three Ls (a woman's body, Greybell, the round room) and ten creature sheets from the owner: wolf, ram, goat, newt, deer, cow, hen, duck, owl, heron. Cheaper: the woman's body, the wolf, one horned goat (ram and milk in one), one walking bird; the room an open roofed ring.
- **Places.** Fighter's ten floors and six dens are "M each", Wanderer's eight places too. Cheaper: a den is a corner of its region, floors 1 to 6 that region's kit in a painted ring; three places first.
- **Pictures.** A book "about every hour" of five pictures, 56 beat cards, thirteen portraits: nobody counted the owner's drawing. Cheaper: a beat is a frozen frame with lettering; a book's three cards are the game's own icons.
- **Moves.** Old Yew "sits cross-legged" at S and guests eat at table: both are the digest's L moves. Cheaper: he kneels on his heels, which is built; plates simply empty.

## 5. Build order after chapter one

|Milestone | What can be played | Needs first | Size|
|---|---|---|---|
|1 The froe and Tolly | Split wood finishes the twelve plans; greet Tolly, three want-cards, a shared meal (Builder, Grower, Neighbour) | people stage; cast file | M|
|2 Spirits' evening | Three new meetings, wishes, cores at the light's edge, the first book and mote (Spirit-friend, Grower, gentle way) | question 6 | M|
|3 Above the falls | Ladder, look far, the sheet, a camp night, five finds (Wanderer, Fighter, Builder) | height pilot; world save | M|
|4 The Mud Hall | One rule, one bell, three named techniques, a bare-hand silencing (Fighter, Spirit-friend, gentle way) | features struck by him | M|
|5 The Lantern Vault | Through the crack to a second place and back: Glint's steps, crystal carried home (Spirit-friend, Wanderer, Builder) | loading pilot; 3 | L|
|6 The yard bell | A thin ending at home: the cracked bell, Still or Ring, one book sent (every life) | 2; question 3 | M|
|7 Deepwood and the gorge | A day's walk, a vigil among gloom wolves, the bridge's three keys, Pim (Wanderer, Fighter, Neighbour) | 5; the wolf; a carried thing | L|
|8 A corner of Lowmarsh | Three people at posts, work beside them, the Hearth raising, the ride home on a card (Neighbour, Builder, Grower) | 1, 7; question 5 | L|
|9 The Farmstead | The saw, planks, the bath, a guest overnight, the long table (Builder, Grower, Neighbour) | 8 | M|
|10 The causeway camp | Floors 2 and 3, Sedge, the stair's first shrine, the lamp round (Fighter, Spirit-friend, Neighbour) | 4, 8 | L|
|11 The High Pass | Gate, three keys, Frostmother, the Kettle, Ember's way, the goat home (all six) | 7 | L|

## 6. Risks, and the earliest test

1. **The second person costs more than M** (his code is inside `game.ts`; shared clips unproven). Test: one, five and twenty people on a phone before any outfit is drawn.
2. **A second place stalls or overflows a phone.** Test: an empty second place behind a card: through, back, reload, `check:pwa`, texture memory.
3. **Hours are claimed, not counted.** Test, before any code: a ledger of each life's new things and their minutes.
4. **The owner's hours** (sheets, pictures, films, sounds) run out before the agents'. Test: count what each milestone asks of the owner; cap it.
5. **Six documents drift and the gentle way breaks unseen.** Test: one data file and a script that walks each life alone, and the player who never strikes, to the ending, printing where each stops.

## 7. Questions only the owner can answer

1. **Who else woke here?** Recommend Wren, raised by a Lowmarsh family: the roofless house and the unanswered bell both stay. Or a stranger, Rook (a clean duel; no tie to the village); or the mentor (a rooted rival; no second voice at the bell).
2. **What is the Spire?** Recommend Story's belfry of the remembered, books through the last bell only. Or the spine's seam (simplest; the fighter silences his own books); or a cracked clock (no sorrow; no choice).
3. **May the ending be reached at home?** Recommend yes, at the yard bell. Or only at the top (one summit for all; "Home is complete without leaving" breaks).
4. **A coin?** Recommend the chime behind want-cards, thirty at most. Or barter only (keeps "One currency, not two"; he must hold what Tolly wants that day); or reader points (one currency; books become prices).
5. **A second body, and whose?** Recommend a woman's, before Lowmarsh. Or none (saves an L; thirteen people with one face); or Greybell first (the fighter's summit; one fight's worth).
6. **Do cores come without a blow?** Recommend yes, at a light's edge at dawn. Or only from beaten gloom (the night stays the fighter's; the gentle player stops at the thick roots).

## What would make the project better

- **One data file for the plan** (cast, regions, guardians, gates, ranks, gifts, minutes), read by the whiteboard, the walk-alone check and the hours ledger. S to M; urgent now.
- **The digest's lights check** (S): nine places make the rule likelier to break.
