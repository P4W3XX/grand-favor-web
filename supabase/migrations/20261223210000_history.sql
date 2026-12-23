-- Historia misji: wykonane zadania znikają z `tasks`, a tu zostaje po nich krótki ślad u osoby, która zleciła, i u tej, która zrobiła.
-- data: tytuł, obrazek i miejsce oraz doer, fan i from, czyli id z kontaktów właściciela wpisu
create table public.history (
  owner uuid not null references public.profiles on delete cascade,
  id text not null,
  data jsonb not null,
  done_at timestamptz not null default now(),
  primary key (owner, id)
);
alter table public.history enable row level security;
create policy "swoja historia" on public.history for select to authenticated using (owner = (select auth.uid()));
create policy "czyszczenie swojej historii" on public.history for delete to authenticated using (owner = (select auth.uid()));
revoke all on public.history from anon, authenticated;
grant select, delete on public.history to authenticated;

-- Lista bez własnego miejsca dostaje miejsce pierwszego sklepu.
create function public.remember(p_owner uuid, t public.tasks, p_people jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.history (owner, id, data) values (p_owner, t.id, jsonb_strip_nulls(p_people || jsonb_build_object(
    'title', t.data->'title', 'icon', t.data->'icon', 'big', t.data->'big', 'at', coalesce(nullif(t.data->'at', 'null'), t.data#>'{shops,0,at}'))))
  on conflict do nothing;
$$;

create or replace function public.end_task(p_id text, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks; boss public.contacts;
begin
  delete from public.tasks where id = p_id and owner = me returning * into t;
  if t.id is not null then
    if p_done then perform public.remember(me, t, jsonb_build_object('doer', t.data->'doer', 'fan', t.data->'fan')); end if;
    return;
  end if;
  select * into t from public.tasks where id = p_id and doer = me for update;
  if t.id is null then return; end if;
  update public.tasks set state = case when p_done then 'done' else 'refused' end, news_by = me, doer = null, data = data || '{"doer": null}' where id = p_id;
  if not p_done then return; end if;
  -- serduszko u właściciela dla osoby, która miała docenić zadanie
  update public.contacts set hearts = hearts + 1 where owner = t.owner and id = t.data->>'fan';
  perform public.remember(t.owner, t, jsonb_build_object('doer', t.data->'doer', 'fan', t.data->'fan'));
  select * into boss from public.contacts where owner = me and friend = t.owner;
  perform public.remember(me, t, jsonb_build_object('from', boss.id, 'fan', case when boss.relation <> 'friend' then boss.id end));
end $$;

create or replace function public.link_done(p_link uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  update public.tasks set state = 'done' where link = p_link and state = 'open' returning * into t;
  if t.id is null then return false; end if;
  update public.contacts set hearts = hearts + 1 where owner = t.owner and id = t.data->>'fan';
  perform public.remember(t.owner, t, jsonb_build_object('doer', t.data->'doer', 'fan', t.data->'fan'));
  return true;
end $$;

revoke execute on function public.remember(uuid, public.tasks, jsonb) from public, anon, authenticated;
