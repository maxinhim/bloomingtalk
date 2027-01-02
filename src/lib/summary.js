// 설교문의 본론에서 대지마다 중심 문장을 골라 설교 요약을 만든다. 설교자의 문장을 그대로 옮기고, 새로 지어내지 않는다.
// 이 기기 안에서만 계산하고 어디로도 보내지 않는다

const RANGE = /\(([^()]*\d\s*절[^()]*)\)$/;
const ENDED = /[.!?…]["”'’)]*$/;
const EXAMPLE = /^예\s*\d*\s*\)/;
const APPLY = /^적용\s*\d*\s*[):]*$/;
const EXHORT = /(?:시다|바랍니다|축원합니다|마십시오|하십시오)[.!]$/;
const LINK = /^(?:그러므로|그러나|그리고|그런데|그래서|따라서|또한|또|하지만|반면에|이처럼|바로|즉|결국)\s*,?\s+/;
// 앞 문장을 알아야 뜻이 통하는 문장
const LEANS = /^(?:이것|이는|이들|이런|이런데|이 (?:단어|말씀|얼마)|그것|그는|그녀|그들|그분|그때|그 (?:후|때|해답|도시|결과)|여기서|이어지는|본문은|성도들에게|거기|당시|심지어|주변|무엇|오히려|도리어|아직도|자기)/;
const CALL = /^(?:사랑하는\s*)?(?:성도\s*)?여러분\s*,?\s*/;

const bare = (word) => word.replace(/[^\p{L}\p{N}]/gu, '');

const WEAK = /(?:아닙니다|않습니다|않으셨습니다|[었였했렸]습니다)[.!]$/;
const SINGLES = new Set([...'그이저한두세네내제온더또수것곧참때뜻왕땅큰새전후약각첫늘잘못안다줄말삶죄빛길몸집일날곳분등및']);
// PDF는 낱말 가운데에서도 줄이 바뀐다. 설교문의 다른 곳에 나온 낱말을 보고 붙일지 띄울지 정한다
export function joiner(lines) {
  const count = new Map();
  for (const word of lines.flatMap((l) => l.split(/\s+/)).map(bare)) count.set(word, (count.get(word) ?? 0) + 1);
  const known = [...count.keys()];
  return (a, b) => {
    const last = bare(a.split(/\s+/).at(-1));
    const first = bare(b.split(/\s+/)[0]);
    const whole = last + first;
    const cut = /\p{L}$/u.test(a) && /^\p{L}/u.test(b) && (
      (/니$/.test(last) && /^[까다]$/.test(first)) ||
      (whole.length >= 3 && known.some((w) => w.startsWith(whole)))
      || (last.length >= 2 && count.get(last) === 1 && known.some((w) => w.startsWith(last + first[0])))
      || (last.length === 1 && !SINGLES.has(last))
      || (first.length === 1 && !SINGLES.has(first) && count.get(first) === 1));
    return `${a}${cut ? '' : ' '}${b}`;
  };
}

// 줄을 문단으로 잇고, 소제목과 적용, 예화가 시작되는 자리를 표시한다
function paragraphs(lines, { join, scripture }) {
  const out = [];
  let open = null;
  let part = '';
  const close = () => { if (open) out.push({ text: open, part }); open = null; };
  for (const line of lines) {
    if (line.length >= 6 && scripture.includes(line.replace(/\s/g, ''))) { close(); continue; } // 설교 가운데 다시 읽는 본문
    if (!open || ENDED.test(open)) {
      close();
      if (APPLY.test(line)) { part = 'apply'; continue; }
      if (EXAMPLE.test(line)) { part = 'example'; continue; }
      if (/^전환\s*문장/.test(line)) { part = 'link'; continue; }
      if (/여러분\s*,?$/.test(line)) { if (part === 'example') part = ''; continue; }
      if (/^\d{1,3}\s+\D/.test(line) || /^[가-힣]+\s*\d+\s*[장편]\s*\d+[\d\s–~,-]*절$/.test(line)) { open = null; continue; } // 성경 본문과 장절
      if (/^\(\d{1,2}\)\s*\S/.test(line) && !ENDED.test(line)) { part = ''; continue; } // '(1) 에베소 폭동 사건' 같은 작은 제목
      if (/^[—―]/.test(line)) continue; // 인용한 글의 출처
      if (line.length <= 12 && !ENDED.test(line)) { part = ''; continue; } // '우상들' 같은 소제목
      open = line;
    } else open = join(open, line);
  }
  close();
  return out;
}

const sentences = (list) => list.flatMap(({ text, part }) => (text.match(/.+?[.!?…]["”'’)]*(?=\s|$)|.+$/g) ?? [])
  .map((s) => ({ text: s.trim(), part })));

const pairs = (text) => {
  const words = text.replace(/\([^)]*\)/g, '').split(/\s+/).map(bare).filter((w) => w.length > 1);
  return new Set(words.map((w) => w.slice(0, 2)));
};

const polish = (text) => {
  const s = text.replace(LINK, '').replace(CALL, '').replace(LINK, '').replace(/!$/, '.');
  return s.trim();
};

// 혼자 읽어도 뜻이 통하고 짧지도 길지도 않은 풀이 문장만 요약에 쓴다
const usable = (s) => s.length >= 18 && s.length <= 130 && ENDED.test(s) && !/\?["”']?$/.test(s) && !/^["“‘']/.test(s)
  && !LEANS.test(s) && !/(?:그런 분이십니다|보십시오|들여다보시기 바랍니다|읽어\s*보겠습니다|들으십시오|기억하십시오|마찬가지였습니다|기록합니다|외쳤습니다|선포했습니다|외칩니다|물었습니다|묻습니다|말씀하셨습니다|질문입니다)[.!]/.test(s);

function score(s, topic, at, total) {
  let n = [...pairs(s.text)].filter((p) => topic.has(p)).length;
  if (/때문입니다|(?:것|뜻|이유|소식|나라|명령|핵심)입니다|이십니다|뿐입니다/.test(s.text)) n += 2;
  if (/바로|오직|핵심|참된|유일/.test(s.text)) n += 1;
  if (at < total * 0.25) n += 1;
  if (WEAK.test(s.text)) n -= 3;
  if (s.part === 'example') n -= 3;
  if (s.text.length > 90) n -= 1;
  return n;
}

const byScore = (list, topic) => list.map((s, i) => ({ ...s, i, n: score(s, topic, i, list.length) })).sort((a, b) => b.n - a.n || a.i - b.i);

function summarize({ title, range, body }, sermonTitle, book) {
  const all = sentences(paragraphs(body, book)).filter((s) => s.part !== 'link').map((s) => ({ ...s, raw: s.text, text: polish(s.text) }));
  const topic = pairs(`${title} ${sermonTitle}`);
  const isExhort = (s) => EXHORT.test(s.text);
  const plain = all.filter((s) => s.part !== 'apply' && !isExhort(s) && usable(s.text));
  const lines = [`${title}${range ? ` (${range})` : ''}`];
  // 제목이 물음이면 까닭을 밝히는 문장을 답으로 삼는다
  let answer;
  if (/\?$/.test(title)) {
    const reason = all.filter((s) => !isExhort(s) && s.part !== 'example' && s.text.length <= 130 && ENDED.test(s.text) && !/\?/.test(s.text));
    answer = reason.find((s) => /^그\s*(?:해답|답|이유)[은는]/.test(s.text)) ?? byScore(reason.filter((s) => usable(s.text)), topic)[0];
    if (answer) lines.push(`답: ${answer.text.replace(/^그\s*(?:해답|답|이유)[은는]\s*/, '')}`);
  }
  // 부정문, 지난 일, 예화의 문장은 따로 떼면 뜻이 흐려지므로, 다른 문장이 있으면 뺀다
  const rest = plain.filter((s) => s.raw !== answer?.raw);
  const firm = rest.filter((s) => s.part !== 'example' && !WEAK.test(s.text));
  const picked = byScore(firm.length ? firm : rest, topic).slice(0, 3).sort((a, b) => a.i - b.i);
  lines.push(...picked.map((s) => `- ${s.text}`));
  const calls = all.filter((s) => isExhort(s) && s.text.length >= 15 && s.text.length <= 130 && !LEANS.test(s.text) && !/보십시오|기억하십시오|들여다보시기/.test(s.text));
  const apply = calls.at(-1); // 권하는 말이 없으면 억지로 만들지 않는다
  if (apply && !picked.some((s) => s.raw === apply.raw)) lines.push(`적용: ${apply.text}`);
  return lines.join('\n');
}

// 번호나 차례 표시를 뗀 제목
const MARK = /^(?:\d{1,2}\s*[.)]|[Ⅰ-Ⅻ]\s*\.?|[①-⑳]|(?:첫|둘|셋|넷|다섯|여섯|일곱)째\s*[,.:]?)\s*/;

// 본론을 대지로 나눈다. 번호가 붙은 줄이나, 번호가 없어도 '(1-3절)'로 끝나는 줄을 대지 제목으로 본다.
// 큰 글자로 적힌 '1.'이 있으면 작은 글자의 번호는 대지 안의 목록으로 본다
function findPoints(rows) {
  const lines = rows.map((r) => r.text);
  const sized = rows.some((r) => r.big && /^1\s*\.\s*\D/.test(r.text));
  const points = [];
  for (let i = 0; i < lines.length; i += 1) {
    const numbered = lines[i].match(/^(\d{1,2})\s*\.\s*(\D.*)$/);
    let text = numbered ? numbered[2] : lines[i];
    const next = lines[i + 1] ?? '';
    const split = numbered && !RANGE.test(text) && /^\([^()]*절\s*\)$/.test(next); // 절 표시만 다음 줄로 넘어간 제목
    if (split) text += next;
    const range = text.match(RANGE)?.[1].trim();
    const isTitle = numbered ? (rows[i].big || !sized) && Number(numbered[1]) === points.length + 1 : range && text.length <= 90 && !/^["“‘'(\d]/.test(text);
    if (isTitle) {
      points.push({ title: `${points.length + 1}. ${text.replace(RANGE, '').trim()}`, range, body: [] });
      if (split) i += 1;
    } else points.at(-1)?.body.push(lines[i]);
  }
  return points.length ? points : findBig(rows);
}

// 다른 번호('첫째,', '1)')를 쓰거나 번호가 없는 설교문은 큰 글자로 적힌 줄을 대지 제목으로 본다
function findBig(rows) {
  const points = [];
  for (const { text, big } of rows) {
    const title = text.replace(MARK, '');
    if (big && title.length >= 4 && text.length <= 90 && !/^["“‘'(]/.test(title) && !EXAMPLE.test(text) && !isPart(text)) {
      points.push({ title: `${points.length + 1}. ${title.replace(RANGE, '').trim()}`, range: title.match(RANGE)?.[1].trim(), body: [] });
    } else points.at(-1)?.body.push(text);
  }
  return points;
}

// 설교문의 큰 마디 이름만 적힌 줄. '3. 결론'처럼 번호가 붙기도 한다
const part = (names) => new RegExp(`^(?:[\\dⅠ-Ⅻ]{1,2}\\s*[.)]?\\s*)?[<[【]?\\s*(?:${names})(?![가-힣])`);
export const INTRO = part('서\\s*론|들어가는\\s*말|여는\\s*말|시작하는\\s*말|도입');
export const MAIN = part('본\\s*론|펴는\\s*말');
const CLOSE = part('결\\s*론|맺는\\s*말|맺음말|나가는\\s*말|나오는\\s*말|닫는\\s*말|마치는\\s*말');
export const isPart = (line) => [INTRO, MAIN, CLOSE].some((r) => r.test(line));

// 본론이 시작되는 줄. '본론'이 없으면 마지막 '서론' 다음부터 대지를 찾는다('본론'을 '서론'으로 잘못 적은 설교문도 있다).
// 둘 다 없으면 머리말(제목, 성경 구절) 다음부터 찾는다
function findMain(rows) {
  const main = rows.findIndex((r) => MAIN.test(r.text));
  if (main >= 0) return main;
  const intro = rows.findLastIndex((r) => INTRO.test(r.text));
  return intro >= 0 ? intro : rows.slice(0, 15).findLastIndex((r) => /^(?:설교\s*제목|제\s*목|부제|성경|본\s*문|말씀)[^:：]{0,6}[:：]/.test(r.text));
}

// rows: { text, big } 줄. book: 줄을 잇는 방법(join)과 빈칸을 뺀 성경 본문(scripture)
export function summarizeSermon(rows, sermonTitle, book) {
  const from = findMain(rows);
  const end = rows.findIndex((r, i) => i > from && CLOSE.test(r.text));
  const points = findPoints(rows.slice(from + 1, end < 0 ? undefined : end));
  if (!points.length) return '';
  const topic = pairs(`${sermonTitle} ${points.map((p) => p.title).join(' ')}`);
  const closing = end < 0 ? [] : sentences(paragraphs(rows.slice(end + 1).map((r) => r.text), book)).map((s) => ({ ...s, text: polish(s.text) }));
  const intro = byScore(closing.filter((s) => usable(s.text) && !/축원합니다/.test(s.text)), topic)[0]?.text;
  return [intro, ...points.map((p) => summarize(p, sermonTitle, book))].filter(Boolean).join('\n\n');
}
