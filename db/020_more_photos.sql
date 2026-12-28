-- 한 글에 사진을 여러 장 올린다. 첫 사진은 지금처럼 photo_id에, 나머지는 순서대로 여기에 적는다
alter table posts add column more_photos uuid[] not null default '{}' check (cardinality(more_photos) <= 19 and array_position(more_photos, null) is null);
create index posts_more_photos on posts using gin (more_photos);
