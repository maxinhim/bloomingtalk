// 설교문에서 성경 본문과 대지를 찾는 규칙. 설교문은 모두 지어낸 것이다
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readHwpx } from '../src/lib/hwpx.js';
import { parseManuscript } from '../src/lib/manuscript.js';

// '# '로 시작하는 줄은 큰 글자(15), 나머지는 본문 크기(12). '|'로 시작하면 바로 위에 빈 줄이 있다
const rows = (lines) => lines.map((l) => {
  const gap = l.startsWith('|');
  const text = gap ? l.slice(1) : l;
  return text.startsWith('# ') ? { text: text.slice(2), size: 15, gap } : { text, size: 12, gap };
});
const HEAD = ['1. 신년설교 <2027년 1월 3(주)일>', '성경 : 요한복음 9장 3-4절', '제목 : 등불을 켜는 사람'];
const VERSES = ['[3] 첫째 절의 글이며', '[4] 둘째 절의 글이라'];
const BODY = ['하나님은 어두운 곳에 등불을 켜시는 분이심을 우리는 믿습니다.', '등불은 스스로를 위해 타지 않고 곁에 있는 사람의 길을 밝힙니다.'];
const SCRIPTURE = '3 첫째 절의 글이며\n4 둘째 절의 글이라';
const read = (lines, name = '설교.hwp') => parseManuscript(name, rows(lines));
const points = (found) => (found.summary ?? '').split('\n').filter((l) => /^\d+\. /.test(l));
const TWO = ['1. 등불은 왜 필요합니까?', '2. 누가 등불을 켭니까?'];
const big = (list) => list.flatMap((t) => [`# ${t}`, ...BODY]);

test('본론을 서론으로 잘못 적어도 대지를 찾고, [3] 모양의 절 번호를 읽는다', () => {
  const found = read([...HEAD, ...VERSES, '# 서론', ...BODY, '# 서론', ...big(TWO), '# 결론 및 적용', ...BODY]);
  assert.equal(found.title, '등불을 켜는 사람');
  assert.equal(found.passage, '요한복음 9장 3-4절');
  assert.equal(found.preached_on, '2027-01-03');
  assert.equal(found.scripture, SCRIPTURE);
  assert.deepEqual(points(found), TWO);
});

test('본론이나 서론이 없어도 대지를 찾는다', () => {
  assert.deepEqual(points(read([...HEAD, ...VERSES, '# 서론', ...BODY, ...big(TWO), '# 맺는말', ...BODY])), TWO);
  assert.deepEqual(points(read([...HEAD, ...BODY, ...big(TWO)])), TWO);
});

test('큰 글자 대지가 있으면 작은 글자 번호는 대지로 보지 않는다', () => {
  const list = ['1. 아침에 기도합니다.', '2. 저녁에 감사합니다.'];
  assert.deepEqual(points(read([...HEAD, '# 서론', ...list, ...big([TWO[0]]), ...list, ...big([TWO[1]]), '# 결론'])), TWO);
});

test('글자 크기가 모두 같아도 번호로 대지를 찾는다', () => {
  assert.deepEqual(points(read([...HEAD, '서론', ...BODY, '본론', TWO[0], ...BODY, TWO[1], ...BODY, '결론', ...BODY])), TWO);
});

test("'첫째,'나 번호 없는 큰 글자 제목도 대지로 본다", () => {
  assert.deepEqual(points(read([...HEAD, '# 본론', ...big(['첫째, 등불은 왜 필요합니까?', '둘째, 누가 등불을 켭니까?']), '# 결론'])), TWO);
  assert.deepEqual(points(read([...HEAD, '# 본론', ...big(TWO.map((t) => t.slice(3))), '# 결론'])), TWO);
});

test('절 번호는 여러 모양을 읽고, 장 번호를 절로 잘못 보지 않는다', () => {
  for (const mark of [(n) => `${n} `, (n) => `(${n}) `, (n) => `${n}절 `]) {
    assert.equal(read([...HEAD, `${mark(3)}첫째 절의 글이며`, `${mark(4)}둘째 절의 글이라`, '# 서론']).scripture, SCRIPTURE);
  }
  const psalm = read(['성경 : 시편 2편 1-2절', '제목 : 노래', '1 첫째 절의 글이며', '2 둘째 절의 글이라', '서론']);
  assert.equal(psalm.scripture, '1 첫째 절의 글이며\n2 둘째 절의 글이라');
});

test('PDF에서 여러 줄로 끊긴 큰 제목과 구절을 잇는다', () => {
  const found = read([...HEAD, '[3] 첫째 절의', '글이며', '[4] 둘째 절의', '글이라', '|# 서론', ...BODY, '|# 1. 등불은 왜 필요합니', '# 까?', '- 2 -', ...BODY, `|# ${TWO[1]}`, ...BODY, '|# 결론'], '설교.pdf');
  assert.equal(found.scripture, SCRIPTURE);
  assert.deepEqual(points(found), TWO);
});

test('설교문이 아니면 요약을 만들지 않는다', () => {
  assert.equal(read(['# 교회 주보', '# 1. 예배 안내', ...BODY]).summary, undefined);
});

test('HWPX에서 글자 크기를 읽는다', () => {
  const p = (shape, text) => `<hp:p paraPrIDRef="0"><hp:run charPrIDRef="${shape}"><hp:t>${text}</hp:t></hp:run></hp:p>`;
  const file = zipSync({
    'Contents/header.xml': strToU8('<hh:charPr id="0" height="1200"/><hh:charPr id="1" height="1500"/>'),
    'Contents/section0.xml': strToU8(`<hs:sec>${p(1, '1. 대지')}${p(0, '본문')}</hs:sec>`),
  });
  assert.deepEqual(readHwpx(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), true), [{ text: '1. 대지', size: 15 }, { text: '본문', size: 12 }]);
});
