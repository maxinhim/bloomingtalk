-- 다른 사람 글에 누른 좋아요와 붙인 스티커로 받은 달란트. 해제하거나 떼면 이만큼 도로 뺀다. 전에 한 것은 받은 적이 없어 0이다
alter table likes add column paid integer not null default 0;
alter table post_stickers add column paid integer not null default 0;
-- 이미 다 쓴 뒤에 해제하거나 떼면 잔액이 0 아래로 내려가고, 다음에 받는 달란트로 채워진다. 상점은 모자라면 팔지 않는다
alter table users drop constraint users_talent_check;
