import { getItem, itemLabel } from '../../shared/shop.js';
import { openBox } from '../screens/Shop.jsx';
import { objectOf } from './format.js';
import { KINDS } from './kinds.js';
import { go } from './router.js';

// 활동 알림의 문장과, 눌렀을 때 갈 곳
const place = (a) => (a.post_kind === 'comm' ? '모임' : KINDS[a.post_kind].name);
const TEXT = {
  like: (a) => `님이 내 ${place(a)} 글을 좋아해요`,
  comment: (a) => `님이 내 ${place(a)} 글에 댓글을 남겼어요`,
  reply: (a) => `님이 함께 이야기한 ${place(a)} 글에 댓글을 남겼어요`,
  gift: (a) => `님이 ${getItem(a.item) ? `${objectOf(itemLabel(getItem(a.item)))} 선물했어요` : '선물을 보냈어요'}`,
  sticker: (a) => `님이 내 ${place(a)} 글에 ${getItem(a.item) ? objectOf(itemLabel(getItem(a.item))) : '스티커를'} 붙였어요`,
  apply: (a) => `님이 ${a.group_name}에 가입을 신청했어요`,
  accept: (a) => `님이 ${a.group_name} 가입을 승인했어요`,
  ride_ask: (a) => `님이 ${a.ride} ${a.item}`,
  ride_plan: (a) => ` ${a.item}`,
  ride_off: () => ' 운행이 취소되었어요',
  poll_new: () => ' 투표가 올라왔어요',
  poll_end: (a) => ` ${a.item}`,
  forest_note: () => '님이 내 숲의 게시판에 포스트잇을 붙였어요',
  forest_thanks: () => '님이 내 포스트잇에 고마운 마음을 전했어요',
};
export const alertText = (a) => TEXT[a.kind]?.(a) ?? '님의 새 소식이 있어요';
// 운행과 투표 소식은 보낸 관리자 대신 어떤 운행이나 투표인지를 앞세운다
export const alertSubject = (a) => ({ ride_plan: a.ride, ride_off: a.item, poll_new: a.poll, poll_end: a.poll }[a.kind] ?? a.actor);
export const openAlert = (a) => {
  if (a.kind === 'gift') openBox();
  else if (a.kind === 'apply') go(`people-${a.group_id}`);
  else if (a.kind === 'accept') go(`chat-${a.group_id}`);
  else if (a.kind === 'ride_off') go('rides');
  else if (a.ride_id) go(`ride-${a.ride_id}`);
  else if (a.poll_id) go(`poll-${a.poll_id}`);
  else if (a.kind === 'forest_note') go('forest');
  else if (a.kind === 'forest_thanks') go(`forest-${a.actor_id}`);
  else go(`post-${a.post_id}`);
};
