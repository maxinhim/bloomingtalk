import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { back } from '../lib/router.js';
import { sermonName } from '../lib/dates.js';
import { errorText, when } from '../lib/format.js';
import { KINDS, SHARE_STATUS, WANT_TEXT } from '../lib/kinds.js';
import { Aff, Avatar, BackHeader, Empty, Failed, Icon, Photo, Segments, ShareBadge, useApp } from '../ui.jsx';
import WriteButton from '../WriteButton.jsx';
import { Cards } from '../Items.jsx';
import { openDirect } from './Chat.jsx';
import { Heading, PostActions, PostAuthor, PostBody } from './PostParts.jsx';

// 전화번호면 눌러서 바로 걸 수 있게 한다
const Contact = ({ text }) => (
  <p className="contact"><span>연락처</span>{/^[\d\s+()-]{8,}$/.test(text) ? <a href={`tel:${text.replace(/[^\d+]/g, '')}`}>{text}</a> : text}</p>
);

export default function Post({ id, tab }) {
  const { me, say } = useApp();
  const [post, setPost] = useState(undefined);
  const [comments, setComments] = useState([]);
  const [failed, setFailed] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const end = useRef(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const [p, c] = await Promise.all([api.getPost(id), api.listComments(id)]);
      setPost(p);
      setComments(c);
    } catch (e) {
      setFailed(e);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function run(action, done) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await action();
      await load();
      done?.(result);
    } catch (e) {
      say(errorText(e));
    }
    setBusy(false);
  }

  const send = (e) => {
    e.preventDefault();
    const body = text.trim();
    if (body) run(() => api.addComment(id, body), ({ earned }) => {
      setText('');
      end.current?.scrollIntoView({ block: 'end' });
      if (earned) say(`달란트 ${earned}개를 받았어요`);
    });
  };

  const fallback = post?.sermon_id ? `board-${post.sermon_id}` : post?.group_id ? `room-${post.group_id}` : post?.kind ?? tab;
  const header = <BackHeader title={post?.preached_on ? sermonName(post.preached_on) : post ? post.group_name ?? KINDS[post.kind].name : ''} fallback={fallback} />;
  if (!post) {
    return <>{header}<main>{failed ? <Failed onRetry={load} /> : post === null && <Empty>삭제되었거나 볼 수 없는 글이에요.</Empty>}</main></>;
  }

  const share = post.kind === 'share';
  const wanted = comments.some((c) => c.mine && c.body === WANT_TEXT);

  const commentForm = (
    <form className={share && !post.mine ? 'bar in' : 'bar'} onSubmit={send}>
      <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" aria-label="댓글" placeholder="댓글을 입력하세요" />
      <button className="send" aria-label="댓글 보내기" disabled={busy}><Icon name="send" /></button>
    </form>
  );

  return (
    <>
      {header}
      <main>
        {share && (
          <>
            <Photo src={post.image} alt={post.title} />
            <div style={{ margin: '20px 0 4px' }}><Heading sticker={post.sticker} title={post.title} big /></div>
            <div className="meta" style={{ margin: '0 0 16px' }}>{!post.mine && <ShareBadge status={post.share_status} />}{post.place && <span>{post.place}</span>}</div>
            {post.contact && <Contact text={post.contact} />}
          </>
        )}
        <PostAuthor post={post} onDeleted={() => back(fallback)} />
        <div className="open"><PostBody post={post} />{!share && <Photo src={post.image} />}</div>
        <Cards ids={post.cards} />
        {share && post.mine && (
          <><p className="lab">나눔 상태</p>
            <Segments options={Object.entries(SHARE_STATUS)} value={post.share_status}
              onChange={(s) => run(() => api.setShareStatus(post.id, s), () => say('나눔 상태를 바꿨어요'))} /></>
        )}
        {share && !post.mine && (
          <div className="want">
            <button className="btn soft" disabled={busy || wanted || post.share_status !== 'open'}
              onClick={() => run(() => api.addComment(id, WANT_TEXT), ({ earned }) => say(earned ? `댓글로 전했어요. 달란트 ${earned}개를 받았어요` : '댓글로 전했어요'))}>
              {post.share_status !== 'open' ? { reserved: '예약된 물건이에요', done: '나눔이 끝났어요' }[post.share_status] : wanted ? '받고 싶다고 전했어요' : '받고 싶어요'}
            </button>
          </div>
        )}
        <PostActions post={post} onChange={(c) => setPost((p) => ({ ...p, ...c }))} onTalk={() => input.current.focus()} onDecorated={load} />
        <h2 className="ch">댓글 {comments.length}</h2>
        {comments.length === 0 && <p className="t" style={{ padding: '14px 0' }}>따뜻한 첫 댓글을 남겨보세요.</p>}
        {comments.map((c) => (
          <div className="cm" key={c.id}>
            <Avatar name={c.author} photo={c.avatar} size="s" />
            <div><b>{c.author}</b><Aff>{c.aff}</Aff> <span className="t">{when(c.created_at)}</span><p className="txt">{c.body}</p></div>
            {(c.mine || me.is_owner) && <button onClick={() => run(() => api.deleteComment(c.id))}>삭제</button>}
          </div>
        ))}
        {share && !post.mine && commentForm}
        <div ref={end} />
      </main>
      <WriteButton board={post.sermon_id} group={post.group_id} />
      {share && !post.mine
        ? <div className="bar"><button className="btn" onClick={() => openDirect(post.author_id, `'${post.title}' 나눔 글을 보고 연락드려요.`)}>채팅하기</button></div>
        : commentForm}
    </>
  );
}
