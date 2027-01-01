-- 이웃이 내 숲에 놀러 왔다는 알림
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker', 'poll_new', 'poll_end', 'forest_note', 'forest_thanks', 'forest_visit'));
