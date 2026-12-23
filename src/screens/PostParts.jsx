import { useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { errorText, when } from '../lib/format.js';
import { Aff, Avatar, Icon, Sheet, useApp } from '../ui.jsx';
import { Sticker } from '../Items.jsx';
import DecoSheet from './DecoSheet.jsx';

export const Heading = ({ sticker, title, big }) => ((sticker || title) ? (
  <div className="ttl"><Sticker id={sticker} />{title && <h2 className={big ? 'big' : ''} style={big && { margin: 0 }}>{title}</h2>}</div>
) : null);

export function PostBody({ post, clamp }) {
  const share = post.kind === 'share';
  // 제목이 없는 글에 스티커가 있으면 말씀 구절을 제목으로 쓴다
  const title = post.title || (post.sticker ? post.ref : '');
  return (
    <>
      {!share && <Heading sticker={post.sticker} title={title} />}
      {post.kind === 'thanks'
        ? <ul className="th">{post.items.map((x, i) => <li key={i}><Icon name="heart" size={16} /><span>{x}</span></li>)}</ul>
        : (
          <>
            {post.ref && (share || title !== post.ref) && <p className="ref">{post.ref}</p>}
            {post.body && <p className={`txt ${clamp ? 'clamp' : ''}`}>{post.body}</p>}
          </>
        )}
    </>
  );
}

export function PostAuthor({ post, showBoard, onDeleted }) {
  const { me, say } = useApp();
  const [sheet, setSheet] = useState(null);
  const name = post.author;

  async function remove() {
    try {
      await api.deletePost(post.id);
      setSheet(null);
      say('삭제했어요');
      onDeleted();
    } catch (e) {
      say(errorText(e));
    }
  }

  return (
    <div className="who">
      <Avatar name={name} />
      <div><b>{name}</b><Aff>{post.aff}</Aff><span>{when(post.created_at)}{post.is_private && ' · 나만 보기'}{showBoard && post.preached_on && ` · ${sermonName(post.preached_on)}`}</span></div>
      {(post.mine || me.is_owner) && <button className="ic" aria-label="글 메뉴" onClick={() => setSheet('menu')}><Icon name="more" /></button>}
      {sheet === 'menu' && (
        <Sheet label="글 메뉴" onClose={() => setSheet(null)}>
          {post.mine && <button className="btn g" onClick={() => go(`edit-${post.id}`)}>수정하기</button>}
          <button className="btn g on" onClick={() => setSheet('delete')}>삭제하기</button>
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'delete' && (
        <Sheet key="delete" label="삭제 확인" onClose={() => setSheet(null)}>
          <p>이 글을 삭제할까요?</p>
          <button className="btn g" onClick={() => setSheet(null)}>취소</button>
          <button className="btn" onClick={remove}>삭제</button>
        </Sheet>
      )}
    </div>
  );
}

export function PostActions({ post, onChange, onTalk, onDecorated }) {
  const { say } = useApp();
  const [busy, setBusy] = useState(false);
  const [deco, setDeco] = useState(false);

  async function like() {
    if (busy) return;
    setBusy(true);
    const on = !post.liked;
    onChange({ liked: on, like_count: post.like_count + (on ? 1 : -1) });
    try {
      await api.setLike(post.id, on);
    } catch (e) {
      onChange({ liked: post.liked, like_count: post.like_count });
      say(errorText(e));
    }
    setBusy(false);
  }

  return (
    <div className="act">
      <button className={post.liked ? 'on' : ''} aria-pressed={post.liked} aria-label={`좋아요 ${post.like_count}개`} onClick={like}>
        <Icon name="heart" size={25} />{post.like_count || ''}
      </button>
      <button aria-label={`댓글 ${post.comment_count}개`} onClick={onTalk}><Icon name="talk" size={25} />{post.comment_count || ''}</button>
      {post.mine && <button className="dk" onClick={() => setDeco(true)}><Icon name="deco" size={23} />꾸미기</button>}
      {deco && <DecoSheet post={post} onClose={() => setDeco(false)} onDone={onDecorated} />}
    </div>
  );
}
