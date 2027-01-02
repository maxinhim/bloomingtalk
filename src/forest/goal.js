import { FULL } from '../../shared/forest.js';
import { A } from './actions.js';
import { nearCrit } from './creatures.js';
import { canGive, guestE } from './folk.js';
import { churchE, growing, rest } from './forest.js';
import { CRIT, DECO, DYE, FOLK } from './models.js';
import { ents } from './scene.js';
import { away, D, gaveToday, ITEM, josa, MUSTN, S } from './state.js';
import { net } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';

// 이웃 숲에서는 비료를 주거나 색 꽃에서 염료를 얻는다
function awayGoal() {
  const dye = !gaveToday().includes(away.id) && gaveToday().length < 3 && D.items.find((i) => i.t === 'flower' && i.c !== 'white');
  if (!away.watered && D.plots.some(growing))
    return [dye ? '비료를 주거나 염료를 얻어 가세요' : '작물에 비료를 주어 빨리 키워 주세요', () => ents.find((e) => e.layer === 'plot' && e.tag), null, th.sack()];
  return dye ? ['색 꽃을 눌러 염료를 얻어 가세요', () => ents.find((e) => e.item === dye), null, th.flower(dye.c)] : null;
}

// 지금 하면 좋은 일 하나만 알려 준다: [말, 갈 곳, 할 일, 그림]
export function goal() {
  if (away) return awayGoal();
  const first = () => ents.find((e) => e.layer === 'plot' && S.plots[e.i]), i = S.plots.findIndex((p) => p), p = S.plots[i];
  if (S.step === 4 && (S.box.potato || 0) >= 3) S.step = 5;
  if (S.step === 0 || (S.step < 5 && !p)) return ['빈 밭을 눌러 감자를 심어 보세요', () => ents.find((e) => e.layer === 'plot'), null, th.crop('potato')];
  if (S.step === 1) return ['씨앗에 물을 주세요', first, null, th.can()];
  if (S.step === 2) return ['예배당에서 묵상을 써 보세요', churchE, null, th.church()];
  if (S.step === 3) {
    return DYE.some((c) => c !== 'white' && S.dyes[c] > 0)
      ? ['흰 꽃을 눌러 물들여 보세요', () => ents.find((e) => e.item?.t === 'flower'), null, th.flower('white')]
      : ['나비에게 다가가 몸을 대 보세요', nearCrit, null, th.crit('yellowfly')];
  }
  if (S.step === 4) {
    return p.s >= FULL
      ? ['다 익었어요. 거두어 주세요', first, null, th.crop(p.k)]
      : rest(p)
      ? ['작물이 자라는 동안 둘러보세요', null, null, th.grown(p.k, p.s)]
      : ['물방울이 뜬 밭에 물을 주세요', first, null, th.can()];
  }
  if (S.step === 5) return ['룻에게 감자를 주세요', () => ents.find((e) => e.k === 'ruth'), null, th.folk('ruth')];
  if (S.step === 6) return ['룻의 선물을 숲에 놓아 보세요', null, () => A.put('sheaf'), th.deco('sheaf')];
  const nw = net.notes.filter((n) => n.x).length;
  if (nw) return [`게시판에 새 글이 ${nw}개 있어요`, null, () => A.board(), th.board(S.paint.board, 3)];
  const g = S.folk[S.guest.k];
  if (canGive() && guestE()) return [`${FOLK[S.guest.k].name}에게 ${josa(ITEM(g.q.k), '을', '를')} 줄 수 있어요`, guestE, null, th.folk(S.guest.k)];
  const n = Object.keys(FOLK).find((k) => !S.folk[k] && FOLK[k].need);
  if (n) {
    const d = FOLK[n].need, who = josa(FOLK[n].name, '이', '가'), c = S.items.filter((i) => i.t === 'flower').length;
    return [
      d === 'rain'
        ? `글을 써서 단비가 내리면 ${who} 와요`
        : d === 'flowers'
        ? `꽃이 다섯 송이면 ${who} 와요 (${Math.min(c, 5)}/5)`
        : d === 'night'
        ? `별밤 하늘을 걸면 ${who} 와요`
        : `${josa(DECO[d].name, '을', '를')} 놓으면 ${who} 와요`,
      d === 'rain' ? churchE : null,
      d === 'rain' ? null : () => {
        ui.tab = d === 'night' ? '하늘' : DECO[d]?.ref ? '성경' : '장식';
        A.deco();
      },
      d === 'rain' ? th.church() : d === 'flowers' ? th.flower('pink') : d === 'night' ? th.sky('night') : th.deco(d),
    ];
  }
  const m = Object.keys(CRIT).filter((k) => S.book.bug[k]).length, t = Object.keys(CRIT).length;
  if (m < t) return [`숲의 생물 만나기 ${m}/${t}`, null, () => A.book(), th.icon('album')];
  if (S.tree < 100) return [`겨자씨 나무 키우기 ${S.tree / 5}/${MUSTN}`, () => ents.find((e) => e.layer === 'must'), null, th.tree(S.tree)];
}
