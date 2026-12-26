-- 감사일기를 자유양식으로도 쓴다. 한줄감사는 items에, 자유양식은 body에 적힌다
alter table posts drop constraint posts_check3;
alter table posts add constraint posts_content_check check (
  (kind = 'morning' and btrim(body) <> '')
  or (kind = 'thanks' and (cardinality(items) > 0 or btrim(body) <> ''))
  or (kind = 'share' and btrim(title) <> '')
  or kind = 'comm'
);
