create table api_cache (
  key text primary key, payload jsonb not null, fetched timestamptz not null
);
create index cache_age on api_cache(fetched);
create table limits (
  key text primary key, hits integer not null, expires timestamptz not null
);
create table stores (
  id int primary key, name text not null, icon text not null, active boolean not null
);
create table games (
  id int primary key, title text not null, thumb text not null, steam int,
  score int, reviews int, critic int, year int,
  low int check(low>=0), low_at timestamptz, checked timestamptz
);
create index checked_games on games(checked desc);
create table offers (
  game int references games on delete cascade, store int references stores,
  price int not null check(price>=0), retail int not null check(retail>=0),
  currency text not null default 'USD' check(currency='USD'), deal text not null,
  primary key(game,store)
);
-- A snapshot is the best observed USD price across all stores. Null marks an availability gap.
create table history (
  game int references games on delete cascade, checked timestamptz not null,
  store int references stores, price int check(price>=0), primary key(game,checked)
);
create table sessions (
  id text primary key, expires timestamptz not null
);
create table wishlist (
  owner text references sessions on delete cascade, game int references games on delete cascade,
  created timestamptz not null default now(), primary key(owner,game)
);
create table alerts (
  owner text references sessions on delete cascade, game int references games on delete cascade,
  target int not null check(target>=0), currency text not null check(currency in ('USD','NPR')),
  created timestamptz not null default now(), fired timestamptz, matched int,
  primary key(owner,game)
);
create index watching on alerts(game) where fired is null;
