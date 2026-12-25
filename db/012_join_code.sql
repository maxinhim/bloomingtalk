-- 가입 코드. 대표 관리자가 정하고 켜고 끈다. 처음에는 꺼 두어 코드 없이 바로 가입한다. 늘 한 줄만 둔다
create table join_code (
  only_row boolean primary key default true check (only_row),
  code text not null default '' check (code = '' or char_length(code) between 4 and 20),
  is_on boolean not null default false check (not is_on or code <> '')
);
insert into join_code default values;
