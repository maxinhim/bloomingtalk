import { getItem, itemLabel } from '../../shared/shop.js';
import { openBox } from '../screens/Shop.jsx';
import { KINDS } from './kinds.js';
import { go } from './router.js';

// 활동 알림의 문장과, 눌렀을 때 갈 곳
const place = (a) => (a.post_kind === 'comm' ? '모임' : KINDS[a.post_kind].name);
const objectOf = (word) => { // 받침이 있으면 '을', 없으면 '를'
  const last = word.match(/[가-힣](?=[^가-힣]*$)/)?.[0];
  return word + (last && (last.charCodeAt(0) - 0xac00) % 28 ? '을' : '를');
};
const TEXT = {
  like: (a) => `님이 내 ${place(a)} 글을 좋아해요`,
  comment: (a) => `님이 내 ${place(a)} 글에 댓글을 남겼어요`,
  reply: (a) => `님이 함께 이야기한 ${place(a)} 글에 댓글을 남겼어요`,
  gift: (a) => `님이 ${getItem(a.item) ? `${objectOf(itemLabel(getItem(a.item)))} 선물했어요` : '선물을 보냈어요'}`,
  apply: (a) => `님이 ${a.group_name}에 가입을 신청했어요`,
  accept: (a) => `님이 ${a.group_name} 가입을 승인했어요`,
  ride_ask: (a) => `님이 ${a.ride} ${a.item}`,
  ride_plan: (a) => ` ${a.item}`,
  ride_off: () => ' 운행이 취소되었어요',
};
export const alertText = (a) => TEXT[a.kind](a);
// 운행 소식은 보낸 관리자 대신 어떤 운행인지를 앞세운다
export const alertSubject = (a) => ({ ride_plan: a.ride, ride_off: a.item }[a.kind] ?? a.actor);
export const openAlert = (a) => {
  if (a.kind === 'gift') openBox();
  else if (a.kind === 'apply') go(`people-${a.group_id}`);
  else if (a.kind === 'accept') go(`chat-${a.group_id}`);
  else if (a.kind === 'ride_off') go('rides');
  else if (a.ride_id) go(`ride-${a.ride_id}`);
  else go(`post-${a.post_id}`);
};
