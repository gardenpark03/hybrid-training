-- 하이브리드 루틴 앱 · Supabase 동기화용 테이블
-- Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣고 Run (한 번만)

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

create index if not exists records_user_synced_idx on public.records (user_id, synced_at);

alter table public.records enable row level security;

drop policy if exists "records_select_own" on public.records;
drop policy if exists "records_insert_own" on public.records;
drop policy if exists "records_update_own" on public.records;
drop policy if exists "records_delete_own" on public.records;

create policy "records_select_own" on public.records for select to authenticated using (user_id = auth.uid());
create policy "records_insert_own" on public.records for insert to authenticated with check (user_id = auth.uid());
create policy "records_update_own" on public.records for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "records_delete_own" on public.records for delete to authenticated using (user_id = auth.uid());

-- 여러 행을 한 번에 저장. 서버에 있는 것보다 최신(updated_at)일 때만 덮어씀
create or replace function public.upsert_records(rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  n integer;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.records (user_id, collection, id, data, updated_at, deleted, synced_at)
  select auth.uid(), r ->> 'collection', r ->> 'id', r -> 'data', (r ->> 'updated_at')::bigint, coalesce((r ->> 'deleted')::boolean, false), now()
  from jsonb_array_elements(rows) as r
  on conflict (user_id, collection, id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted,
        synced_at = now()
    where public.records.updated_at < excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.upsert_records(jsonb) from public, anon;
grant execute on function public.upsert_records(jsonb) to authenticated;
