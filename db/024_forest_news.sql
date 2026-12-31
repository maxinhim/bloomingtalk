-- 말씀의숲이 새로 생겼다는 안내 창을 언제까지 띄울지. 모든 교인에게 연 때부터 일주일이다
alter table forest_settings add column news_until timestamptz;
update forest_settings set news_until = now() + interval '7 days' where is_open;
