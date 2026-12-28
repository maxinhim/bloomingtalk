-- 묵상이나 감사일기를 올려 받은 달란트(기본과 연속 보너스). 글을 지우면 이만큼 도로 뺀다. 전에 올린 글은 0이라 빠지지 않는다
alter table posts add column paid integer not null default 0;
