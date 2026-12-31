-- 말씀의숲을 모든 교인에게 연다. 이때부터 일주일 동안 새로 생겼다는 안내 창이 뜬다. 이미 열려 있으면 그대로 둔다
update forest_settings set is_open = true, news_until = now() + interval '7 days' where not is_open;
