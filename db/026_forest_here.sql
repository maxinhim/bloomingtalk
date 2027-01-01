-- 지금 누가 어느 숲에 있는지. 한 사람이 한 줄이고, 숲에 있는 동안 at을 새로 적는다.
-- 같은 숲에 두 사람 이상 있을 때만 서로를 실시간으로 잇는다(server/live.js)
create table forest_here (
  user_id uuid primary key references users (id) on delete cascade,
  owner_id uuid not null references users (id) on delete cascade,
  at timestamptz not null default now()
);
create index forest_here_owner on forest_here (owner_id, at);
