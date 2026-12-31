-- 없앤 스티커와 카드(말씀카드, 엽서)의 값을 달란트로 돌려준다. 보관함에 있던 것과 글에 붙인 것을 모두 센다.
-- 선물한 것은 받은 사람의 것이다. 값은 상점에서 팔던 값이고, 파는 동안 바뀐 적이 없다. 산 기록은 지우지 않는다
with price (amount, ids) as (
  values
    (10, array['grape', 'cherry', 'tulip', 'sun', 'sprout', 'clover', 'cactus', 'moon', 'star', 'cloud', 'butterfly', 'ladybug', 'coffee', 'tea']),
    (10, array['cocoa', 'donut', 'icecream', 'bungeo', 'riceball', 'apple', 'tangerine', 'strawberry', 'peach', 'watermelon', 'letter', 'umbrella', 'heart', 'fingerheart']),
    (10, array['thumbs', 'clap', 'flag']),
    (15, array['cross', 'bible', 'pray', 'sheep', 'candle', 'bell', 'sunrise', 'dog', 'cat', 'rabbit', 'bear', 'chick', 'penguin', 'koala']),
    (15, array['fox', 'squirrel', 'turtle', 'bee', 'cake', 'gimbap', 'tteok', 'books', 'shoes', 'guitar', 'bus', 'balloon', 'medal', 'crown']),
    (20, array['church', 'dove', 'angel', 'ark', 'basket', 'bouquet', 'rainbow', 'panda', 'whale', 'birthday', 'piano', 'trophy', 'popper', 'p1']),
    (20, array['p2', 'p3', 'p4']),
    (30, array['v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13', 'v14', 'v15', 'v16', 'v17', 'v18']),
    (30, array['v19', 'v20', 'v1', 'v21', 'v22', 'v23', 'v24', 'v25', 'v26', 'v27', 'v3', 'v28', 'v29', 'v30']),
    (30, array['v31', 'v32', 'v2', 'v33', 'v34', 'v35', 'v4', 'v36', 'v37', 'v38', 'v39', 'v40', 'v41', 'v42'])
), had (user_id, item, qty) as (
  select user_id, item, qty from inventory
  union all select author_id, sticker, 1 from posts where sticker is not null
  union all select author_id, unnest(cards), 1 from posts
  union all select user_id, item, 1 from post_stickers
), back as (
  select h.user_id, sum(h.qty * p.amount)::int as amount from had h join price p on h.item = any(p.ids)
  group by h.user_id having sum(h.qty) > 0
), paid as (
  update users u set talent = u.talent + b.amount from back b where u.id = b.user_id returning u.id, b.amount
)
insert into ledger (user_id, amount, note) select id, amount, '스티커와 카드 환불' from paid;
