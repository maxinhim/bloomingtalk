// 머리글의 숫자들(server/rpc.js의 badges)은 다른 요청에 얹어 물어 요청 수를 아낀다. 얹을 요청이 없을 때만 App.jsx가 따로 묻는다

const RIDE = 20000; // 마지막으로 묻고 이만큼 지난 뒤에 나가는 요청에 얹는다
const FULL = 12; // 요청 하나에 담는 수(server/rpc.js)
let news = null; // { got, at: 마지막으로 물은 때, n: 물은 횟수, seen: 받은 것 가운데 가장 나중 것 }

// 새로 받을 때마다 got을 부른다. 돌려준 함수를 부르면 그만둔다
export function followBadges(got) {
  const mine = news = { got, at: 0, n: 0, seen: 0 };
  return () => { if (news === mine) news = null; };
}
export const badgesAge = () => Date.now() - (news?.at ?? 0);

// 나가는 묶음에 얹는다. 늦게 온 옛 답이 새 답을 덮지 않게 한다
export function carry(batch) {
  const to = news;
  if (!to) return batch;
  const ask = (c) => c.name === 'badges';
  if (!batch.some(ask)) {
    if (batch.length >= FULL || document.visibilityState !== 'visible' || badgesAge() < RIDE) return batch;
    batch = [...batch, { name: 'badges', args: {}, resolve() {}, reject() {} }];
  }
  const n = ++to.n;
  to.at = Date.now();
  return batch.map((c) => (!ask(c) ? c : {
    ...c,
    resolve(b) {
      if (news === to && n > to.seen) {
        to.seen = n;
        to.got(b);
      }
      c.resolve(b);
    },
  }));
}
