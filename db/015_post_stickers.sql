-- 이미 올라온 글에 교인들이 붙인 스티커. 글을 쓸 때 붙인 것은 posts.sticker에 있고, 둘을 더해 한 글에 5개까지다
create table post_stickers (
  id bigint generated always as identity primary key,
  post_id bigint not null references posts (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  item text not null,
  created_at timestamptz not null default now()
);
create index post_stickers_post on post_stickers (post_id, id);
create index post_stickers_user on post_stickers (user_id);

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker'));
