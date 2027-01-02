import { btn, hearts } from './html.js';
import { ANIMALS, BAITS, CRIT, CROPS, FLOWERS, FOLK, INSECTS, SEA, SHELLS } from './models.js';
import { snd } from './sound.js';
import { FRUIT, ITEM, S, SHDYE } from './state.js';
import { save } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, pan, sheet, stall, tabsH } from './ui.js';

const REFS = Object.keys(FOLK);
// 도감: 만난 것을 스티커로 붙여 모은다. 자세한 이야기는 누르면 나온다
const BOOK = [
  ['folk', '인물', '성경 인물', () => REFS],
  ['animal', '동물', '성경 속 동물', () => ANIMALS],
  ['bug', '곤충', '나비와 곤충', () => INSECTS],
  ['sea', '바다', '바다 생물과 조개', () => [...SEA, ...Object.keys(SHELLS)]],
  ['flower', '꽃', '꽃 색', () => Object.keys(FLOWERS)],
  ['fruit', '열매', '열매', () => [...Object.keys(CROPS), ...Object.keys(FRUIT)]],
];
const HOWS = {
  walk: '풀밭을 걸어 다녀요',
  bird: '날아왔다 가요',
  fly: '꽃 사이를 날아다녀요',
  crawl: '풀밭을 기어 다녀요',
  hop: '폴짝 뛰어다녀요',
};
const fromDye = (c) => c === 'white' ? '꽃씨로 심어요' : Object.values(CRIT).filter((o) => o.c === c).map((o) => o.name)[0] + ' 염료로 물들여요';
// [그림, 이름, 만난 횟수, 만나는 법, 성경 구절, 주는 염료]
function info(g, k) {
  if (g === 'folk') return [th.headCut(k), FOLK[k].name, S.folk[k] ? 1 : 0, FOLK[k].hint, FOLK[k].ref];
  if (g === 'flower') return [th.flowerCut(k), FLOWERS[k][0], S.book.flower[k] || 0, fromDye(k)];
  if (g === 'fruit') return [th.cropCut(k), ITEM(k), S.book.crop[k] || 0, FRUIT[k] ? '나무를 흔들면 떨어져요' : '밭에 심어 거두어요', '', FRUIT[k]?.[2] ?? CROPS[k].dye];
  if (SHELLS[k]) return [th.shellCut(k), SHELLS[k][0], S.book.shell[k] || 0, '모래밭을 걸으면 주워요', '', SHDYE[k]];
  return [th.crit(k), CRIT[k].name, S.book.bug[k] || 0, CRIT[k].sea ? `${BAITS[CRIT[k].bait]} 미끼로 낚아요` : CRIT[k].night ? '별밤 하늘에만 나와요' : HOWS[CRIT[k].how], CRIT[k].ref, CRIT[k].c];
}
export function bookSheet() {
  const all = BOOK.map(([g, , , f]) => {
      const ks = f();
      return [ks.filter((k) => info(g, k)[2]).length, ks.length];
    }),
    sum = (i) => all.reduce((a, b) => a + b[i], 0),
    i = BOOK.findIndex((b) => b[0] === ui.book),
    [g, , t, f] = BOOK[i],
    [n, m] = all[i];
  sheet(
    'book',
    stall(
      '도감',
      pan(
        `<div class="cap"><b>${t}</b><u><s style="width:${n / m * 100}%"></s></u>${n}/${m}</div><div class="album">${
          f().map((k, j) => {
            const [img, name, has] = info(g, k);
            return `<button class="slot ${has ? '' : 'no'}" style="--i:${Math.min(j, 14)}" data-a="see" data-v="${g}:${k}" ${
              has ? '' : 'aria-label="아직 못 만난 것"'
            }><img src="${img}" alt="">${has ? name : ''}${has && S.book.size[k] ? `<small>${S.book.size[k].toFixed(1)}cm</small>` : ''}${S.fresh.includes(k) ? '<em>N</em>' : ''}</button>`;
          }).join('')
        }</div>`,
        {
          tabs: tabsH(
            [
              ['folk', '인물', th.folk('ruth')],
              ['animal', '동물', th.crit('sheep')],
              ['bug', '곤충', th.crit('pinkfly')],
              ['sea', '바다', th.crit('clown')],
              ['flower', '꽃', th.flower('pink')],
              ['fruit', '열매', th.crop('grape')],
            ],
            ui.book,
            'btab',
          ),
        },
      ),
      { sub: sum(0) + '/' + sum(1) },
    ),
    'tall',
    ui.book,
  );
  if (S.fresh.length) {
    S.fresh = S.fresh.filter((k) => !f().includes(k));
    save();
  }
}
export function seeCard(v) {
  const [g, k] = v.split(':'), [img, name, has, how, ref, dy] = info(g, k);
  snd[has ? 'pop' : 'tap']();
  card(
    `<div class="modal ${has ? '' : 'no'}"><img class="prize ${has ? '' : 'unk'}" src="${g === 'folk' ? th.bookFolk(k) : img}" alt=""><b class="tt2">${
      has ? name : '아직 못 만났어요'
    }</b>${has && ref ? `<small>${ref}</small>` : `<small>${how}</small>`}${
      has && CRIT[k]?.sea ? `<span class="best">${S.book.size[k] ? `내 최고 기록 <b>${S.book.size[k].toFixed(1)}cm</b>` : '낚으면 크기를 기록해요'}</span>` : ''
    }${has && g === 'folk' ? hearts(S.folk[k].h) : ''}${
      has && dy ? `<span class="fact"><img src="${th.dye(dy)}" alt="">${FLOWERS[dy][0]} 염료를 ${CRIT[k]?.sea ? '1~3병 ' : ''}줘요</span>` : ''
    }${
      has > 1 && g !== 'flower' ? `<small style="margin-top:6px">${g === 'fruit' ? `지금까지 ${has}개 거두었어요` : `지금까지 ${has}번 만났어요`}</small>` : ''
    }<div class="btns col">${btn('닫기', 'close', '', 'lite')}</div></div>`,
    'see',
  );
}
