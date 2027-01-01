// 달란트를 모으는 규칙. 서버와 화면이 함께 쓴다. 쓰는 값은 shared/forest.js에 있다.

// daily는 하루에 받는 횟수. 없으면 여기서는 세지 않는다. 좋아요는 되돌리면 도로 빠지고, 숲에서 받는 것은 server/forest.js가 막는다
export const RULES = {
  morning: { name: '아침묵상 쓰기', amount: 10, daily: 1 },
  thanks: { name: '감사일기 쓰기', amount: 10, daily: 1 },
  comment: { name: '댓글 쓰기', amount: 2, daily: 10 },
  like: { name: '다른 사람 글에 좋아요', amount: 1, hint: '해제하면 다시 빠져요' },
  water: { name: '이웃 숲에 물 주기', amount: 2, hint: '이웃마다 하루에 한 번씩 받아요' },
  crop: { name: '성경 인물에게 작물 주기', amount: 10, hint: '원하는 작물을 주면 받아요' },
  balloon: { name: '선물 풍선 누르기', amount: 10, hint: '하루에 한 번쯤 숲에 날아와요' },
};

export const LOG_PAGE = 30; // 달란트 내역을 한 번에 불러오는 수
