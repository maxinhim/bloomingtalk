export const KINDS = {
  morning: { name: '아침묵상', icon: 'sun', write: '묵상 쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 묵상']] },
  thanks: { name: '감사일기', icon: 'book', write: '감사일기 쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 일기']] },
  share: { name: '물건나눔', icon: 'gift', write: '나눔 글쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 나눔']] },
  comm: { name: '커뮤니티', icon: 'people', write: '모임 글쓰기', filters: [['all', '내 모임'], ['farm', '목장'], ['community', '공동체'], ['club', '기타모임']] },
};

export const SHARE_STATUS = { open: '나눔중', reserved: '예약중', done: '나눔완료' };

export const WANT_TEXT = '저 받고 싶어요!';
