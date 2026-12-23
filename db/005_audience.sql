-- 묵상과 감사일기의 공개 범위에 공동체와 목장을 더한다. 글을 쓸 때 고른 모임이 적히고, 비어 있으면 is_private를 따른다
alter table posts add column audience_id bigint references groups (id) on delete restrict;
alter table posts add check (audience_id is null or (kind in ('morning', 'thanks') and not is_private));
create index posts_audience on posts (audience_id) where audience_id is not null;
