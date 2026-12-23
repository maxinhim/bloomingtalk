import { useEffect } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { getItem, itemLabel } from '../../shared/shop.js';
import { Avatar, BackHeader, Empty, Failed, useApp, useLoad } from '../ui.jsx';
import { openBox } from './Shop.jsx';

const place = (a) => (a.post_kind === 'comm' ? '모임' : KINDS[a.post_kind].name);
const TEXT = {
  like: (a) => `님이 내 ${place(a)} 글을 좋아해요`,
  comment: (a) => `님이 내 ${place(a)} 글에 댓글을 남겼어요`,
  reply: (a) => `님이 함께 이야기한 ${place(a)} 글에 댓글을 남겼어요`,
  gift: (a) => `님이 ${getItem(a.item) ? itemLabel(getItem(a.item)) : '선물'}을(를) 선물했어요`,
  apply: (a) => `님이 ${a.group_name}에 가입을 신청했어요`,
  accept: (a) => `님이 ${a.group_name} 가입을 승인했어요`,
};
const open = (a) => {
  if (a.kind === 'gift') openBox();
  else if (a.kind === 'apply') go(`people-${a.group_id}`);
  else if (a.kind === 'accept') go(`room-${a.group_id}`);
  else go(`post-${a.post_id}`);
};

export default function Alerts({ tab }) {
  const { refreshBadges, loadMe } = useApp();
  const { data: alerts, failed, load } = useLoad(api.listAlerts);
  // 가입이 승인되었으면 들어간 모임 목록도 새로 받는다
  useEffect(() => {
    if (!alerts) return;
    refreshBadges();
    if (alerts.some((a) => a.kind === 'accept')) loadMe();
  }, [alerts]);

  return (
    <>
      <BackHeader title="알림" fallback={tab} />
      <main>
        {failed && <Failed onRetry={load} />}
        {alerts?.length === 0 && <Empty>아직 알림이 없어요.</Empty>}
        {alerts?.map((a) => (
          <button key={a.id} className={`al ${a.is_read ? '' : 'new'}`} onClick={() => open(a)}>
            <Avatar name={a.actor} photo={a.avatar} />
            <span><b>{a.actor}</b>{TEXT[a.kind](a)}<span className="t">{when(a.created_at)}</span></span>
          </button>
        ))}
      </main>
    </>
  );
}
