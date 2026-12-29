-- Derive daily values from the original observations, including those made before this migration.
-- A missing offer on the final check stays missing; it never becomes a zero-dollar sale.
create view daily_prices as
with samples as (
  select game, checked, store, price, (checked at time zone 'Asia/Kathmandu')::date as day
  from history
), closes as (
  select distinct on (game, day) game, day, checked, store, price,
    min(price) over daily as low, max(price) over daily as high, count(*) over daily as checks
  from samples
  window daily as (partition by game, day)
  order by game, day, checked desc
)
select *, case when day - lag(day) over series = 1 then price - lag(price) over series end as change
from closes
window series as (partition by game order by day);
