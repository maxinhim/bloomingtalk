export function when(iso) {
  const at = new Date(iso);
  const min = Math.floor((Date.now() - at) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  if (min < 1440) return `${Math.floor(min / 60)}시간 전`;
  if (min < 10080) return `${Math.floor(min / 1440)}일 전`;
  const year = at.getFullYear() === new Date().getFullYear() ? '' : `${at.getFullYear()}년 `;
  return `${year}${at.getMonth() + 1}월 ${at.getDate()}일`;
}

// '2026-12-20' -> '26년 12월 20일'
export function boardName(date) {
  const [y, m, d] = date.split('-');
  return `${y.slice(2)}년 ${+m}월 ${+d}일`;
}

export function isThisWeek(date) {
  const [y, m, d] = date.split('-').map(Number);
  const now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
  return days >= 0 && days < 7;
}

export const clock = (iso) => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
export const dayName = (iso) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

const MESSAGES = {
  bad_login: '이메일 또는 비밀번호가 맞지 않아요.',
  bad_password: '지금 비밀번호가 맞지 않아요.',
  bad_email: '이메일 주소를 확인해주세요.',
  email_exists: '이미 가입한 이메일이에요. 로그인해주세요.',
  weak_password: '비밀번호를 8자 이상으로 만들어주세요.',
  farm_required: '공동체와 목장을 골라주세요.',
  too_many: '여러 번 시도했어요. 15분 뒤에 다시 해주세요.',
  invalid: '입력한 내용을 확인해주세요.',
  duplicate: '같은 이름이나 날짜가 이미 있어요.',
  in_use: '연결된 글이나 교인이 있어 삭제할 수 없어요.',
  has_members: '소속된 교인이 있어요. 다른 목장으로 옮긴 뒤 삭제해주세요.',
  has_org: '이미 편성이 들어 있어요.',
  gone: '삭제되었거나 볼 수 없어요.',
  forbidden: '권한이 없어요.',
  not_member: '모임에 들어온 사람만 할 수 있어요.',
  poor: '달란트가 모자라요.',
  no_item: '보관함에 없는 물건이에요.',
  too_many_cards: '한 글에 6개까지 붙일 수 있어요.',
  bad_photo: '이 사진은 올릴 수 없어요.',
  photo_gone: '사진을 다시 골라주세요.',
  signed_out: '다시 로그인해주세요.',
  no_db: '아직 데이터베이스가 준비되지 않았어요.',
  db_limit: '이번 달 무료 사용량을 모두 썼어요. 관리자에게 알려주세요.',
};

export const errorText = (e) => MESSAGES[e?.code] ?? '연결이 원활하지 않아요. 잠시 후 다시 시도해주세요.';
