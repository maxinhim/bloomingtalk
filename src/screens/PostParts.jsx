import { useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { errorText, when } from '../lib/format.js';
import { monthDay } from '../lib/dates.js';
import { KINDS } from '../lib/kinds.js';
import { Avatar, Confirm, Icon, Sheet, To, useApp } from '../ui.jsx';
import { Stickers, stickersOf } from '../Items.jsx';
import StickerSheet from './StickerSheet.jsx';
import DecoSheet from './DecoSheet.jsx';

export const Heading = ({ title, big }) => (title ? <div className="ttl"><h2 className={big ? 'big' : ''}>{title}</h2></div> : null);

export function PostBody({ post }) {
  const share = post.kind === 'share';
  return (
    <>
      {!share && <Heading title={post.title} />}
      {post.items.length > 0
        ? <ul className="th">{post.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        : (
          <>
            {post.ref && post.title !== post.ref && <p className="ref">{post.ref}</p>}
            {post.body && <p className="txt">{post.body}</p>}
          </>
        )}
    </>
  );
}

// about은 시간 뒤에 덧붙일 말(묵상이 올라온 설교). inProfile이면 글마다 이름을 되풀이하지 않고 글 종류와 시간만 한 줄로 적는다
export function PostAuthor({ post, about, inProfile, onDeleted, onDecorated }) {
  const { me, say, refreshBadges } = useApp();
  const [sheet, setSheet] = useState(null);
  const name = post.author;
  const seen = `${when(post.created_at)}${post.day ? ` · ${monthDay(post.day)} 글` : ''}${{ community: ' · 공동체만', farm: ' · 목장만', me: ' · 나만 보기' }[post.audience] ?? ''}${about ? ` · ${about}` : ''}`;

  async function remove() {
    try {
      await api.deletePost(post.id);
      setSheet(null);
      say(post.paid ? `삭제했어요. 달란트 ${post.paid}개가 빠졌어요` : '삭제했어요');
      if (post.paid) refreshBadges();
      onDeleted();
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <div className="who">
      {inProfile ? <div className="kind"><span><b>{KINDS[post.kind].name}</b> · {seen}</span></div> : (
        <To id={post.author_id}>
          <Avatar name={name} photo={post.avatar} />
          <div><b>{name}</b><span>{post.aff && `${post.aff} · `}{seen}</span></div>
        </To>
      )}
      {(post.mine || me.is_owner) && <button className="ic" aria-label="글 메뉴" onClick={() => setSheet('menu')}><Icon name="more" /></button>}
      {sheet === 'menu' && (
        <Sheet label="글 메뉴" onClose={() => setSheet(null)}>
          {post.mine && <button className="btn g" onClick={() => go(`edit-${post.id}`)}>수정하기</button>}
          {post.mine && <button className="btn g" onClick={() => setSheet('deco')}>스티커·카드 붙이기</button>}
          <button className="btn g on" onClick={() => setSheet('delete')}>삭제하기</button>
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'deco' && <DecoSheet key="deco" post={post} onClose={() => setSheet(null)} onDone={onDecorated} />}
      {sheet === 'delete' && (
        <Confirm label="삭제 확인" note={`댓글도 함께 지워지고 되돌릴 수 없어요.${post.paid ? ` 이 글로 받은 달란트 ${post.paid}개도 빠져요.` : ''}`} ok="삭제하기" danger onOk={remove} onClose={() => setSheet(null)}>이 글을 삭제할까요?</Confirm>
      )}
    </div>
  );
}

export function PostActions({ post, onChange, onTalk }) {
  const { say, refreshBadges } = useApp();
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null);
  const stuck = stickersOf(post);

  async function like() {
    if (busy) return;
    setBusy(true);
    const on = !post.liked;
    onChange({ liked: on, like_count: post.like_count + (on ? 1 : -1) });
    try {
      await api.setLike(post.id, on);
      if (!post.mine) refreshBadges();
    } catch (e) {
      onChange({ liked: post.liked, like_count: post.like_count });
      say(errorText(e));
    }
    setBusy(false);
  }

  // 글 내용은 넣지 않고 주소만 보낸다. 받은 사람은 로그인해야 볼 수 있다
  async function share() {
    const url = `${window.location.origin}/#post-${post.id}`;
    try {
      if (navigator.share) return void await navigator.share({ url });
      await navigator.clipboard.writeText(url);
      say('글 주소를 복사했어요');
    } catch (e) {
      if (e.name !== 'AbortError') say('공유하지 못했어요');
    }
  }

  return (
    <div className="act">
      <button className={post.liked ? 'on' : ''} aria-pressed={post.liked} aria-label={`좋아요 ${post.like_count}개`} onClick={like}>
        <Icon name="heart" size={22} />{post.like_count || ''}
      </button>
      <button aria-label={`댓글 ${post.comment_count}개`} onClick={onTalk}><Icon name="talk" size={22} />{post.comment_count || ''}</button>
      <button aria-label="스티커 붙이기" onClick={() => setSheet('pick')}><Icon name="deco" size={22} /></button>
      {post.audience !== 'me' && <button aria-label="공유하기" onClick={share}><Icon name="share" size={20} /></button>}
      {stuck.length > 0 && <button className="stuck" aria-label={`붙은 스티커 ${stuck.length}개 보기`} onClick={() => setSheet('list')}><Stickers list={stuck} /></button>}
      {sheet && <StickerSheet post={post} start={sheet} onChange={onChange} onClose={() => setSheet(null)} />}
    </div>
  );
}
