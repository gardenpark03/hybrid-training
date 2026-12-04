-- 하이브리드 루틴 앱 · Supabase 동기화 (로그인 없이 '동기화 코드'로)
-- Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣고 Run (여러 번 실행해도 안전)
--
-- 앱이 기기에서 만든 무작위 동기화 코드(120비트)의 SHA-256 값으로 기록을 묶어요.
-- 테이블은 API로 직접 읽거나 쓸 수 없고, 코드를 아는 쪽만 아래 함수로 읽고 써요.
-- 앱에는 publishable(anon) 키만 넣어요. service_role / secret 키는 절대 넣지 마세요.

-- 예전 로그인 방식(초기 버전) 정리
drop function if exists public.upsert_records(jsonb);
drop table if exists public.records;

create table if not exists public.sync_records (
  space text not null,                 -- sha256(동기화 코드)
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (space, collection, id)
);

create index if not exists sync_records_space_synced_idx on public.sync_records (space, synced_at);

-- 정책 없이 RLS만 켜고 권한도 빼 둠 → API로는 아무도 테이블에 직접 접근 못 함
alter table public.sync_records enable row level security;
revoke all on table public.sync_records from public, anon, authenticated;

-- 보내기: 서버에 있는 것보다 최신(updated_at)일 때만 덮어씀. 바뀐 행 수를 돌려줌
create or replace function public.sync_push(code text, items jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  sp text;
  n integer;
begin
  if code is null or length(code) < 20 or code !~ '^[0-9A-Z]+$' then
    raise exception 'invalid sync code' using errcode = '22023';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 500 then
    raise exception 'too many items' using errcode = '22023';
  end if;
  sp := encode(sha256(convert_to(code, 'UTF8')), 'hex');
  -- 남이 공개 키로 서버를 창고처럼 쓰지 못하게 공간은 최대 3개까지
  if not exists (select 1 from public.sync_records where space = sp)
     and (select count(distinct space) from public.sync_records) >= 3 then
    raise exception 'sync space limit reached' using errcode = '53400';
  end if;
  insert into public.sync_records (space, collection, id, data, updated_at, deleted, synced_at)
  select sp, r ->> 'collection', r ->> 'id', r -> 'data', (r ->> 'updated_at')::bigint, coalesce((r ->> 'deleted')::boolean, false), clock_timestamp()
  from jsonb_array_elements(items) as r
  on conflict (space, collection, id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted,
        synced_at = clock_timestamp()
    where public.sync_records.updated_at < excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- 받기: since 이후 서버에서 바뀐 행 (skip으로 페이지 넘김, 한 번에 최대 1000개)
create or replace function public.sync_pull(code text, since timestamptz, skip integer default 0, max_rows integer default 1000)
returns table (collection text, id text, data jsonb, updated_at bigint, deleted boolean, synced_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select r.collection, r.id, r.data, r.updated_at, r.deleted, r.synced_at
  from public.sync_records r
  where r.space = encode(sha256(convert_to(code, 'UTF8')), 'hex')
    and r.synced_at > since
  order by r.synced_at, r.collection, r.id
  offset greatest(skip, 0)
  limit least(greatest(max_rows, 1), 1000);
$$;

-- 이 코드로 서버에 저장된 기록 수와 마지막 저장 시각 (다른 기기 연결할 때 확인용)
create or replace function public.sync_stats(code text)
returns table (record_count bigint, last_synced timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select count(*) filter (where not r.deleted), max(r.synced_at)
  from public.sync_records r
  where r.space = encode(sha256(convert_to(code, 'UTF8')), 'hex');
$$;

revoke all on function public.sync_push(text, jsonb) from public;
revoke all on function public.sync_pull(text, timestamptz, integer, integer) from public;
revoke all on function public.sync_stats(text) from public;
grant execute on function public.sync_push(text, jsonb) to anon, authenticated;
grant execute on function public.sync_pull(text, timestamptz, integer, integer) to anon, authenticated;
grant execute on function public.sync_stats(text) to anon, authenticated;
