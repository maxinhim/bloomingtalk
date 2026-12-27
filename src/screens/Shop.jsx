import { useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { back, go } from '../lib/router.js';
import Chips from '../Chips.jsx';
import { useSwipe } from '../lib/swipe.js';
import { errorText, when } from '../lib/format.js';
import { getItem, GROUPS, itemLabel, ITEMS } from '../../shared/shop.js';
import { Aff, Avatar, BackHeader, Empty, Icon, PeopleFind, Segments, Sheet, SubmitBar, To, useApp, useLoad, useWrong, Wait } from '../ui.jsx';
import { COIN, Goods, ItemArt, Sticker } from '../Items.jsx';

const TABS = [['sticker', '스티커'], ['verse', '말씀카드'], ['box', '보관함']];
const TYPES = TABS.slice(0, 2);
const OWNED = [...TYPES, ['postcard', '엽서']]; // 엽서는 팔지 않지만 전에 산 것은 보관함에 남아 있다
const KIND_NAMES = { morning: '아침묵상', thanks: '감사일기', share: '물건나눔' };

let lastTab = 'sticker';
const lastGroup = { sticker: GROUPS.sticker[0], verse: GROUPS.verse[0] }; // 탭마다 마지막으로 본 갈래
export const openBox = () => { lastTab = 'box'; go('shop'); };

// 카드 어디를 눌러도 to로 간다. children은 어디로 가는지 알려주는 글자다
export const Wallet = ({ label, talent, to, children }) => (
  <button className="wallet" onClick={() => go(to)}><img src={COIN} alt="" /><span><span className="t">{label}</span><b>{talent}</b></span><em>{children}</em></button>
);

// 스티커는 글에 붙었을 때의 모습으로 보여준다
function Preview({ item }) {
  const { me } = useApp();
  if (item.type !== 'sticker') return <div className="view1"><ItemArt item={item} /></div>;
  return (
    <div className="view1">
      <article className="smp">
        <div className="who"><Avatar name={me.name} photo={me.avatar} /><div><b>{me.name}</b><span>{me.aff && `${me.aff} · `}방금</span></div></div>
        <div className="ttl"><h2>글 제목</h2></div>
        <div className="act" aria-hidden="true"><i><Icon name="heart" size={22} /></i><i><Icon name="talk" size={22} /></i><span className="stuck"><span><Sticker id={item.id} /></span></span></div>
      </article>
    </div>
  );
}

// to가 있으면 그 사람에게 보낼 선물을 고르러 온 것이다. 사면 묻지 않고 바로 보내는 화면으로 간다
export default function Shop({ tab: from, to }) {
  const { say } = useApp();
  const tabs = to ? TYPES : TABS; // 가진 것은 이 화면에 오기 전에 이미 보여주었다
  const [tab, setTab] = useState(to && lastTab === 'box' ? 'sticker' : lastTab);
  const [group, setGroup] = useState({ ...lastGroup });
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, failed, load } = useLoad(api.getShop);
  const { data: person } = useLoad(async () => to && api.getProfile(to));
  const close = () => setSheet(null);
  const box = useRef(null);
  const choose = (key) => { lastTab = key; setTab(key); box.current.scrollTop = 0; };
  const swipe = useSwipe(tabs.map(([key]) => key), tab, choose);

  // 이 화면 자리에 보내는 화면을 놓아, 보내고 나면 그 사람의 프로필로 돌아간다
  const give = (item) => { close(); go(to ? `give-${item.id}-${to}` : `give-${item.id}`, { replace: !!to }); };

  async function purchase(item) {
    setBusy(true);
    try {
      await api.buy(item.id);
      if (to) return give(item);
      await load();
      setSheet({ item, step: 'own', bought: true });
    } catch (e) {
      close();
      say(errorText(e));
    }
    setBusy(false);
  }

  async function attach(item, post) {
    close();
    try {
      await (item.type === 'sticker' ? api.stick(post.id, item.id) : api.decorate(post.id, { card: item.id }));
      go(`post-${post.id}`);
      say('글에 붙였어요');
    } catch (e) {
      say(errorText(e));
    }
  }

  const own = data ? ITEMS.filter((x) => data.inventory[x.id] > 0) : [];
  const pick = (item) => setSheet({ item, step: 'buy' });
  const { item, step, bought } = sheet ?? {};
  const short = item && data.talent < item.price;

  return (
    <>
      <BackHeader title={to ? `${person ? `${person.name}님 ` : ''}선물 고르기` : '달란트 상점'} fallback={to ? `person-${to}` : from} />
      <main className="swipe" ref={box} {...swipe}>
        <Wait ready={!!data} failed={failed} onRetry={load} />
        {data && (
          <>
            <Wallet label="내 달란트" talent={data.talent} to="talent">모으는 방법</Wallet>
            <Chips options={tabs} value={tab} onChoose={choose} />
            {GROUPS[tab] && (
              <>
                <Segments options={GROUPS[tab].map((name) => [name, name])} value={group[tab]} onChange={(name) => { lastGroup[tab] = name; setGroup({ ...lastGroup }); }} />
                <Goods items={ITEMS.filter((x) => x.type === tab && x.group === group[tab])} prices onPick={pick} />
              </>
            )}
            {tab === 'box' && (
              <>
                {own.length === 0 && <Empty art="share">보관함이 비어 있어요.<br />스티커나 카드를 사면 여기에 모여요.</Empty>}
                {OWNED.map(([type, name]) => {
                  const items = own.filter((x) => x.type === type);
                  return items.length > 0 && <section key={type}><h2 className="sect">{name}</h2><Goods items={items} counts={data.inventory} onPick={(x) => setSheet({ item: x, step: 'own' })} /></section>;
                })}
                {data.gifts.length > 0 && <h2 className="sect">주고받은 선물</h2>}
                {data.gifts.map((g) => (
                  <div className="got" key={g.id}>
                    <To id={g.other_id} className="nm"><b>{g.other}{g.sent ? '님에게' : '님이'}</b></To> {getItem(g.item) && itemLabel(getItem(g.item))} {g.sent ? '보냄' : '선물'}
                    <span className="t">{when(g.created_at)}</span>{g.body && <p className="txt">{g.body}</p>}
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </main>
      {step === 'buy' && (
        <Sheet key="buy" label={itemLabel(item)} onClose={close}>
          {to ? <div className="view1"><ItemArt item={item} /></div> : <Preview item={item} />}
          <p style={{ padding: 0 }}>{itemLabel(item)}</p>
          <span className="t">{short ? `달란트가 ${item.price - data.talent}개 모자라요` : `${item.price} 달란트 · 사고 나면 ${data.talent - item.price}개 남아요`}</span>
          {short ? <button className="btn" onClick={() => { close(); go('talent'); }}>모으는 방법 보기</button>
            : <button className="btn" disabled={busy} onClick={() => purchase(item)}>구매하기</button>}
          <button className="btn g" onClick={close}>닫기</button>
        </Sheet>
      )}
      {step === 'own' && (
        <Sheet key="own" label={itemLabel(item)} onClose={close}>
          <Preview item={item} />
          <p>{bought ? '구매했어요. 어떻게 쓸까요?' : itemLabel(item)}</p>
          <button className="btn" onClick={() => setSheet({ item, step: 'posts' })}>내 글에 붙이기</button>
          <button className="btn g" onClick={() => give(item)}>선물하기</button>
          <button className="btn g" onClick={close}>{bought ? '보관함에 두기' : '닫기'}</button>
        </Sheet>
      )}
      {step === 'posts' && <PickPost onClose={close} onPick={(p) => attach(item, p)} />}
    </>
  );
}

function PickPost({ onClose, onPick }) {
  const { data, failed, load } = useLoad(async () => {
    const lists = await Promise.all(Object.keys(KIND_NAMES).map((kind) => api.listPosts({ kind, filter: 'mine', count: 8 })));
    return lists.flatMap((l) => l.posts).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);
  });
  return (
    <Sheet label="글 고르기" onClose={onClose}>
      <p>어느 글에 붙일까요?</p>
      <Wait ready={!!data} failed={failed} onRetry={load} />
      {data?.length === 0 && <span className="t">아직 쓴 글이 없어요</span>}
      {data?.length > 0 && (
        <div className="scroll">
          {data.map((p) => (
            <button key={p.id} className="pickpost" onClick={() => onPick(p)}>
              <span>{p.title || p.body || p.items[0] || '사진 글'}</span><span className="t">{KIND_NAMES[p.kind]} · {when(p.created_at)}</span>
            </button>
          ))}
        </div>
      )}
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

export function Give({ itemId, to }) {
  const { say } = useApp();
  const item = getItem(itemId);
  const { data: people, failed, load } = useLoad(api.listCircle);
  const [person, setPerson] = useState(to || null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(person + body);
  const target = people?.find((p) => p.id === person);
  const home = to ? `person-${to}` : 'shop';

  async function send(e) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      await api.gift(target.id, item.id, body);
      say(`${target.name}님에게 선물했어요`);
      back(home);
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  if (!item) return <><BackHeader title="선물하기" fallback="shop" /><main><Empty>없는 물건이에요</Empty></main></>;
  return (
    <>
      <BackHeader title="선물하기" fallback={home} />
      <main>
        <form id="give" onSubmit={send}>
          <div className="view1" style={{ paddingTop: 14 }}><ItemArt item={item} /><span className="t">{itemLabel(item)}</span></div>
          <p className="lab">받는 사람</p>
          <Wait ready={!!people} failed={failed} onRetry={load} />
          {people?.length === 0 && <p className="t">아직 선물할 교인이 없어요.</p>}
          {target && (
            <div className="al chosen">
              <Avatar name={target.name} photo={target.avatar} /><span><b>{target.name}</b><Aff>{target.aff}</Aff></span>
              <button type="button" className="link" autoFocus={person !== to} onClick={() => setPerson(null)}>바꾸기</button>
            </div>
          )}
          {people?.length > 0 && !target && <PeopleFind people={people} onPick={(p) => setPerson(p.id)} />}
          {target && (
            <>
              <label htmlFor="words">함께 보낼 말 (선택)</label>
              <textarea className="f" id="words" rows={3} maxLength={200} placeholder="마음을 전해보세요" value={body} onChange={(e) => setBody(e.target.value)} />
            </>
          )}
        </form>
      </main>
      {target && <SubmitBar form="give" disabled={busy} note={wrong.why()}>{busy ? '보내는 중' : `${target.name}님에게 보내기`}</SubmitBar>}
    </>
  );
}
