-- 묵상과 감사일기가 어느 날의 글인지. 밤 12시를 넘겨 올린 글을 어제 글로 정할 수 있다
alter table posts add column day date;
update posts set day = (created_at at time zone 'Asia/Seoul')::date where kind in ('morning', 'thanks');
-- 달란트가 어느 날의 몫인지. 하루 횟수와 연속 기록을 이 날짜로 센다
alter table ledger add column day date;
update ledger set day = (created_at at time zone 'Asia/Seoul')::date;
alter table ledger alter column day set default (now() at time zone 'Asia/Seoul')::date;
alter table ledger alter column day set not null;
