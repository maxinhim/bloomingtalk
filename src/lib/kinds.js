export const KINDS = {
  morning: { name: '아침묵상', icon: 'sun', write: '묵상 쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 묵상']] },
  thanks: { name: '감사일기', icon: 'book', write: '감사일기 쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 일기']] },
  share: { name: '물건나눔', icon: 'gift', write: '나눔 글쓰기', filters: [['all', '전체'], ['community', '공동체'], ['farm', '목장'], ['mine', '내 나눔']] },
};

// 묵상과 감사일기의 공개 범위. label은 글쓰기 화면 위쪽 단추에 보인다
export const AUDIENCE = {
  all: { name: '전체', label: '전체 공개', note: '교인 모두가 볼 수 있어요' },
  community: { name: '공동체', label: '공동체 공개', note: '우리 공동체 사람들만 볼 수 있어요' },
  farm: { name: '목장', label: '목장 공개', note: '우리 목장 사람들만 볼 수 있어요' },
  me: { name: '나만', label: '나만 보기', note: '나만 볼 수 있어요' },
};

export const SHARE_STATUS = { open: '나눔중', reserved: '예약중', done: '나눔완료' };

