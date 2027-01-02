-- 묵상과 감사일기의 달란트를 50개로 올리면서, 꾸미기 값이 내렸다는 안내 창에 함께 적어 오늘부터 다시 7일 동안 띄운다
update forest_settings set sale_until = now() + interval '7 days';
