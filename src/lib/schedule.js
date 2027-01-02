// 광고 글에서 날짜를 찾아 일정으로 나눈다
import { addDays, sundayOf } from './dates.js';
import { splitContact, splitLead } from './notices.js';

// '(금)', '(주일)', ' 금요일'. 닫는 괄호를 빠뜨린 '(금 '도 읽는다
const DAY = '(?:\\s*\\(\\s*(?:주일|[월화수목금토일](?:요일)?)(?:\\s*\\)|(?=[\\s~,\\-–]|$))|\\s*[월화수목금토일]요일)';
const CLOCK = '(?:(?:오전|오후|새벽|아침|낮|저녁|밤)\\s*)?(?:\\d{1,2}시(?:\\s*(?:\\d{1,2}분|반))?|\\d{1,2}:\\d\\d)';
const FORMS = [
  `(?:(?<y>20\\d\\d)\\s*년\\s*)?(?<m>\\d{1,2})\\s*월\\s*(?<d>\\d{1,2})\\s*(?:일(?!간)|(?=[~∼〜～\\-–]\\s*\\d{1,2}\\s*일))`, // 1월 8일, 1월 8~10일
  '(?<y>20\\d\\d)\\s*(?<sep>[./-])\\s*(?<m>\\d{1,2})\\s*\\k<sep>\\s*(?<d>\\d{1,2})(?!\\d)\\.?', // 2027. 1. 8., 2027-01-08
  '(?<m>\\d{1,2})/(?<d>\\d{1,2})(?![\\d/]|\\s*(?:부|분기|학기|명|인|이상|정도|가량))', // 1/8
  `(?<m>\\d{1,2})\\.\\s?(?<d>\\d{1,2})\\.?(?=${DAY}|\\s+${CLOCK})`, // 1.8(금), 1.8 오후 2시. 소수와 헷갈리지 않게 요일이나 시간이 있을 때만
  "['’‘]?(?<y>[23]\\d)(?<sep>[./])\\s?(?<m>\\d{1,2})\\k<sep>\\s?(?<d>\\d{1,2})(?!\\d)\\.?", // '27. 1. 8.
].map((form) => new RegExp(`(?<![\\d./-])${form}${DAY}?`, 'y'));
const DAY_ONLY = new RegExp(`(?<!\\d)(?<d>\\d{1,2})\\s*일${DAY}`, 'y'); // 달 없이 '8일(금)'
const NEXT_DAY = new RegExp(`(?<d>\\d{1,2})\\s*(?:일(?!간)${DAY}?|${DAY})`, 'y'); // 앞 날짜에 이어진 '~10일', ', 15일'
const TO = new RegExp(`\\s*(?:${CLOCK}\\s*)?(?:[~∼〜～\\-–]|부터)\\s*`, 'y');
const AND = /\s*(?:[,·&]|및|[와과]\s)\s*/y;
// 숫자가 없어도 주보 날짜로 하루를 알 수 있는 말. '오늘의 말씀' 같은 말은 시간이나 예배가 이어질 때만 날짜다
const WORDS = [
  [new RegExp(`(?:오늘|금일)(?=\\s*(?:\\(|까지|부터|${CLOCK}|(?:\\d부\\s*)?예배\\s*(?:후|직후|마치고)))`, 'y'), () => 0],
  [/다음\s*주일|내주일/y, () => 7],
  [/(?:이번\s*주|금주)\s*(?<w>[월화수목금토])요일/y, (w) => '일월화수목금토'.indexOf(w)],
];

function match(re, text, at) {
  re.lastIndex = at;
  return re.exec(text);
}

function readDate(text, at, forms, before) {
  for (const form of forms) {
    const found = match(form, text, at);
    if (!found) continue;
    const { y, m = before?.m, d } = found.groups;
    if (+d < 1 || +d > 31 || (m && (+m < 1 || +m > 12))) continue;
    return { at, end: at + found[0].length, y: y ? +y.padStart(4, '20') : undefined, m: m && +m, d: +d, bare: !found.groups.m };
  }
  return null;
}

function readWord(text, at) {
  for (const [form, days] of WORDS) {
    const found = match(form, text, at);
    if (found) return { at, end: at + found[0].length, days: days(found.groups?.w) };
  }
  return null;
}

// 글에 나오는 날짜를 모두 찾는다. '1월 6일~15일'처럼 이어지는 날은 하나로 보고 끝나는 날을 to에 담는다
export function findDates(text) {
  const dates = [];
  for (let at = 0; at < text.length; at += 1) {
    if (/[오금다내이]/.test(text[at])) {
      const word = readWord(text, at);
      // '다음 주일(10일)'은 괄호 안의 날짜로 읽는다
      if (word && !/^\s*\(\s*\d/.test(text.slice(word.end))) {
        dates.push(word);
        at = word.end - 1;
      }
      continue;
    }
    if (!/[\d'’‘]/.test(text[at])) continue;
    const last = dates.at(-1);
    const and = last?.m && match(AND, text, last.end);
    const listed = and && last.end + and[0].length === at;
    const date = readDate(text, at, listed ? [...FORMS, NEXT_DAY] : [...FORMS, DAY_ONLY], listed ? last : null);
    if (!date) continue;
    if (/(?:지난|매년)\s*$/.test(text.slice(0, at))) { // 이미 지난 일을 말하는 날짜는 일정이 아니다
      at = date.end - 1;
      continue;
    }
    date.listed = listed;
    const to = match(TO, text, date.end);
    const until = to && readDate(text, date.end + to[0].length, [...FORMS, NEXT_DAY], date);
    if (until) Object.assign(date, { to: until, end: until.end });
    dates.push(date);
    at = date.end - 1;
  }
  return dates;
}

const MARK = '[-–•▪◦*○▶☞]';
const CUT = new RegExp(`[.!?]\\s+|\\n+|[,;]\\s*|/\\s+|(?:^|\\s)(?=${MARK}\\s)`, 'g');
const clean = (s) => s.replace(new RegExp(`^(?:\\s|${MARK}\\s|[,;/])+|[\\s,;/]+$`, 'g'), '');

// 구분 기호 없이 '1차 1월 6일 2차 1월 13일', '1월 6일 개강 1월 13일 종강'처럼 짧은 말과 날짜가 번갈아 나오면 그 사이를 끊는다
const AFTER = new RegExp(`\\s*(?:${CLOCK})?\\s*`, 'y');
function cutBetween(text, dates) {
  const labelFirst = clean(text.slice(0, dates[0].at)) !== '';
  return dates.slice(1).map((date, i) => {
    const { end } = dates[i];
    const gap = text.slice(end, date.at);
    if (date.listed) return date.at;
    if (gap.length > 24 || /[.!?,;:/\n]|(?:에|에서|부터|까지|하여|하고|로|은|는|을|를|와|과|및|[(])\s*$/.test(gap)) return null;
    const label = end + match(AFTER, text, end)[0].length;
    return labelFirst && label < date.at ? label : date.at;
  }).filter((at) => at !== null);
}

// 날짜마다 글을 끊는다. 날짜가 없는 토막은 앞 날짜에 붙인다. 첫 날짜보다 앞선 문장은 intro다
function cutByDate(text, dates) {
  const inside = (at) => dates.some((x) => x.at < at && at < x.end);
  const cuts = new Map([[0, '']]);
  for (const m of text.matchAll(CUT)) {
    if (!inside(m.index + 1) || dates.some((x) => x.end === m.index + 1)) cuts.set(m.index + m[0].length, m[0].trim());
  }
  for (const at of cutBetween(text, dates)) if (!cuts.has(at)) cuts.set(at, dates.some((x) => x.at === at && x.listed) ? ',' : '');
  const starts = [...cuts].sort(([a], [b]) => a - b).map(([at, by]) => ({ at, by }));
  const parts = starts.map((cut, i) => ({ ...cut, end: starts[i + 1]?.at ?? text.length }))
    .map((p) => ({ ...p, date: dates.find((x) => x.at >= p.at && x.at < p.end) }));
  const first = parts.findIndex((p) => p.date);
  // '찬양, 간증, 1월 8일'처럼 쉼표로 이어진 말은 그 날짜의 글이다
  let from = first;
  while (from > 0 && /^[,;/]$/.test(parts[from].by)) from -= 1;
  const events = [{ ...parts[first], at: parts[from].at }];
  for (const p of parts.slice(first + 1)) {
    if (p.date) events.push({ ...p });
    else events.at(-1).end = p.end;
  }
  return { intro: text.slice(0, parts[from].at), events };
}

// 날짜를 적힌 그대로 쓰되, 빠진 달과 닫는 괄호를 채운다
function writeDate(text, x) {
  const raw = text.slice(x.at, x.end).trim().replace(/\(([^()]*)$/, '($1)');
  return x.bare && x.m ? `${x.m}월 ${raw}` : raw;
}

const join = (title, label) => (label && !title.endsWith(label) ? `${title.slice(0, 57 - label.length).trim()} - ${label}` : title);

// '일시: 1월 8일'의 '일시'처럼 날짜라는 것만 알려주는 이름
const WHEN = /(?:^|\s)(?:일시|일정|날짜|기간|때)\s*:?\s*$/;
// 날짜 앞에 이름만 있으면 뗀다
const opening = (text, date) => clean(text.slice(0, date.at)).replace(WHEN, '') === '';

// 광고 하나에 날짜가 여럿이면 날짜마다 일정 하나로 나눈다
export function splitByDate({ title, body }) {
  const dates = findDates(body);
  const [inTitle] = findDates(title);
  if (dates.length + (inTitle ? 1 : 0) < 2) {
    return [{ title, body: dates.length && opening(body, dates[0]) ? writeDate(body, dates[0]) + body.slice(dates[0].end) : body }];
  }
  const { intro, events } = cutByDate(body, dates);
  const name = (inTitle && clean((title.slice(0, inTitle.at) + title.slice(inTitle.end)).replace(/\(\s*\)|\[\s*\]/, ''))) || title;
  const split = events.map(({ at, end, by, date }) => {
    const label = clean(clean(body.slice(at, date.at)).replace(WHEN, '')).replace(/\s*[:：]$/, '');
    const isLabel = label.length <= 20 && !/[.!?]|(?:은|는|을|를|에|와|과|및|께서)$/.test(label);
    const tail = body.slice(date.end, end).replace(new RegExp(`\\s+(?:${MARK}|및|[와과])?\\s*$|[\\s,·&;/]+$|(?:및|[와과])\\s*$`), '');
    return { by, label: isLabel ? label : '', date: writeDate(body, date), tail, whole: isLabel ? '' : clean(body.slice(at, end)) };
  });
  // '수요예배 1월 6일, 13일 저녁 7시'는 이름과 시간을 함께 쓴다
  for (let i = split.length - 2; i >= 0; i -= 1) if (split[i + 1].by === ',' && !split[i].tail && !split[i + 1].label && !split[i + 1].whole) split[i].tail = split[i + 1].tail;
  split.forEach((x, i) => {
    const prev = split[i - 1];
    if (prev && x.by === ',' && !x.label && !x.whole && prev.label && prev.tail === x.tail) x.label = prev.label;
  });
  const items = split.map((x) => ({ title: join(name, x.label), body: x.whole || x.date + x.tail }));
  return inTitle || clean(intro) ? [{ title, body: clean(intro) }, ...items] : items;
}

// 주보 날짜(week)에 가까운 해와 달로 맞춘다
function toDate({ y, m, d, days }, week) {
  if (days !== undefined) return addDays(days ? sundayOf(week) : week, days);
  const [year, month] = week.split('-').map(Number);
  const write = (yy, mm) => {
    const date = `${yy}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return !Number.isNaN(Date.parse(date)) && addDays(date, 0) === date ? date : null;
  };
  if (m) return write(y ?? (m < month - 6 ? year + 1 : m > month + 9 ? year - 1 : year), m);
  const now = write(year, month);
  return now && now >= addDays(week, -7) ? now : month === 12 ? write(year + 1, 1) : write(year, month + 1);
}

// 날짜가 있는 광고는 일정으로 보여준다. 날짜가 없으면 null
export function toEvent(item, week) {
  const all = findDates(item.body);
  const inBody = all[0];
  const inTitle = inBody && opening(item.body, inBody) ? null : findDates(item.title)[0];
  const found = inTitle ?? inBody;
  const date = found && toDate(found, week);
  if (!date) return null;
  const source = inTitle ? item.title : item.body;
  // 여러 날 이어지는 일정은 끝나는 날(until)까지 지난 일정으로 치지 않는다. 끝을 알 수 없으면 비워 둔다
  let until = /^\s*(?:[~∼〜～]|부터)/.test(source.slice(found.end)) ? null : date;
  if (found.to) {
    until = toDate(found.to, week);
    if (until && until < date && !found.to.y) until = toDate({ ...found.to, y: +date.slice(0, 4) + 1 }, week);
  }
  // 나누지 못한 날짜가 더 있으면 마지막 날까지 지난 일정으로 치지 않는다
  for (const x of inTitle ? [] : all.slice(1)) {
    const later = toDate(x.to ?? x, week);
    if (until && later > until) until = later;
  }
  const atStart = !inTitle && opening(item.body, found) && !/^(?:에|은|는|의|이|을|를|로)/.test(item.body.slice(found.end));
  const after = item.body.slice(found.end);
  const space = atStart ? after.match(/^\s*/)[0] : '';
  const { contact, text } = splitContact(atStart ? after.trimStart() : item.body);
  const event = { ...item, date, until, contact, lead: '', body: text };
  if (atStart && (found.to || /^(?:[~∼〜～]|까지|부터)/.test(text))) return { ...event, body: item.body.slice(found.at, found.end) + (text && space) + text };
  // 때와 곳만 앞줄로 뺀다: '오전 11시. 본당. …' -> '오전 11시 · 본당'
  const parts = text.split(/(\.\s+|\n+)/); // 글, 끊는 자리, 글, … 본문의 줄바꿈을 지키려고 끊는 자리도 남긴다
  const { time, place } = splitLead(parts[0]);
  if (atStart ? space.includes('\n') && !time && !place : !(inTitle && time)) return event;
  const lead = [parts.shift()];
  parts.shift();
  while (parts.length > 1 && parts[0].length <= 8) {
    lead.push(parts.shift());
    parts.shift();
  }
  return { ...event, lead: lead.join(' · ').replace(/\.$/, ''), body: parts.join('') };
}
