// 달란트를 모으는 규칙. 서버와 화면이 함께 쓴다. 쓰는 값은 shared/forest.js에 있다.

// daily는 하루에 받는 횟수. 없으면 여기서는 세지 않는다. 좋아요는 되돌리면 도로 빠지고, 숲에서 받는 것은 server/forest.js가 막는다.
// given은 다른 사람이 글을 쓰면 저절로 받는 것이다. 글쓴이마다 종류별로 하루 첫 글에만 나눈다 (server/wallet.js의 shareTalent)
export const RULES = {
  morning: { name: '아침묵상 쓰기', amount: 50, daily: 1 },
  thanks: { name: '감사일기 쓰기', amount: 50, daily: 1 },
  comment: { name: '댓글 쓰기', amount: 2, daily: 10 },
  like: { name: '다른 사람 글에 좋아요', amount: 1, hint: '해제하면 다시 빠져요' },
  water: { name: '이웃 숲에 비료 주기', amount: 2, hint: '이웃마다 하루에 세 번, 모두 30번까지 받아요' },
  crop: { name: '성경 인물에게 작물 주기', amount: 10, hint: '원하는 작물을 주면 받아요' },
  balloon: { name: '선물 풍선 누르기', amount: 10, hint: '하루에 한 번쯤 숲에 날아와요' },
  farm: { name: '목장 식구의 글', amount: 2, given: true, hint: '목장 식구가 묵상이나 감사일기를 쓰면 받아요' },
  community: { name: '공동체 식구의 글', amount: 1, given: true, hint: '다른 목장 식구가 묵상이나 감사일기를 쓰면 받아요' },
};

export const LOG_PAGE = 30; // 달란트 내역을 한 번에 불러오는 수
