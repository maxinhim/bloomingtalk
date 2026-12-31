// 달란트를 모으는 규칙. 서버와 화면이 함께 쓴다. 쓰는 값은 shared/forest.js에 있다.

// daily는 하루에 받는 횟수. 없으면 횟수 제한이 없고, 되돌리면 받은 만큼 도로 빠진다
export const RULES = {
  morning: { name: '아침묵상 쓰기', amount: 10, daily: 1 },
  thanks: { name: '감사일기 쓰기', amount: 10, daily: 1 },
  comment: { name: '댓글 쓰기', amount: 2, daily: 10 },
  like: { name: '다른 사람 글에 좋아요', amount: 1, hint: '해제하면 다시 빠져요' },
};

export const LOG_PAGE = 30; // 달란트 내역을 한 번에 불러오는 수
