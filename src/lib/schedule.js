// 광고 글에서 날짜를 찾아 일정으로 나눈다
import { addDays } from './dates.js';
import { splitContact, splitLead } from './notices.js';

// '(금)', '(주일)', ' 금요일'. 닫는 괄호를 빠뜨린 '(금 '도 읽는다
const DAY = '(?:\\s*\\(\\s*(?:주일|[월화수목금토일](?:요일)?)(?:\\s*\\)|(?=[\\s~,\\-–]|$))|\\s*[월화수목금토일]요일)';
const FORMS = [
  `(?:(?<y>20\\d\\d)\\s*년\\s*)?(?<m>\\d{1,2})\\s*월\\s*(?<d>\\d{1,2})\\s*(?:일(?!간)|(?=[~∼〜～\\-–]\\s*\\d{1,2}\\s*일))`, // 1월 8일, 1월 8~10일
  '(?<y>20\\d\\d)\\s*(?<sep>[./-])\\s*(?<m>\\d{1,2})\\s*\\k<sep>\\s*(?<d>\\d{1,2})(?!\\d)\\.?', // 2027. 1. 8., 2027-01-08
  '(?<m>\\d{1,2})/(?<d>\\d{1,2})(?![\\d/]|\\s*(?:부|분기|학기|명|인|이상|정도|가량))', // 1/8
  `(?<m>\\d{1,2})\\.\\s?(?<d>\\d{1,2})\\.?(?=${DAY})`, // 1.8(금). 소수와 헷갈리지 않게 요일이 있을 때만
].map((form) => new RegExp(`(?<![\\d./-])${form}${DAY}?`, 'y'));
const DAY_ONLY = new RegExp(`(?<!\\d)(?<d>\\d{1,2})\\s*일${DAY}`, 'y'); // 달 없이 '8일(금)'
const NEXT_DAY = new RegExp(`(?<d>\\d{1,2})\\s*(?:일(?!간)${DAY}?|${DAY})`, 'y'); // 앞 날짜에 이어진 '~10일', ', 15일'
const CLOCK = '(?:(?:오전|오후|새벽|아침|낮|저녁|밤)\\s*)?(?:\\d{1,2}시(?:\\s*(?:\\d{1,2}분|반))?|\\d{1,2}:\\d\\d)';
const TO = new RegExp(`\\s*(?:${CLOCK}\\s*)?(?:[~∼〜～\\-–]|부터)\\s*`, 'y');
const AND = /\s*[,·]\s*/y;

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
    return { at, end: at + found[0].length, y: y ? +y : undefined, m: m && +m, d: +d, bare: !found.groups.m };
  }
  return null;
}

// 글에 나오는 날짜를 모두 찾는다. '1월 6일~15일'처럼 이어지는 날은 하나로 보고 끝나는 날을 to에 담는다
export function findDates(text) {
  const dates = [];
  for (let at = 0; at < text.length; at += 1) {
    if (!/\d/.test(text[at])) continue;
    const last = dates.at(-1);
    const and = last?.m && match(AND, text, last.end);
    const listed = and && last.end + and[0].length === at;
    const date = readDate(text, at, listed ? [...FORMS, NEXT_DAY] : [...FORMS, DAY_ONLY], listed ? last : null);
    if (!date) continue;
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

// 날짜마다 글을 끊는다. 날짜가 없는 토막은 앞 날짜에 붙인다. 첫 날짜보다 앞선 문장은 intro다
function cutByDate(text, dates) {
  const inside = (at) => dates.some((x) => x.at < at && at < x.end);
  const cuts = [{ at: 0, by: '' }];
  for (const m of text.matchAll(CUT)) {
    if (!inside(m.index + 1) || dates.some((x) => x.end === m.index + 1)) cuts.push({ at: m.index + m[0].length, by: m[0].trim() });
  }
  const parts = cuts.map((cut, i) => ({ ...cut, end: cuts[i + 1]?.at ?? text.length }))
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

// 광고 하나에 날짜가 여럿이면 날짜마다 일정 하나로 나눈다
export function splitByDate({ title, body }) {
  const dates = findDates(body);
  const [inTitle] = findDates(title);
  if (dates.length + (inTitle ? 1 : 0) < 2) {
    return [{ title, body: dates[0]?.at === 0 ? writeDate(body, dates[0]) + body.slice(dates[0].end) : body }];
  }
  const { intro, events } = cutByDate(body, dates);
  const name = (inTitle && clean(title.slice(0, inTitle.at) + title.slice(inTitle.end))) || title;
  const split = events.map(({ at, end, by, date }) => {
    const label = clean(body.slice(at, date.at)).replace(/\s*[:：]$/, '');
    const isLabel = label.length <= 20 && !/[.!?]|(?:은|는|을|를|에|와|과|및|께서)$/.test(label);
    const tail = body.slice(date.end, end).replace(new RegExp(`\\s+${MARK}?\\s*$|[\\s,;/]+$`), '');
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
function toDate({ y, m, d }, week) {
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
  const inBody = findDates(item.body)[0];
  const inTitle = inBody?.at === 0 ? null : findDates(item.title)[0];
  const found = inTitle ?? inBody;
  const date = found && toDate(found, week);
  if (!date) return null;
  const source = inTitle ? item.title : item.body;
  // 여러 날 이어지는 일정은 끝나는 날(until)까지 지난 일정으로 치지 않는다. 끝을 알 수 없으면 비워 둔다
  let until = /^\s*(?:[~∼〜～\-–]|부터)/.test(source.slice(found.end)) ? null : date;
  if (found.to) {
    until = toDate(found.to, week);
    if (until && until < date && !found.to.y) until = toDate({ ...found.to, y: +date.slice(0, 4) + 1 }, week);
  }
  const atStart = !inTitle && found.at === 0;
  const { contact, text } = splitContact(atStart ? item.body.slice(found.end).trimStart() : item.body);
  const event = { ...item, date, until, contact, lead: '', body: text };
  if (atStart && (found.to || /^(?:[~∼〜～\-–]|까지|부터)/.test(text))) return { ...event, body: item.body.slice(0, found.end) + (/^(?:까지|부터|[.,])/.test(text) || !text ? '' : ' ') + text };
  // 때와 곳만 앞줄로 뺀다: '오전 11시. 본당. …' -> '오전 11시 · 본당'
  const parts = text.split(/(\.\s+|\n+)/); // 글, 끊는 자리, 글, … 본문의 줄바꿈을 지키려고 끊는 자리도 남긴다
  if (!atStart && !(inTitle && splitLead(parts[0]).time)) return event;
  const lead = [parts.shift()];
  parts.shift();
  while (parts.length > 1 && parts[0].length <= 8) {
    lead.push(parts.shift());
    parts.shift();
  }
  return { ...event, lead: lead.join(' · ').replace(/\.$/, ''), body: parts.join('') };
}
