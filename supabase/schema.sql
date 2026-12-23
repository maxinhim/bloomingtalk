-- 사랑이톡 데이터베이스 설정
-- Supabase 대시보드 > SQL Editor에 전체를 붙여넣고 한 번 실행합니다.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- 테이블 ---------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'approved', 'blocked')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 주차별 게시판. 주일 설교 하나가 게시판 하나가 된다
create table public.sermons (
  id bigint generated always as identity primary key,
  preached_on date not null unique,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  subtitle text not null default '' check (char_length(subtitle) <= 100),
  passage text not null check (char_length(btrim(passage)) between 1 and 60),
  scripture text not null default '' check (char_length(scripture) <= 20000),
  summary text not null default '' check (char_length(summary) <= 20000),
  created_at timestamptz not null default now()
);

create table public.posts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('morning', 'thanks', 'share')),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  sermon_id bigint references public.sermons (id) on delete restrict,
  ref text not null default '' check (char_length(ref) <= 60),
  body text not null default '' check (char_length(body) <= 3000),
  items text[] not null default '{}' check (cardinality(items) <= 10 and char_length(array_to_string(items, '')) <= 2000),
  title text not null default '' check (char_length(title) <= 60),
  place text not null default '' check (char_length(place) <= 60),
  image_path text,
  is_private boolean not null default false,
  share_status text not null default 'open' check (share_status in ('open', 'reserved', 'done')),
  created_at timestamptz not null default now(),
  constraint posts_board check ((kind = 'morning') = (sermon_id is not null)),
  constraint posts_content check (
    (kind = 'morning' and btrim(body) <> '')
    or (kind = 'thanks' and cardinality(items) > 0)
    or (kind = 'share' and btrim(title) <> '' and not is_private)
  )
);
create index posts_feed on public.posts (kind, created_at desc);
create index posts_board on public.posts (sermon_id, created_at desc) where sermon_id is not null;
create index posts_author on public.posts (author_id);
create index posts_image on public.posts (image_path) where image_path is not null;

create table public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);
create index comments_author on public.comments (author_id);

create table public.likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index likes_user on public.likes (user_id);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  post_id bigint not null references public.posts (id) on delete cascade,
  kind text not null check (kind in ('like', 'comment', 'reply')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);
create index notifications_post on public.notifications (post_id);
create index notifications_actor on public.notifications (actor_id);

-- 권한 확인 함수 ----------------------------------------------------------

create function private.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'approved');
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'approved' and is_admin);
$$;

revoke all on function private.is_approved(), private.is_admin() from public;
grant execute on function private.is_approved(), private.is_admin() to authenticated;

-- 가입하면 '승인 대기' 프로필을 만든다 -------------------------------------------

create function private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'name'), 20)), ''), '이름 없음'));
  return new;
end;
$$;
revoke all on function private.on_signup() from public;
create trigger on_signup after insert on auth.users
  for each row execute function private.on_signup();

-- 알림 -----------------------------------------------------------------

create function private.on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, actor_id, post_id, kind)
  select p.author_id, new.user_id, p.id, 'like'
  from public.posts p
  where p.id = new.post_id and p.author_id <> new.user_id
    and not exists (
      select 1 from public.notifications n
      where n.post_id = p.id and n.actor_id = new.user_id and n.kind = 'like'
    );
  return new;
end;
$$;
revoke all on function private.on_like() from public;
create trigger on_like after insert on public.likes
  for each row execute function private.on_like();

-- 글쓴이에게, 그리고 같은 글에 댓글을 단 사람들에게 알린다
create function private.on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, actor_id, post_id, kind)
  select p.author_id, new.author_id, p.id, 'comment'
  from public.posts p
  where p.id = new.post_id and p.author_id <> new.author_id
  union all
  select distinct c.author_id, new.author_id, p.id, 'reply'
  from public.comments c join public.posts p on p.id = c.post_id
  where c.post_id = new.post_id and c.author_id not in (new.author_id, p.author_id);
  return new;
end;
$$;
revoke all on function private.on_comment() from public;
create trigger on_comment after insert on public.comments
  for each row execute function private.on_comment();

-- 관리자만 교인을 승인하거나 차단할 수 있다 ------------------------------------------

create function public.set_member_status(member uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if new_status is null or new_status not in ('approved', 'blocked') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update public.profiles set status = new_status where id = member and not is_admin;
end;
$$;
revoke all on function public.set_member_status(uuid, text) from public, anon;
grant execute on function public.set_member_status(uuid, text) to authenticated;

-- 테이블 권한: 로그인하지 않은 사람은 아무것도 볼 수 없다 ----------------------------------

revoke all on public.profiles, public.sermons, public.posts, public.comments, public.likes, public.notifications
  from anon, authenticated;

grant select on public.profiles, public.sermons, public.posts, public.comments, public.likes, public.notifications to authenticated;
grant update (name) on public.profiles to authenticated;
grant insert (preached_on, title, subtitle, passage, scripture, summary),
  update (preached_on, title, subtitle, passage, scripture, summary) on public.sermons to authenticated;
grant insert (kind, sermon_id, ref, body, items, title, place, image_path, is_private) on public.posts to authenticated;
grant update (ref, body, items, title, place, image_path, is_private, share_status) on public.posts to authenticated;
grant insert (post_id, body) on public.comments to authenticated;
grant insert (post_id) on public.likes to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant delete on public.sermons, public.posts, public.comments, public.likes to authenticated;

alter table public.profiles enable row level security;
alter table public.sermons enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.notifications enable row level security;

create policy "본인, 관리자, 승인된 교인끼리 조회" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin())
    or (status <> 'pending' and (select private.is_approved())));
create policy "본인 이름 수정" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "승인된 교인 설교 조회" on public.sermons for select to authenticated
  using ((select private.is_approved()));
create policy "관리자 설교 등록" on public.sermons for insert to authenticated
  with check ((select private.is_admin()));
create policy "관리자 설교 수정" on public.sermons for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "관리자 설교 삭제" on public.sermons for delete to authenticated
  using ((select private.is_admin()));

create policy "승인된 교인 조회, 비공개 글은 본인만" on public.posts for select to authenticated
  using ((select private.is_approved()) and (not is_private or author_id = (select auth.uid())));
create policy "승인된 교인 글쓰기" on public.posts for insert to authenticated
  with check ((select private.is_approved()) and author_id = (select auth.uid())
    and (image_path is null or split_part(image_path, '/', 1) = (select auth.uid())::text));
create policy "본인 글 수정" on public.posts for update to authenticated
  using ((select private.is_approved()) and author_id = (select auth.uid()))
  with check (author_id = (select auth.uid())
    and (image_path is null or split_part(image_path, '/', 1) = (select auth.uid())::text));
create policy "본인 또는 관리자 글 삭제" on public.posts for delete to authenticated
  using (((select private.is_approved()) and author_id = (select auth.uid())) or (select private.is_admin()));

-- 아래 exists는 posts의 조회 규칙을 그대로 따르므로, 볼 수 없는 글에는 접근할 수 없다
create policy "볼 수 있는 글의 댓글 조회" on public.comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "볼 수 있는 글에 댓글 쓰기" on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
create policy "본인 또는 관리자 댓글 삭제" on public.comments for delete to authenticated
  using (((select private.is_approved()) and author_id = (select auth.uid())) or (select private.is_admin()));

create policy "볼 수 있는 글의 좋아요 조회" on public.likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "볼 수 있는 글에 좋아요" on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
create policy "본인 좋아요 취소" on public.likes for delete to authenticated
  using ((select private.is_approved()) and user_id = (select auth.uid()));

create policy "본인 알림 조회" on public.notifications for select to authenticated
  using ((select private.is_approved()) and user_id = (select auth.uid()));
create policy "본인 알림 읽음 표시" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 사진 저장소 -------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg']);

create policy "photos 조회" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select private.is_approved()) and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_admin())
    or exists (select 1 from public.posts p where p.image_path = name)));
create policy "photos 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select private.is_approved())
    and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (
    ((select private.is_approved()) and (storage.foldername(name))[1] = (select auth.uid())::text)
    or (select private.is_admin())));

commit;
