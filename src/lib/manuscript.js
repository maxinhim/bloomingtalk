// 설교문(한글 파일이나 PDF)에서 날짜, 제목, 부제, 성경 구절과 본문, 대지 제목을 읽는다.
// 파일은 이 기기 안에서만 열고, 설교문 전체는 어디로도 보내지 않는다
import { findWeek, readLines } from './bulletin.js';

// PDF에서 벌어진 '2026 년', '2 편'을 붙인다
const tighten = (line) => line.replace(/(\d)\s+(?=[년월일장편절])/g, '$1').replace(/\s+([?!.,])/g, '$1').trim();
const isPageNumber = (line) => /^[-–]\s*\d+\s*[-–]$/.test(line);

// '제목 : …'처럼 이름표가 붙은 줄
function labelled(lines, names) {
  const label = new RegExp(`^(?:${names})\\s*[:：]\\s*(.+)$`);
  for (const line of lines) {
    const m = line.match(label);
    if (m) return m[1].trim();
  }
  return '';
}

// 서론 앞에 한 절씩 적힌 성경 본문. 절 번호가 이어지지 않는 줄은 앞 절에서 넘어온 글이다
function findScripture(lines) {
  const first = lines.findIndex((l) => /^\d{1,3}\s+[가-힣]/.test(l));
  const end = lines.findIndex((l) => /^(?:서론|본론|들어가는\s*말)/.test(l));
  if (first < 0 || (end >= 0 && first > end)) return '';
  const verses = [];
  for (const line of lines.slice(first, end < 0 ? undefined : end)) {
    const m = line.match(/^(\d{1,3})\s+(.+)$/);
    if (m && (!verses.length || Number(m[1]) === verses.at(-1).number + 1)) verses.push({ number: Number(m[1]), text: m[2] });
    else if (end < 0) break; // 본문이 어디서 끝나는지 모르면 넘어온 글인지 설교인지 알 수 없다
    else verses.at(-1).text += ` ${line}`;
  }
  return verses.map((v) => `${v.number} ${v.text}`).join('\n');
}

// 본론의 '1. 대지 제목 (1-6절)'. 절 표시가 다음 줄로 넘어갔으면 이어 붙인다
function findPoints(lines) {
  const from = lines.findIndex((l) => /^본론/.test(l));
  if (from < 0) return [];
  const points = [];
  for (let i = from + 1; i < lines.length && !/^결론/.test(lines[i]); i += 1) {
    const m = lines[i].match(/^(\d{1,2})\s*\.\s*(\D.*)$/);
    if (!m || Number(m[1]) !== points.length + 1) continue;
    const range = /절\s*\)$/.test(m[2]) ? '' : lines[i + 1]?.match(/^\([^()]*절\s*\)$/)?.[0] ?? '';
    points.push(`${m[1]}. ${m[2]}${range}`.replace(/\s*(\([^()]*절\s*\))$/, ' $1'));
  }
  return points;
}

// 찾지 못한 칸은 빼고 돌려준다
export function parseManuscript(name, raw) {
  const lines = raw.filter((l) => !isPageNumber(l)).map(tighten);
  const head = lines.slice(0, 15);
  const found = {
    preached_on: findWeek(name, head.map((l) => l.replace(/(월\s*\d{1,2})\s*\([^)]*\)\s*일?/, '$1일'))),
    title: labelled(head, '설교\\s*제목|제목').slice(0, 100),
    subtitle: labelled(head, '부제').slice(0, 100),
    passage: labelled(head, '성경\\s*(?:구절|본문|말씀)?|본문|말씀').slice(0, 60),
    scripture: findScripture(lines),
    summary: findPoints(lines).join('\n\n'),
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
}

export const readManuscript = async (file) => parseManuscript(file.name, await readLines(file));
