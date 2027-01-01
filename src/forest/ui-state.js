// 화면이 함께 쓰는 값: 열린 판, 고른 것, 하고 있는 일
export const ui = {
  tryon: null,
  coming: 0,
  balT: 0,
  undo: null,
  card: '',
  sheet: '',
  mode: null,
  typing: false, // 함께 있는 사람에게 할 말을 치는 중
  eyes: null, // 카메라가 나 대신 볼 곳
  first: false, // 처음으로 외형을 꾸미는 중
  sel: null,
  tab: '장식',
  brush: null,
  draft: null,
  aim: null,
  aimAtP: null,
  pen: null,
  tool: '종이',
  brushDirty: 0,
  lastBrush: 'dirt',
  part: '의상',
  sub: { 생김새: '얼굴', 메이크업: '볼', 의상: 'set', 소품: 'hat' },
  fit: {},
  stage: null,
  book: 'folk',
};
