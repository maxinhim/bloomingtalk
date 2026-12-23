// 달란트 규칙과 상점 물건. 서버와 화면이 함께 쓴다. 가격은 여기서만 바꾸면 된다.

export const RULES = {
  morning: { name: '아침묵상 쓰기', amount: 10, daily: 1 },
  thanks: { name: '감사일기 쓰기', amount: 10, daily: 1 },
  comment: { name: '댓글 쓰기', amount: 2, daily: 10 },
};

const sticker = (id, name, price) => ({ id, type: 'sticker', name, price });
const verse = (id, name, text) => ({ id, type: 'verse', name, price: 30, text });
const postcard = (id, name, text) => ({ id, type: 'postcard', name, price: 20, text });

export const ITEMS = [
  sticker('heart', '하트', 10), sticker('cherry', '벚꽃', 10), sticker('sprout', '새싹', 10),
  sticker('star', '별', 10), sticker('tulip', '튤립', 10), sticker('sun', '해바라기', 10),
  sticker('pray', '기도 손', 15), sticker('candle', '촛불', 15), sticker('sheep', '양', 15),
  sticker('dove', '비둘기', 20), sticker('rainbow', '무지개', 20), sticker('bouquet', '꽃다발', 20),
  verse('v1', '시편 23편 1절', '여호와는 나의 목자시니\n내가 부족함이 없으리로다'),
  verse('v2', '시편 119편 105절', '주의 말씀은 내 발에 등이요\n내 길에 빛이니이다'),
  verse('v3', '이사야 41장 10절', '두려워 말라\n내가 너와 함께 함이니라'),
  verse('v4', '살전 5장 16-18절', '항상 기뻐하라\n쉬지 말고 기도하라\n범사에 감사하라'),
  postcard('p1', '감사 엽서', '늘 고맙습니다'), postcard('p2', '축하 엽서', '진심으로 축하해요'),
  postcard('p3', '응원 엽서', '오늘도 힘내세요'), postcard('p4', '안부 엽서', '차 한잔해요'),
];

const byId = new Map(ITEMS.map((x) => [x.id, x]));
export const getItem = (id) => byId.get(id);
export const isSticker = (id) => getItem(id)?.type === 'sticker';

// 스티커 등급: 비쌀수록 크고 눈에 띈다
export const tier = (item) => (item.price >= 20 ? 3 : item.price >= 15 ? 2 : 1);

export function itemLabel(item) {
  if (item.type === 'sticker') return `${item.name} 스티커`;
  return item.type === 'verse' ? `말씀카드 (${item.name})` : item.name;
}
export const MAX_CARDS = 6;
