import { HOUR } from '../../shared/forest.js';
import { tintCard } from './dye.js';
import { addDye } from './folk.js';
import { drawTrees, mustDry, mustMark } from './forest.js';
import { FLOWERS } from './models.js';
import { splash } from './plots.js';
import { ents, poke, spotOf, TREES } from './scene.js';
import { snd } from './sound.js';
import { away, D, FRUIT, MUSTH, MUSTN, now, S } from './state.js';
import { save } from './sync.js';
import { leafOf, th } from './thumbs.js';
import { ui } from './ui-state.js';
import { bagHop, draw, got, pay, toast } from './ui.js';
import * as W from './world.js';

// ── 나무와 장식 ──
export function treeTap(i) {
  const e = ents.find((e) => e.layer === 'tree' && e.i === i), [k] = TREES[i], [x, z] = spotOf('tree' + i), n = D.trees[i] ?? 3;
  e.shake = .7;
  snd.leaf();
  W.burst(x, 1.2, z, { n: 9, c: [leafOf(D.tdye[i])[0], '#fff'], up: 1, sp: 1.3, size: .09, g: 2, life: 1.2 });
  if (away) return;
  tintCard({ k: 'tree', i });
  if (!n) return;
  S.trees[i] = 0;
  S.picked[i] = now();
  addDye(FRUIT[k][2]);
  S.box[k] = (S.box[k] || 0) + n;
  if (!S.book.crop[k]) S.fresh.push(k);
  S.book.crop[k] = (S.book.crop[k] || 0) + n;
  setTimeout(() => {
    if (e.dead || away) return;
    W.burst(x, 1.05, z + .4, { n: 6, c: [FRUIT[k][1]], up: 1.8, sp: 1.1, size: .14, life: 1 });
    snd.pop();
    bagHop();
    drawTrees();
    toast(`${FRUIT[k][0]} ${n}개와 ${FLOWERS[FRUIT[k][2]][0]} 염료 한 병을 얻었어요`, th.crop(k));
    draw();
    if (ui.card === 'tint' && ui.aim?.k === 'tree') tintCard(ui.aim);
  }, 350);
  save();
}
const MILE = { 30: '새들이 찾아왔어요', 50: '둥지가 생겼어요', 80: '그네가 달렸어요', 100: '큰 나무가 되었어요' };
export function mustTap() {
  if (away) return toast(`겨자씨 나무 ${D.tree / 5}/${MUSTN}`);
  tintCard({ k: 'must' });
}
export function mustPour() {
  if (!mustDry() || !pay(['water', 'tree'])) return;
  S.treeUntil = now() + MUSTH * HOUR;
  const [x, z] = spotOf('must');
  splash(x, z + .5, 1.2);
  poke(ents.find((e) => e.layer === 'must'), 3);
  mustMark();
  mustTap();
  draw();
  save();
}
export function mustGrow() {
  S.treeUntil = 0;
  if (S.tree >= 100) return;
  S.tree += 5;
  const m = MILE[S.tree];
  drawTrees();
  const e = ents.find((e) => e.layer === 'must');
  poke(e, 5);
  W.burst(e.x, 1 + S.tree * .014, e.z, { n: m ? 26 : 12, up: 3.5, sp: 2 });
  snd[m ? 'yay' : 'pop']();
  if (ui.aim?.k === 'must' && ui.card === 'tint') mustTap();
  if (m && !ui.mode && !ui.sheet) {
    got(
      th.tree(S.tree),
      m,
      `겨자씨 나무 ${S.tree / 5}/${MUSTN}`,
      [['좋아요', 'close']],
      S.tree === 100 ? '<q>“자란 후에는 풀보다 커서 나무가 되매 공중의 새들이 와서 그 가지에 깃들이느니라”<br>마태복음 13장 32절</q>' : '',
    );
  }
}
