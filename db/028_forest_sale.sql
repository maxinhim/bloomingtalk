-- 말씀의숲의 소품, 의상, 하늘, 길, 땅 값을 크게 내리면서, 전에 산 사람에게 차액을 돌려준다.
-- 지금 가진 것을 세어 내린 값만큼 더한다. 선물로 받은 것이 섞여 있을 수 있어, 숲에서 쓴 달란트로 나올 수 있는 만큼(4분의 3)을 넘지 않는다
with cut (kind, list) as (
  values
    ('deco', '{"bench": 30, "lamp": 30, "pinwheel": 30, "stump": 30, "hay": 30, "birdhouse": 30, "oillamp": 30, "picnic": 35, "sandcastle": 35,
      "loaves": 35, "bunting": 40, "fire": 40, "topiary": 40, "parasol": 40, "scarecrow": 40, "well": 50, "millstone": 50,
      "mushlamp": 50, "pond": 55, "arch": 65, "flowercart": 65, "hammock": 75, "swing": 85, "pergola": 90, "rowboat": 110,
      "fountain": 125, "booth": 125, "windmill": 140, "bell": 210, "greenhouse": 245, "lighthouse": 280}'::jsonb),
    ('wear', '{"stripe": 30, "hearttee": 30, "shirt": 35, "polo": 35, "hoodie": 40, "knit": 40, "cardigan": 40, "vest": 40, "blouse": 40,
      "sailor": 50, "denim": 65, "puffer": 65, "varsity": 70, "shorts": 20, "jeans": 30, "skirt": 30, "jogger": 30, "wides": 35,
      "pleat": 35, "slacks": 35, "longsk": 40, "cargo": 40, "tutu": 55, "pajama": 50, "dress": 65, "overall": 65, "farmer": 65,
      "rain": 70, "floral": 75, "apron": 85, "suit": 105, "choir": 105, "shepherd": 110, "twin": 110, "hanbok": 125, "durumagi": 125,
      "tux": 125, "baji": 125, "linen": 140, "gown": 140, "sheep": 140, "coat": 175, "sandal": 15, "gomu": 20, "sneak": 30, "mary": 30,
      "loafer": 30, "boots": 30, "bunnysh": 35, "heels": 35, "oxford": 35, "fur": 40, "sprout": 15, "straw": 20, "beanie": 20, "cap": 20,
      "bucket": 20, "ribbon": 20, "party": 20, "beret": 30, "flower": 30, "scarf": 30, "bunny": 35, "bear": 35, "chef": 35, "santa": 35,
      "olive": 40, "phones": 40, "turban": 40, "sunhat": 40, "fedora": 50, "gat": 65, "jokduri": 65, "crown": 105, "round": 20,
      "square": 20, "sun": 30, "heartg": 35, "starg": 35, "bowtie": 20, "tie": 20, "kerchief": 20, "muffler": 30, "jingle": 30,
      "cross": 35, "lei": 35, "pearls": 40, "epearl": 20, "ehoop": 20, "eleaf": 20, "estar": 30, "eflower": 30, "pack": 35,
      "satchel": 35, "shellb": 55, "cape": 65, "bfly": 85, "guitar": 85, "wings": 105, "icecream": 15, "bible": 20, "ball": 20,
      "pinwheel": 20, "bouquet": 30, "basket": 30, "net": 30, "lantern": 35, "crook": 35, "doll": 40, "lyre": 70}'::jsonb),
    ('sky', '{"cherry": 55, "sunset": 65, "autumn": 65, "snow": 70, "night": 85}'::jsonb),
    ('kit', '{"stone": 20, "flower": 35, "fence": 30}'::jsonb),
    ('land', '{"1": 105, "2": 175, "3": 280}'::jsonb),
    ('plot', '{"2": 20, "3": 30, "4": 40, "5": 55, "6": 70, "7": 85}'::jsonb)
), f as (
  select user_id, state, case when jsonb_typeof(state->'plots') = 'array' then jsonb_array_length(state->'plots') else 0 end as plots,
    case when state->>'land' ~ '^[0-3]$' then (state->>'land')::int else 0 end as land from forests
), own (user_id, kind, key, n) as (
  select user_id, 'deco', i->>'t', 1 from f, jsonb_array_elements(case when jsonb_typeof(state->'items') = 'array' then state->'items' else '[]' end) i
  union all select user_id, 'deco', s.key, s.value::int from f, jsonb_each_text(case when jsonb_typeof(state->'stock') = 'object' then state->'stock' else '{}' end) s where s.value ~ '^[1-9][0-9]{0,3}$'
  union all select distinct user_id, 'wear', k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'wear') = 'array' then state->'wear' else '[]' end) k
  union all select distinct user_id, 'sky', k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'skies') = 'array' then state->'skies' else '[]' end) k
  union all select distinct user_id, 'kit', k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'kits') = 'array' then state->'kits' else '[]' end) k
  union all select user_id, 'land', g::text, 1 from f, generate_series(1, land) g
  union all select user_id, 'plot', g::text, 1 from f, generate_series(2, plots - 1) g
), spent as (
  select user_id, -sum(amount) as amount from ledger where rule = 'forest' group by user_id
), back as (
  select o.user_id, least(sum(o.n * (c.list->>o.key)::int), floor(max(s.amount) * 0.75))::int as amount
  from own o join cut c on c.kind = o.kind and c.list ? o.key join spent s on s.user_id = o.user_id
  group by o.user_id
), paid as (
  update users u set talent = u.talent + b.amount from back b where u.id = b.user_id and b.amount > 0 returning u.id, b.amount
)
insert into ledger (user_id, amount, note) select id, amount, '말씀의숲 차액 환불' from paid;
-- 값이 내렸다고 알리는 창을 숲의 첫 화면에 언제까지 띄울지
alter table forest_settings add column sale_until timestamptz;
update forest_settings set sale_until = now() + interval '7 days';
