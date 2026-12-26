// 달란트 규칙과 상점 물건. 서버와 화면이 함께 쓴다. 가격은 여기서만 바꾸면 된다.

export const RULES = {
  morning: { name: '아침묵상 쓰기', amount: 10, daily: 1 },
  thanks: { name: '감사일기 쓰기', amount: 10, daily: 1 },
  comment: { name: '댓글 쓰기', amount: 2, daily: 10 },
};

const verse = (id, name, text) => ({ id, type: 'verse', name, price: 30, text });
const postcard = (id, name, text) => ({ id, type: 'postcard', name, price: 20, text });

// 종류별 스티커: [그림 이름, 이름, 가격]. 그림은 src/assets/items에 있다
const STICKERS = {
  신앙: [
    ['cross', '십자가', 15], ['bible', '성경책', 15], ['church', '교회', 20], ['pray', '기도 손', 15], ['dove', '비둘기', 20],
    ['sheep', '양', 15], ['candle', '촛불', 15], ['angel', '아기 천사', 20], ['ark', '방주', 20], ['basket', '빵과 물고기', 20],
    ['bell', '종', 15], ['grape', '포도', 10],
  ],
  자연: [
    ['cherry', '벚꽃', 10], ['tulip', '튤립', 10], ['sun', '해바라기', 10], ['bouquet', '꽃다발', 20], ['sprout', '새싹', 10],
    ['clover', '네잎클로버', 10], ['cactus', '선인장', 10], ['rainbow', '무지개', 20], ['sunrise', '해돋이', 15], ['moon', '초승달', 10],
    ['star', '별', 10], ['cloud', '구름', 10],
  ],
  동물: [
    ['dog', '강아지', 15], ['cat', '고양이', 15], ['rabbit', '토끼', 15], ['bear', '곰', 15], ['chick', '병아리', 15],
    ['penguin', '펭귄', 15], ['koala', '코알라', 15], ['panda', '판다', 20], ['fox', '여우', 15], ['squirrel', '다람쥐', 15],
    ['whale', '고래', 20], ['turtle', '거북이', 15], ['bee', '꿀벌', 15], ['butterfly', '나비', 10], ['ladybug', '무당벌레', 10],
  ],
  음식: [
    ['coffee', '커피', 10], ['tea', '찻잔', 10], ['cocoa', '핫초코', 10], ['cake', '딸기 케이크', 15], ['birthday', '생일 케이크', 20],
    ['donut', '도넛', 10], ['icecream', '아이스크림', 10], ['bungeo', '붕어빵', 10], ['gimbap', '김밥', 15], ['tteok', '떡볶이', 15],
    ['riceball', '주먹밥', 10], ['apple', '사과', 10], ['tangerine', '귤', 10], ['strawberry', '딸기', 10], ['peach', '복숭아', 10],
    ['watermelon', '수박', 10],
  ],
  일상: [
    ['letter', '편지', 10], ['umbrella', '우산', 10], ['books', '책 더미', 15], ['shoes', '운동화', 15], ['guitar', '기타', 15],
    ['piano', '피아노', 20], ['bus', '미니버스', 15],
  ],
  축하: [
    ['heart', '하트', 10], ['fingerheart', '손하트', 10], ['thumbs', '엄지척', 10], ['clap', '박수', 10], ['flag', '응원 깃발', 10],
    ['balloon', '풍선', 15], ['medal', '메달', 15], ['crown', '왕관', 15], ['trophy', '트로피', 20], ['popper', '폭죽', 20],
  ],
};
export const GROUPS = Object.keys(STICKERS);

export const ITEMS = [
  ...Object.entries(STICKERS).flatMap(([group, list]) => list.map(([id, name, price]) => ({ id, type: 'sticker', name, price, group }))),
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

// 스티커 등급: 비쌀수록 글에 조금 더 크게 붙는다
export const tier = (item) => (item.price >= 20 ? 3 : item.price >= 15 ? 2 : 1);

export function itemLabel(item) {
  if (item.type === 'sticker') return `${item.name} 스티커`;
  return item.type === 'verse' ? `말씀카드 (${item.name})` : item.name;
}
export const MAX_CARDS = 6;
