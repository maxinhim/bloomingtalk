// 말씀의숲의 값과 규칙. 서버와 화면(src/forest)이 함께 쓴다. 값은 여기서만 바꾸면 된다.

// 무엇에 달란트가 얼마나 드는지. 여기에 없는 것은 선물로만 받거나 처음부터 가진 것이다
const PRICES = {
  water: { plot: 5, tree: 5 },
  seed: { wheat: 5, garlic: 5, cucumber: 8, bean: 8, melon: 10, grape: 12, flower: 5 },
  plot: { 2: 30, 3: 40, 4: 60, 5: 80, 6: 100, 7: 120 }, // 새로 넓히는 밭의 번호. 두 칸(0, 1)은 처음부터 있다
  land: { 1: 150, 2: 250, 3: 400 },
  kit: { stone: 30, flower: 50, fence: 40 },
  sky: { cherry: 80, sunset: 90, autumn: 90, snow: 100, night: 120 },
  deco: {
    bench: 40, lamp: 40, pinwheel: 40, stump: 40, hay: 40, birdhouse: 45, oillamp: 45, picnic: 50, sandcastle: 50, loaves: 50, bunting: 55, fire: 60, topiary: 60, parasol: 60,
    scarecrow: 60, well: 70, millstone: 70, mushlamp: 70, pond: 80, arch: 90, flowercart: 90, hammock: 110, swing: 120, pergola: 130, rowboat: 160, fountain: 180, booth: 180,
    windmill: 200, bell: 300, greenhouse: 350, lighthouse: 400,
  },
  wear: {
    // 상의, 하의, 한 벌, 신발
    stripe: 40, hearttee: 40, shirt: 50, polo: 50, hoodie: 60, knit: 60, cardigan: 60, vest: 60, blouse: 60, sailor: 70, denim: 90, puffer: 90, varsity: 100,
    shorts: 30, jeans: 40, skirt: 40, jogger: 40, wides: 50, pleat: 50, slacks: 50, longsk: 60, cargo: 60, tutu: 80,
    pajama: 70, dress: 90, overall: 90, farmer: 90, rain: 100, floral: 110, apron: 120, suit: 150, choir: 150, shepherd: 160, twin: 160, hanbok: 180, durumagi: 180, tux: 180,
    baji: 180, linen: 200, gown: 200, sheep: 200, coat: 250,
    sandal: 20, gomu: 30, sneak: 40, mary: 40, loafer: 40, boots: 40, bunnysh: 50, heels: 50, oxford: 50, fur: 60,
    // 모자, 안경, 목, 귀, 등, 손
    sprout: 20, straw: 30, beanie: 30, cap: 30, bucket: 30, ribbon: 30, party: 30, beret: 40, flower: 40, scarf: 40, bunny: 50, bear: 50, chef: 50, santa: 50, olive: 60,
    phones: 60, turban: 60, sunhat: 60, fedora: 70, gat: 90, jokduri: 90, crown: 150,
    round: 30, square: 30, sun: 40, heartg: 50, starg: 50,
    bowtie: 30, tie: 30, kerchief: 30, muffler: 40, jingle: 40, cross: 50, lei: 50, pearls: 60,
    epearl: 30, ehoop: 30, eleaf: 30, estar: 40, eflower: 40,
    pack: 50, satchel: 50, shellb: 80, cape: 90, bfly: 120, guitar: 120, wings: 150,
    icecream: 20, bible: 30, ball: 30, pinwheel: 30, bouquet: 40, basket: 40, net: 40, lantern: 50, crook: 50, doll: 60, lyre: 100,
  },
};
export const priceOf = (kind, key) => (Object.hasOwn(PRICES, kind) && Object.hasOwn(PRICES[kind], key) ? PRICES[kind][key] : 0);

export const HOUR = 3600000;
export const FULL = 3; // 세 번 자라면 열매가 익는다
export const PLOTS = 8; // 땅을 모두 넓혔을 때 밭의 칸 수
export const MSG_MAX = 80; // 내 게시판의 한마디
export const NOTE_MAX = 60; // 포스트잇
export const STICKERS = ['heart', 'tulip', 'pinkfly', 'sheep', 'dove', 'wheat', 'bee', 'whale', 'pinkshell', 'turtle'];
export const PAPERS = 6;
export const PENS = 3;

// 숲에 놀러 온 사람에게 보여주는 것. 염료나 도감처럼 여기에 없는 것은 주인에게만 보낸다
export const SHOWN = ['plots', 'items', 'paths', 'fences', 'sky', 'land', 'tree', 'trees', 'hue', 'tdye', 'paint', 'look', 'board'];

// 밭에서 거둘 칸과 물을 기다리는 칸의 수. until은 물을 준 뒤 한 단계 자라는 때다
export function fieldNews(plots, now) {
  const grown = plots.filter(Boolean).map((p) => ({ s: p.s + (p.until && now >= p.until ? 1 : 0), wet: p.until > now }));
  return { ripe: grown.filter((p) => p.s >= FULL).length, dry: grown.filter((p) => p.s < FULL && !p.wet).length };
}
