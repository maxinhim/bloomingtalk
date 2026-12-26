// 이름 찾기. 한글은 치는 동안 받침이 앞 글자에 붙었다 떨어지므로(소망을 치면 솜, 소마를 거친다)
// 글자 그대로 맞는 사람이 없으면 자모로 풀어 견주고, 첫소리만 적어도(ㅇㅅㅁ) 찾는다
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const JUNG = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ');
const JONG = ' ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
const PAIRS = Object.fromEntries([...'ㄳㄵㄶㄺㄻㄼㄽㄾㄿㅀㅄ'].map((c, i) => [c, JONG.filter((x) => x.length === 2)[i]]));

const spell = (text, initials) => [...text].map((c) => {
  const n = c.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return PAIRS[c] ?? c;
  const cho = CHO[Math.floor(n / 588)];
  return initials ? cho : cho + JUNG[Math.floor(n / 28) % 21] + JONG[n % 28];
}).join('');
const plain = (text) => text.replace(/\s/g, '').toLowerCase();

export function findByName(people, text) {
  const word = plain(text);
  const exact = people.filter((p) => plain(p.name).includes(word));
  if (exact.length) return exact;
  const initials = /^[ㄱ-ㅎ]+$/.test(word);
  return people.filter((p) => spell(plain(p.name), initials).includes(spell(word)));
}
