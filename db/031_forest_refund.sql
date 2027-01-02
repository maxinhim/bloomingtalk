-- 말씀의숲에서 달란트를 내고 산 것의 수. 이만큼만 환불한다. {"deco:bench": 2, "wear:cap": 1}
alter table forests add column paid jsonb not null default '{}';
-- 전에 산 것은 지금 가진 것을 세어 적는다. 이웃과 성경 인물에게 선물로 받은 것, 처음부터 있던 꽃 두 송이는 뺀다
with f as (
  select user_id, state, case when jsonb_typeof(state->'plots') = 'array' then jsonb_array_length(state->'plots') else 0 end as plots,
    case when state->>'land' ~ '^[0-3]$' then (state->>'land')::int else 0 end as land from forests
), own (user_id, key, n) as (
  select user_id, case when i->>'t' = 'flower' then 'seed:flower' else 'deco:' || (i->>'t') end, 1
    from f, jsonb_array_elements(case when jsonb_typeof(state->'items') = 'array' then state->'items' else '[]' end) i
  union all select user_id, 'deco:' || s.key, s.value::int from f, jsonb_each_text(case when jsonb_typeof(state->'stock') = 'object' then state->'stock' else '{}' end) s where s.value ~ '^[1-9][0-9]{0,3}$'
  union all select distinct user_id, 'wear:' || k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'wear') = 'array' then state->'wear' else '[]' end) k
  union all select distinct user_id, 'sky:' || k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'skies') = 'array' then state->'skies' else '[]' end) k where k <> 'spring'
  union all select distinct user_id, 'kit:' || k, 1 from f, jsonb_array_elements_text(case when jsonb_typeof(state->'kits') = 'array' then state->'kits' else '[]' end) k
  union all select user_id, 'land:' || g, 1 from f, generate_series(1, land) g
  union all select user_id, 'plot:' || g, 1 from f, generate_series(2, plots - 1) g
  union all select user_id, 'seed:flower', -2 from f
  union all select g.owner_id, 'deco:' || g.item, -1 from forest_gifts g join f on f.user_id = g.owner_id and g.id <= case when f.state->>'gift' ~ '^[0-9]{1,15}$' then (f.state->>'gift')::bigint else 0 end
  union all select user_id, 'wear:' || hat, -1 from f, (values ('ruth', 'straw'), ('lydia', 'scarf'), ('david', 'beanie'), ('rebekah', 'flower'), ('daniel', 'crown')) h (folk, hat)
    where state->'wear' ? hat and state->'folk'->folk->>'h' ~ '^[3-5]$'
), sums as (
  select user_id, key, sum(n)::int as n from own group by user_id, key having sum(n) > 0
)
update forests f set paid = s.paid from (select user_id, jsonb_object_agg(key, n) as paid from sums group by user_id) s where s.user_id = f.user_id;
