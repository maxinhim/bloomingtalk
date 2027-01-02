// 주보(한글 파일이나 PDF)에서 '교회 광고' 칸만 읽는다. 파일은 이 기기 안에서만 열고 어디로도 보내지 않는다
import { addDays } from './dates.js';
import { findDates, splitByDate } from './schedule.js';
import { joiner } from './summary.js';

// 한 쪽의 글자 조각을 읽는 순서의 줄 { text, size, gap }로 묶는다. gap은 바로 위에 빈 줄이 있다는 뜻이다. 두 쪽을 펼친 주보는 왼쪽과 오른쪽을 따로 읽는다
export function toLines(pieces, width, height) {
  const sides = width > height ? [0, 1] : [0];
  return sides.flatMap((side) => {
    const rows = [];
    const mine = pieces.filter((p) => p.str.trim() && (sides.length === 1 || Number(p.x >= width / 2) === side));
    for (const p of mine.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const row = rows.at(-1);
      if (row && Math.abs(row.y - p.y) < p.size / 2) row.pieces.push(p);
      else rows.push({ y: p.y, pieces: [p] });
    }
    const steps = rows.slice(1).map((row, i) => rows[i].y - row.y).sort((a, b) => a - b);
    const step = steps[steps.length >> 1];
    return rows.map((row, i) => {
      let line = '';
      let end = null;
      for (const p of row.pieces.sort((a, b) => a.x - b.x)) {
        line += (end !== null && p.x - end > p.size * 0.15 ? ' ' : '') + p.str;
        end = p.x + p.width;
      }
      const size = row.pieces.reduce((a, b) => (b.str.length > a.str.length ? b : a)).size;
      return { text: line.replace(/\s+/g, ' ').trim(), size, gap: i > 0 && rows[i - 1].y - row.y > step * 1.5 };
    });
  });
}

// 글자 모양만 다른 것을 맞춘다: 전각 글자(／，１), 여러 가지 빈칸, 눈에 보이지 않는 글자, 풀어 쓴 한글
const tidy = (line) => line.normalize('NFC').replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').trim();

// 줄 앞의 번호나 기호. kind가 같은 줄끼리 같은 층의 목록이다
const CIRCLED = ['①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳', '❶❷❸❹❺❻❼❽❾❿', '➀➁➂➃➄➅➆➇➈➉'];
const NUMBERED = [
  ['1.', /^(\d{1,2})\s*\.(?!\s*\d{1,2}\s*(?:\.\s*)?\(\s*[월화수목금토일])\s*(?=\S)/], // '12. 25(금)'은 번호가 아니라 날짜다
  ['1)', /^(\d{1,2})\s*\)\s*(?=\S)/],
  ['(1)', /^\(\s*(\d{1,2})\s*\)\s*(?=\S)/],
  ['가.', /^([가나다라마바사아자차카타파하])\s*[.)]\s+(?=\S)/],
];
const SYMBOL = /^([-–—•·∙▪▫◦*○●◎☞▶▷►◆◇◈■□▣★☆♣♥♡✔✓✚❖❚※\ue000-\uf8ff])\s*(?=\S)/u;
const NOTE = /^[-–—•·∙▪▫◦*☞※]$/; // 광고 안의 목록이나 덧붙이는 말에 쓰는 기호

function readMark(line) {
  const circled = CIRCLED.find((set) => set.includes(line[0]));
  if (circled) return { kind: '①', no: circled.indexOf(line[0]) + 1, text: line.slice(1).trim() };
  for (const [kind, form] of NUMBERED) {
    const m = line.match(form);
    if (m) return { kind, no: kind === '가.' ? '가나다라마바사아자차카타파하'.indexOf(m[1]) + 1 : Number(m[1]), text: line.slice(m[0].length), tight: /^\d{1,2}\.\d{1,2}(?!\d)/.test(line) };
  }
  const m = line.match(SYMBOL);
  return m && { kind: m[1], text: line.slice(m[0].length) };
}

// '일시: …', '장소: …'처럼 광고 내용의 칸 이름
const FIELD = '(?:일시|일정|날짜|기간|시간|장소|곳|대상|내용|회비|참가비|비용|준비물|문의|신청|접수|강사|주제|인솔|담당|계좌)';
const FIELD_LINE = new RegExp(`^${FIELD}[^:/.]{0,6}\\s*:`);
const ENDED = /(?:[.!?)\]]|[다요죠])$/;

// 제목 뒤의 빗금 자리. '1/8' 같은 날짜나 '문의/신청'의 빗금은 제목이 끝나는 자리가 아니다
function slashAt(text) {
  for (const m of text.matchAll(/\//g)) {
    const before = text.slice(0, m.index);
    if (before.length > 40 || /[.!]\s/.test(before)) return -1;
    if (/\d$/.test(before) && /^\d/.test(text.slice(m.index + 1))) continue;
    if (/(?:문의|신청|접수)$/.test(before) && /^\s*(?:문의|신청|접수)/.test(text.slice(m.index + 1))) continue;
    return before.trim() ? m.index : -1;
  }
  return -1;
}

const NAMED = /^([^:/]{1,40}?)\s*(?::(?!\d)|\s[-–]\s)\s*/; // '제목: 내용', '제목 - 내용'
const BRACKET = /^[[<〈《「『【〔(]\s*([^\])>〉》」』】〕]{2,40})\s*[\])>〉》」』】〕]\s*[:\-–]?\s*(?=\S)/; // '[제목] 내용'
// 줄이 어떤 꼴의 제목으로 시작하는지
function titleForm(text) {
  if (slashAt(text) > 0) return '/';
  if (BRACKET.test(text)) return '[';
  const name = text.match(NAMED)?.[1];
  return name && name.length <= 25 && !/[.!?]\s/.test(name) && !new RegExp(`^${FIELD}`).test(name) ? ':' : '';
}

const spread = (title) => (/^[가-힣](?:\s[가-힣])+$/.test(title) ? title.replace(/\s/g, '') : title); // '성 찬 식'
const cut = (text, title, body) => ({ title: title.replace(/[\s:,\-–]+$/, ''), body: text.slice(body).trim() });

// 광고 글 하나를 제목과 내용으로 나눈다. 첫 줄이 어디까지인지(first)도 실마리로 쓴다
function toItem(text, first) {
  const slash = slashAt(text);
  const mark = text.match(NAMED);
  const named = mark && !/[.!?]\s/.test(mark[1]) && !findDates(mark[1]).length && !new RegExp(`^${FIELD}$`).test(mark[1]);
  if (slash >= 0 && !(named && mark[0].length <= slash && !/^\s/.test(text.slice(slash + 1)))) {
    const title = text.slice(0, slash).trim();
    const body = text.slice(slash + 1).trim();
    // '기도회/수료식/ 1월 8일 …'처럼 날짜 앞에 빗금이 또 있으면 거기까지가 제목이다
    const more = body.match(/^([^/.\n]{1,30})\/\s*(?=\S)/);
    if (more && findDates(body.slice(more[0].length))[0]?.at === 0) return { title: `${title}/${more[1].trim()}`, body: body.slice(more[0].length) };
    return { title, body };
  }
  const bracket = text.match(BRACKET);
  if (bracket && !findDates(bracket[1]).length) return cut(text, bracket[1], bracket[0].length);
  // 첫 줄에 짧은 제목만 있고 내용은 다음 줄부터 적은 광고
  const head = text.slice(0, first);
  if (first < text.length && head.length <= 30 && !ENDED.test(head) && !named && !findDates(head).length) return cut(text, head, first);
  // '신년예배 일시: 1월 1일'의 '일시'는 제목이 아니다
  if (named) return cut(text, mark[1].replace(new RegExp(`(\\S)\\s+(?:일시|날짜|때)$`), '$1'), mark[0].length);
  const date = findDates(text)[0];
  if (date?.at > 1 && date.at <= 41 && !/[.!?]\s/.test(text.slice(0, date.at))) return cut(text, text.slice(0, date.at).replace(new RegExp(`(\\S)\\s+(?:일시|날짜|때)\\s*:?\\s*$`), '$1'), date.at);
  if (text.length <= 60 && !text.includes('\n')) return { title: text, body: '' };
  const end = text.search(/[.!?](?=\s)|\n/);
  const at = end > 0 && end < 60 ? end + 1 : text.lastIndexOf(' ', 60) + 1 || 60;
  return { title: text.slice(0, at).replace(/[\s.]+$/, ''), body: text.slice(at).trim() };
}

// 제목은 60자까지 올릴 수 있다. 넘치는 글은 내용으로 보낸다
const fit = ({ title, body }) => (title.length <= 60 ? { title: spread(title), body } : { title: title.slice(0, 60).trim(), body: `${title.slice(60).trim()} ${body}`.trim() });

// 주보의 칸 제목. 글자만 남겨 견준다. '광고'라는 말은 예배 순서에도 나오므로 '교회 광고'를 먼저 찾는다
const letters = (line) => line.replace(/\([^)]*\)|[^\p{L}]/gu, '');
const HEADS = [
  /^(?:금주의?|이번주|주간)?(?:우리)?교회(?:주요)?(?:광고|소식과?알림|소식및?광고|광고및?(?:소식|안내|알림))$/,
  /^(?:금주의?|이번주|주간)?(?:우리)?(?:교회(?:소식|알림|안내)|(?:주요)?(?:광고|알림|소식)(?:및(?:광고|알림|소식|안내))?|광고사항|광고말씀|알림마당|알립니다|알려드립니다|알리는말씀)$/,
];
// 광고 다음에 오는 칸 제목
const OTHERS = /^(?:교우(?:소식|동정)|성도(?:소식|동정)|새가족(?:소개|등록|환영|명단)?|월?필독서|향기로운예물|(?:지난주|금주의?)?(?:헌금|봉헌)(?:자|내역|명단|현황|통계)?|예배(?:위원|순서|시간|안내|및모임안내|봉사)|봉사위원|섬기는(?:분들?|사람들?|이들?)|(?:함께)?기도(?:제목|해주세요)|중보기도|금주의?말씀|성경암송|출석(?:현황|통계)?|(?:모임|집회)(?:시간|안내))$/;

// '교회 광고' 칸의 줄만 잘라 온다
function findSection(lines) {
  for (const form of HEADS) {
    for (const [i, line] of lines.entries()) {
      const body = lines.slice(i + 1);
      if (form.test(letters(line)) && line.length <= 40) {
        const near = body.slice(0, 4).filter((l) => readMark(l) || slashAt(l) > 0 || (titleForm(l) && l.length > 20)).length;
        if (form === HEADS[0] ? body.length : near > 1) return { symbol: line.match(SYMBOL)?.[1], body };
      }
      // 칸 제목과 첫 광고가 한 줄에 있는 주보
      const same = line.match(/^(.{2,20}?)[\])>】]?\s*(?=(?:1\s*[.)]|①)\s*\S)/);
      if (same && form.test(letters(same[1]))) return { symbol: line.match(SYMBOL)?.[1], body: [line.slice(same[0].length), ...body] };
    }
  }
  return null;
}

// 광고마다 첫 줄과 이어진 글로 묶는다. 주보에는 번호를 거듭 쓰거나 건너뛰거나 빠뜨린 곳이 있어 번호만 믿지 않고
// '제목/ 내용' 꼴도 함께 본다. 1로 돌아간 번호는 광고 안의 목록이다
function group({ symbol, body }, join) {
  // 한 줄에 '… 바랍니다. 2. 제목/ 내용'처럼 이어 적은 광고는 줄을 나눈다
  const all = body.flatMap((l) => l.replace(/([.!?)다요])\s+(?=\d{1,2}\s*[.)]\s*(?!\d)[^/.\d][^/.]{0,30}\/)/g, '$1\n').split('\n'));
  const own = all[0]?.startsWith(symbol) ? null : symbol; // 칸 제목과 광고에 같은 기호를 쓰면 기호로는 끝을 알 수 없다
  const end = all.findIndex((l) => (own && l.startsWith(own)) || (l.length <= 20 && OTHERS.test(letters(l)) && !readMark(l)?.no));
  const lines = end < 0 ? all : all.slice(0, end);
  const marks = lines.map(readMark);
  const firstMark = marks.find(Boolean);
  const form = titleForm(marks[0]?.text ?? lines[0] ?? '');
  // 광고의 번호나 기호. '-'나 '※'는 광고 안에도 쓰므로 번호가 따로 있거나 첫 줄이 기호 없는 제목이면 광고의 기호가 아니다
  const isNote = firstMark && NOTE.test(firstMark.kind);
  const top = (isNote && marks.find((m) => m?.no)) || (isNote && !marks[0] && form ? null : firstMark);
  const kind = top?.kind;
  const groups = [];
  let last = 0;
  let inner = 0; // 광고 안의 목록에서 마지막으로 본 번호
  let titled = false; // '제목/ 내용'으로 적는 주보인지

  const isEnd = (line, mark, i) => {
    if (!mark || mark.no || mark.kind === kind || NOTE.test(mark.kind)) return /^『/.test(line);
    if (/[:/.]/.test(mark.text) || mark.text.length > 20) return false;
    const next = marks.slice(i + 1).find((m) => m?.kind === kind && m.no);
    return !(next && next.no > last && next.no <= last + 3); // 뒤에서 광고 번호가 이어지면 광고 안의 소제목이다
  };
  const isNew = (line, mark, i) => {
    const text = mark?.text ?? line;
    const hasTitle = slashAt(text) > 0;
    if (!groups.length) return true;
    if (!kind) return !mark && (form ? titleForm(line) === form && !(form === ':' && /,$/.test(lines[i - 1])) : ENDED.test(lines[i - 1]) || /\d{4}$/.test(lines[i - 1]));
    if (mark?.kind === kind) {
      if (!mark.no) return true;
      const step = mark.no - last;
      if (mark.tight && step !== 1) return false; // '1.5배'
      if (inner && mark.no === inner + 1 && titled && !hasTitle) return false;
      if (step > 0) return step <= 3 || hasTitle;
      if (step === 0) return hasTitle;
      return hasTitle && mark.no !== 1 && mark.no !== inner + 1; // 번호를 잘못 적은 광고
    }
    // 번호를 빠뜨린 광고: 앞 글이 끝났고 '제목/ 내용' 꼴이다
    return !mark && titled && ENDED.test(lines[i - 1]) && /^[^/.:\n]{2,25}\/\s/.test(line) && !new RegExp(`^${FIELD}`).test(line);
  };

  for (const [i, line] of lines.entries()) {
    const mark = marks[i];
    if (isEnd(line, mark, i)) break;
    const isTop = mark?.kind === kind;
    if (isNew(line, mark, i)) {
      const text = isTop || !groups.length ? mark?.text ?? line : line;
      groups.push({ text, first: text.length });
      if (isTop && mark?.no) last = mark.no > last ? mark.no : last + (mark.no < last);
      if (groups.length === 1 || !titled) titled = slashAt(text) > 0;
      inner = 0;
    } else {
      if (isTop && mark?.no) inner = mark.no;
      const open = groups.at(-1);
      open.text = mark || FIELD_LINE.test(line) ? `${open.text}\n${line}` : join(open.text, line);
    }
  }
  return groups;
}

// 주보의 줄들에서 광고를 하나씩 찾고, 날짜가 여럿인 광고는 날짜마다 나눈다. 번호는 1. 1) (1) ① 가. ■ 어느 것이든 읽는다
export function findNotices(raw, join = (a, b) => `${a} ${b}`) {
  const section = findSection(raw.map(tidy).filter(Boolean));
  if (!section) return [];
  const items = group(section, join).map((x) => fit(toItem(x.text, x.first))).filter((x) => x.title);
  const split = items.flatMap(splitByDate);
  return split.length <= 40 ? split : items; // 한 주보에 40개까지 올릴 수 있다
}

// 파일 이름의 20261220, 261220, 2026.12.20이나 본문의 '2026년 12월 20일'
export function findWeek(name, lines) {
  const m = name.match(/(?<!\d)(20\d\d)\s?[-._년]?\s?(\d{1,2})\s?[-._월]?\s?(\d{1,2})(?!\d)/) ?? name.match(/(?<!\d)(2\d)(\d\d)(\d\d)(?!\d)/)
    ?? lines.join('\n').match(/(20\d\d)\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  const date = m && [m[1].padStart(4, '20'), m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-');
  return date && !Number.isNaN(Date.parse(date)) && addDays(date, 0) === date ? date : null;
}

async function readPdf(data) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const lines = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 20); n += 1) {
      const page = await pdf.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const pieces = items.filter((i) => i.str).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, size: Math.hypot(i.transform[2], i.transform[3]) }));
      lines.push(...toLines(pieces, width, height));
    }
    return lines;
  } finally {
    await task.destroy();
  }
}

// 한글 파일(HWP, HWPX)이나 PDF의 글을 { text, size } 줄 단위로 읽는다. heads면 한글이 스스로 매긴 문단 번호도 글로 적는다
export async function readLines(file, heads = false) {
  const data = await file.arrayBuffer();
  const head = new Uint8Array(data, 0, Math.min(4, data.byteLength)).join();
  if (head === '208,207,17,224') return (await import('./hwp.js')).readHwp(data, heads);
  if (head === '80,75,3,4') return (await import('./hwpx.js')).readHwpx(data, heads);
  return readPdf(data);
}

export async function readBulletin(file) {
  const lines = (await readLines(file, true)).map((l) => l.text);
  const join = /\.pdf$/i.test(file.name) ? joiner(lines) : undefined; // PDF는 낱말 가운데에서도 줄이 바뀐다
  return { items: findNotices(lines, join), week: findWeek(file.name.normalize('NFC'), lines) };
}
