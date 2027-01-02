// 말씀의숲의 값과 규칙. 서버와 화면(src/forest)이 함께 쓴다. 값은 여기서만 바꾸면 된다.

// 무엇에 달란트가 얼마나 드는지. 여기에 없는 것은 선물로만 받거나 처음부터 가진 것이다
const PRICES = {
  water: { plot: 5, tree: 5 },
  seed: { potato: 5, onion: 5, cucumber: 8, tomato: 8, berry: 10, grape: 12, flower: 5 },
  bait: { worm: 5, shrimp: 5, clam: 5, weed: 5, anchovy: 5, dough: 5 }, // 낚시 한 번에 하나씩 쓴다
  plot: { 2: 10, 3: 10, 4: 20, 5: 25, 6: 30, 7: 35 }, // 새로 넓히는 밭의 번호. 두 칸(0, 1)은 처음부터 있다
  land: { 1: 45, 2: 75, 3: 120 },
  kit: { stone: 10, flower: 15, fence: 10 },
  sky: { cherry: 25, sunset: 25, autumn: 25, snow: 30, night: 35 },
  deco: {
    bench: 10,
    lamp: 10,
    pinwheel: 10,
    stump: 10,
    hay: 10,
    birdhouse: 15,
    oillamp: 15,
    picnic: 15,
    sandcastle: 15,
    loaves: 15,
    bunting: 15,
    fire: 20,
    topiary: 20,
    parasol: 20,
    scarecrow: 20,
    well: 20,
    millstone: 20,
    mushlamp: 20,
    pond: 25,
    arch: 25,
    flowercart: 25,
    hammock: 35,
    swing: 35,
    pergola: 40,
    rowboat: 50,
    fountain: 55,
    booth: 55,
    windmill: 60,
    bell: 90,
    greenhouse: 105,
    lighthouse: 120,
  },
  wear: {
    // 상의, 하의, 한 벌, 신발
    stripe: 10,
    hearttee: 10,
    shirt: 15,
    polo: 15,
    hoodie: 20,
    knit: 20,
    cardigan: 20,
    vest: 20,
    blouse: 20,
    sailor: 20,
    denim: 25,
    puffer: 25,
    varsity: 30,
    shorts: 10,
    jeans: 10,
    skirt: 10,
    jogger: 10,
    wides: 15,
    pleat: 15,
    slacks: 15,
    longsk: 20,
    cargo: 20,
    tutu: 25,
    pajama: 20,
    dress: 25,
    overall: 25,
    farmer: 25,
    rain: 30,
    floral: 35,
    apron: 35,
    suit: 45,
    choir: 45,
    shepherd: 50,
    twin: 50,
    hanbok: 55,
    durumagi: 55,
    tux: 55,
    baji: 55,
    linen: 60,
    gown: 60,
    sheep: 60,
    coat: 75,
    sandal: 5,
    gomu: 10,
    sneak: 10,
    mary: 10,
    loafer: 10,
    boots: 10,
    bunnysh: 15,
    heels: 15,
    oxford: 15,
    fur: 20,
    // 모자, 안경, 목, 귀, 등, 손
    sprout: 5,
    straw: 10,
    beanie: 10,
    cap: 10,
    bucket: 10,
    ribbon: 10,
    party: 10,
    beret: 10,
    flower: 10,
    scarf: 10,
    bunny: 15,
    bear: 15,
    chef: 15,
    santa: 15,
    olive: 20,
    phones: 20,
    turban: 20,
    sunhat: 20,
    fedora: 20,
    gat: 25,
    jokduri: 25,
    crown: 45,
    round: 10,
    square: 10,
    sun: 10,
    heartg: 15,
    starg: 15,
    bowtie: 10,
    tie: 10,
    kerchief: 10,
    muffler: 10,
    jingle: 10,
    cross: 15,
    lei: 15,
    pearls: 20,
    epearl: 10,
    ehoop: 10,
    eleaf: 10,
    estar: 10,
    eflower: 10,
    pack: 15,
    satchel: 15,
    shellb: 25,
    cape: 25,
    bfly: 35,
    guitar: 35,
    wings: 45,
    icecream: 5,
    bible: 10,
    ball: 10,
    pinwheel: 10,
    bouquet: 10,
    basket: 10,
    net: 10,
    lantern: 15,
    crook: 15,
    doll: 20,
    lyre: 30,
  },
};
export const priceOf = (kind, key) => (Object.hasOwn(PRICES, kind) && Object.hasOwn(PRICES[kind], key) ? PRICES[kind][key] : 0);

// 사고 나서도 남아 있어 환불할 수 있는 것. 씨앗과 물과 미끼는 쓰고 나면 없어진다
export const lasts = (kind, key) => kind !== 'water' && kind !== 'bait' && (kind !== 'seed' || key === 'flower');

export const HOUR = 3600000;
export const FULL = 3; // 세 번 자라면 열매가 익는다
export const PLOTS = 8; // 땅을 모두 넓혔을 때 밭의 칸 수
export const MSG_MAX = 80; // 내 게시판의 한마디
export const PRAY_MAX = 200; // 내 게시판의 기도제목
export const TALK_MAX = 60; // 숲에 함께 있는 사람에게 하는 말
export const WATERS = 3; // 한 이웃의 숲에 하루에 비료를 주는 횟수
export const WATERS_ALL = 30; // 모든 이웃의 숲을 더해 하루에 비료를 주는 횟수
// 오늘 이 숲에 준 횟수와 모두 더한 횟수로, 더 줄 수 없는 까닭. 더 줄 수 있으면 null이다
export const fedUp = (waters, total) => total >= WATERS_ALL ? 'forest_fed_all' : waters >= WATERS ? 'forest_watered' : null;
export const FIRE = { step: 2, goal: 10, time: HOUR / 2 }; // 모닥불: 한 번에 보태는 달란트, 피우는 데 드는 달란트, 타는 시간
export const NOTE_MAX = 60; // 포스트잇
export const STICKERS = ['heart', 'tulip', 'pinkfly', 'sheep', 'dove', 'berry', 'bee', 'whale', 'pinkshell', 'turtle'];
export const PAPERS = 6;
export const PENS = 3;

// 숲에 놀러 온 사람에게 보여주는 것. 염료나 도감처럼 여기에 없는 것은 주인에게만 보낸다
export const SHOWN = ['plots', 'items', 'paths', 'fences', 'sky', 'land', 'tree', 'trees', 'hue', 'tdye', 'paint', 'look', 'board', 'spots'];

// 밭에서 거둘 칸과 물을 기다리는 칸의 수. until은 물을 준 뒤 한 단계 자라는 때다
export function fieldNews(plots, now) {
  const grown = plots.filter(Boolean).map((p) => ({ s: p.s + (p.until && now >= p.until ? 1 : 0), wet: p.until > now }));
  return { ripe: grown.filter((p) => p.s >= FULL).length, dry: grown.filter((p) => p.s < FULL && !p.wet).length };
}
