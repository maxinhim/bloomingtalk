-- 광고 탭의 새 광고 표시. posted_at은 주보를 올린 때(고친 때가 아니다), notice_seen은 그 사람이 마지막으로 본 광고의 posted_at이다
alter table notices add column posted_at timestamptz;
update notices set posted_at = updated_at;
alter table notices alter column posted_at set default now(), alter column posted_at set not null;
alter table users add column notice_seen timestamptz not null default now();
