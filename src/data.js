/* The numbers of the valley, in one place. Distances are ground pixels (the screen shows y at half),
   times are seconds. Rules that are fixed on purpose, not caused by anything in the valley, are
   marked PLANNED; docs/DESIGN.md lists them. */
(function (EV) {
  'use strict';
  const D = (EV.D = {});

  D.DT = 1 / 60;
  D.R = 1400;                       /* the valley is a round bowl this wide from its middle */
  /* PLANNED: the year. The sun is the one clock nothing in the valley causes. */
  D.YEAR = 720;
  D.SEASONS = [
    { key: 'spring', name: 'Spring', from: 0, ground: 'spring', rabbits: 6, grow: 0.05 },
    { key: 'summer', name: 'Summer', from: 150, ground: 'summer', rabbits: 18, grow: 0.085 },
    { key: 'autumn', name: 'Autumn', from: 360, ground: 'autumn', rabbits: 8, grow: 0.03 },
    { key: 'winter', name: 'Winter', from: 510, ground: 'winter', rabbits: 0, grow: 0 },
  ];

  D.player = {
    hp: 10, speed: 120, r: 8,
    pouch: 6,
    eatEvery: 24, starveEvery: 9, startMeat: 3,   /* he eats a portion this often; with an empty pouch he loses a heart this often instead */
    /* the spear flies by itself at whatever wild thing stands inside its reach; the reach is drawn on the ground */
    spear: { every: 1.3, range: 110, dmg: 4, speed: 440, r: 9 },
    takeR: 16,                      /* walking this close to meat takes it */
    fireAfter: 0.3,                 /* kneeling this long, the fire is lit */
    healEvery: 1.5, healBy: 2, giveEvery: 0.6, whelpAfter: 1.5, whelpEvery: 5, whelpR: 120,
    burnR: 60, burnEvery: 0.8,      /* what lies this near the fire is burnt to bones, one carcass at a time */
    warmR: 100, warmGrow: 3,        /* pups by the fire grow this many times as fast */
    coatHp: 4,
  };

  /* five things a wolf inherits; each is the mean of two copies, one from each parent */
  D.GENES = ['F', 'S', 'V', 'L', 'H'];
  D.gene = { noise: 0.04, jump: 1 / 10, jumpBy: 0.2 };
  D.wolf = {
    fearD: F => 30 + 200 * F,                       /* how near a man it dares come, fed */
    hGone: 0.85,                                    /* at this hunger no fear is left */
    scale: S => 0.7 + 0.9 * S,
    hp: S => 3 + 9 * S,
    bite: S => (S < 0.5 ? 1 : S < 0.8 ? 2 : 3),
    portions: S => 1 + Math.round(2 * S),
    mealsToBreed: S => (S >= 0.5 ? 2 : 1),
    speed: (V, S) => (80 + 110 * V) * (1.1 - 0.3 * S),
    litter: L => 1 + Math.round(3 * L),
    growTime: L => 12 + 16 * L,
    hunger: (S, V) => (0.7 + 0.6 * S) * (1 + 0.4 * V) / 200,   /* per second; 1 is dead */
    seekAt: 0.35,                   /* from here it looks for food */
    rushD: 45,                      /* when its fear shrinks under this it comes all the way in */
    senseMeat: 420, senseRabbit: 260, senseDeer: 320, senseMan: 700, baitR: 150,
    eatTime: 1, biteEvery: 0.8, biteR: 12, rushBoost: 1.2,
    /* coming in: it sets itself (the tell), springs in a straight line, and stands blown if it lands on grass */
    lungeFrom: 78, crouch: 0.5, lungeSpeed: 300, lungeMax: 190, lead: 0.9, spent: 1.0, again: 1.6,
    scare: 5, scareBy: 50,          /* struck and not killed, it keeps this far outside the spear's reach for a while */
    huntBoost: 1.0, huntFor: 4, huntRest: 5, deerSpeed: 150,
    farFromHome: 900,               /* a fed wolf this far from home uses the nearest den */
    gestate: 6, pupHp: 2, mealHeals: 3, pupSpeed: 0.8,
    hungryDen: 0.6,                 /* a den whose grown wolves average this hungry is called out */
    cap: 520,                       /* PLANNED: a guard for slow phones; litters wait in the den past this */
  };
  D.dog = {
    heel: F => 24 + 110 * F, guard: 70, fedFor: 40, huntAt: 0.4, begAt: 0.3, wildAt: 0.5, quitAt: 0.4,
  };
  D.dens = [
    { name: 'Pine den', a: -0.75, lean: { V: 0.2 }, hue: 0.1 },
    { name: 'Stone den', a: 0.8, lean: { S: 0.2 }, hue: 0.4 },
    { name: 'Low den', a: 2.35, lean: { F: -0.22 }, hue: 0.65 },
    { name: 'Far den', a: 3.9, lean: { L: 0.25 }, hue: 0.9 },
  ];
  D.denR = 950;
  D.founders = { F: 0.6, S: 0.4, V: 0.45, L: 0.4, sd: 0.2 };
  /* PLANNED: the year opens with three lean wolves of the Low den already near, so the first minute is not empty */
  D.opening = { den: 2, n: 3, from: 330, to: 430, h: [0.6, 0.72] };

  D.meat = { rot: 45, bones: 60 };
  D.rabbit = { hp: 1, speed: 128, walk: 26, fleeR: 95, home: 170, portions: 1, burrows: 10 };
  D.deer = { hp: 3, speed: 165, walk: 22, fleeR: 150, portions: 3, herds: 2, herd: 6 };

  /* what the man can come to know; each needs a want felt and the means in hand, and comes to him at a fire */
  D.knacks = {
    coat: { name: 'Hide coat', icon: 'knack_tanning', gear: 'gear_coat', want: 'bites', wantN: 3, means: 'hides', meansN: 3,
      say: 'Bitten once too often, and three hides in hand: a coat of wolf hide. It takes more to bring you down.' },
    thrower: { name: 'Spear-thrower', icon: 'knack_thrower', gear: 'gear_spear', want: 'misses', wantN: 8, means: 'antler', meansN: 1,
      say: 'Too many spears fell short. A hooked antler lengthens the arm: the spear reaches farther, and the ring stands back.' },
    bow: { name: 'Bow', icon: 'knack_bow', gear: 'gear_bow', needs: 'thrower', want: 'swarms', wantN: 4, means: 'sinew', meansN: 8,
      say: 'Four at once, again and again, and one arm is not enough. Sinew strung on bent wood: much quicker.' },
    rack: { name: 'Drying rack', icon: 'knack_drying_rack', want: 'left', wantN: 8, means: 'hides', meansN: 0,
      say: 'Meat left lying because the pouch was full, once too often. Dried, it packs small: the pouch holds more.' },
  };

  D.NAMES = ['Ash', 'Soot', 'Burr', 'Flint', 'Moss', 'Thorn', 'Reed', 'Ember', 'Fern', 'Sedge', 'Rook', 'Tarn', 'Bracken', 'Pip', 'Dusk', 'Hazel',
    'Kite', 'Lark', 'Nettle', 'Oat', 'Pebble', 'Rush', 'Sorrel', 'Teasel', 'Vetch', 'Wisp', 'Yarrow', 'Birch', 'Clay', 'Drift', 'Elm', 'Frost',
    'Gorse', 'Heath', 'Ivy', 'Kelp', 'Loam', 'Marl', 'Bramble', 'Cinder', 'Dapple', 'Echo', 'Fallow', 'Grit', 'Husk', 'Jet', 'Knot', 'Linden',
    'Mist', 'Nub', 'Otter', 'Pitch', 'Quill', 'Rime', 'Slate', 'Tansy', 'Umber', 'Vole', 'Willow', 'Yew'];
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
