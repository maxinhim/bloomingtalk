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

export const clock = (iso) => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
export const dayName = (iso) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

// 받침이 있으면 '을', 없으면 '를'을 붙인다
export const objectOf = (word) => {
  const last = word.match(/[가-힣](?=[^가-힣]*$)/)?.[0];
  return word + (last && (last.charCodeAt(0) - 0xac00) % 28 ? '을' : '를');
};

const MESSAGES = {
  bad_login: '이메일 또는 비밀번호가 맞지 않아요',
  bad_password: '지금 비밀번호가 맞지 않아요',
  bad_code: '가입 코드가 맞지 않아요. 교회 관리자에게 확인해주세요.',
  bad_code_form: '가입 코드는 4~20자로 정해주세요',
  bad_email: '이메일 주소를 확인해주세요',
  email_exists: '이미 가입한 이메일이에요. 로그인해주세요.',
  weak_password: '비밀번호를 8자 이상으로 만들어주세요',
  farm_required: '소속을 골라주세요. 교육부서의 교역자는 대표 관리자가 지정해요.',
  too_many: '여러 번 시도했어요. 15분 뒤에 다시 해주세요.',
  invalid: '입력한 내용을 확인해주세요',
  duplicate: '같은 이름이나 날짜가 이미 있어요',
  in_use: '연결된 글이나 교인이 있어 삭제할 수 없어요',
  has_members: '소속된 교인이 있어요. 다른 목장으로 옮긴 뒤 삭제해주세요.',
  has_posts: '글이나 대화가 남아 있어 대표 관리자만 삭제할 수 있어요',
  has_org: '이미 편성이 들어 있어요',
  gone: '삭제되었거나 볼 수 없어요',
  forbidden: '권한이 없어요',
  owner_only: '교육부서의 교역자는 대표 관리자만 바꿀 수 있어요',
  not_member: '모임에 들어온 사람만 할 수 있어요',
  poor: '달란트가 모자라요',
  bad_photo: '이 사진은 올릴 수 없어요',
  too_many_photos: '사진이 너무 많아요. 몇 장을 빼고 다시 올려주세요.',
  bad_day: '글 날짜는 오늘이나 어제로만 정할 수 있어요',
  photo_gone: '사진을 다시 골라주세요',
  ride_closed: '신청이 마감되었어요',
  ride_past: '지난 날짜의 운행이에요',
  ride_taken: '다른 분이 먼저 운행하기로 했어요',
  ride_driving: '이미 다른 차량을 운행하기로 했어요',
  ride_no_need: '운행자를 찾지 않는 차량이에요',
  ask_stale: '그사이 신청이 바뀌었어요. 다시 확인해주세요.',
  ride_stale: '다른 관리자가 먼저 시간표를 고쳤어요. 새로 불러온 뒤 다시 고쳐주세요.',
  poll_closed: '이미 끝난 투표예요',
  poll_changed: '그사이 투표 항목이 바뀌었어요. 다시 골라주세요.',
  poll_voted: '이미 표를 받은 항목이나 투표 방식은 바꿀 수 없어요',
  poll_full: '항목은 20개까지 넣을 수 있어요',
  poll_options: '항목을 2개에서 20개까지 넣어주세요',
  poll_end_past: '종료 시간을 지금보다 뒤로 정해주세요',
  forest_closed: '말씀의숲은 아직 준비하고 있어요',
  forest_moved: '다른 기기에서 가꾼 숲을 불러왔어요',
  forest_fed_all: '오늘 줄 수 있는 비료 30번을 다 주었어요. 내일 다시 줄 수 있어요',
  forest_watered: '이 숲에는 오늘 비료를 다 주었어요. 다른 이웃의 숲에는 줄 수 있어요',
  forest_lit: '모닥불이 이미 타고 있어요',
  forest_no_item: '그 소품이 소지품에 없어요',
  forest_no_refund: '이미 환불했거나 선물로 받은 것이에요',
  forest_full: '숲이 가득 차서 저장하지 못했어요. 소품을 조금 넣어 두고 다시 해주세요.',
  signed_out: '다시 로그인해주세요',
  no_db: '아직 데이터베이스가 준비되지 않았어요',
  db_limit: '이번 달 무료 사용량을 모두 썼어요. 관리자에게 알려주세요.',
};

export const errorText = (e) => MESSAGES[e?.code] ?? (navigator.onLine ? '연결이 원활하지 않아요. 잠시 후 다시 시도해주세요.' : '인터넷이 끊겨 있어요. 연결을 확인하고 다시 해주세요.');

// 이메일에서 무엇이 빠졌는지. 문제가 없으면 빈 글
export function emailProblem(email) {
  if (!email) return '이메일을 적어주세요';
  if (/\s/.test(email)) return '이메일에 빈칸이 있어요. 빈칸을 지워주세요.';
  if (!email.includes('@')) return '이메일에 @가 빠졌어요. 예: example@email.com';
  if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) return '이메일 주소를 끝까지 적어주세요. 예: example@email.com';
  return '';
}
export const passwordProblem = (password) => (!password ? '비밀번호를 적어주세요' : password.length < 8 ? `비밀번호를 8자 이상으로 적어주세요. 지금 ${password.length}자예요.` : '');
