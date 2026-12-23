-- Link do jednego zadania dla osoby bez konta. Kto go ma, widzi tylko to zadanie, odhacza rzeczy i kończy zadanie.
alter table public.tasks add column link uuid unique;

-- Link należy do osoby, która robi zadanie, więc po jej zmianie przestaje działać.
create function public.new_doer() returns trigger language plpgsql set search_path = '' as $$
begin
  new.link := null;
  return new;
end $$;
create trigger new_doer before update on public.tasks for each row when (old.data->>'doer' is distinct from new.data->>'doer') execute function public.new_doer();

create function public.share_task(p_id text) returns uuid language sql security definer set search_path = '' as $$
  update public.tasks t set link = coalesce(t.link, gen_random_uuid())
  where t.id = p_id and t.owner = auth.uid() and t.state = 'open' and exists (select from public.contacts c where c.owner = t.owner and c.id = t.data->>'doer' and c.friend is null)
  returning t.link;
$$;

-- Tylko to, co potrzebne do zrobienia zadania. Brak wyniku = zadanie zrobione, usunięte albo zlecone komuś innemu.
create function public.link_task(p_link uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'data', (select jsonb_object_agg(key, value) from jsonb_each(t.data) where key in ('title', 'text', 'at', 'items', 'shops', 'goal', 'big', 'icon')),
    'from', coalesce(nullif(trim(p.first), ''), '@' || p.nick), 'emoji', p.emoji,
    'fan', (select coalesce(nullif(c.name, ''), nullif(trim(f.first), ''), '@' || f.nick) from public.contacts c left join public.profiles f on f.id = c.friend
      where c.owner = t.owner and c.id = t.data->>'fan' and c.id is distinct from t.data->>'doer'))
  from public.tasks t join public.profiles p on p.id = t.owner where t.link = p_link and t.state = 'open';
$$;

create function public.link_check(p_link uuid, p_item text, p_done boolean) returns void language sql security definer set search_path = '' as $$
  update public.tasks set data = jsonb_set(data, '{items}', (
    select jsonb_agg(case when e->>'id' = p_item then e || jsonb_build_object('done', p_done) else e end order by o) from jsonb_array_elements(data->'items') with ordinality i(e, o)))
  where link = p_link and state = 'open' and data->'items' @> jsonb_build_array(jsonb_build_object('id', p_item));
$$;

create function public.link_add(p_link uuid, p_by numeric) returns void language sql security definer set search_path = '' as $$
  update public.tasks set data = jsonb_set(data, '{goal,now}', to_jsonb(least(1000000000, greatest(0, round((data#>>'{goal,now}')::numeric + p_by, 2)))))
  where link = p_link and state = 'open' and jsonb_typeof(data#>'{goal,now}') = 'number' and p_by between -1000000000 and 1000000000;
$$;

-- Jak end_task: zadanie czeka, aż właściciel się dowie, a osoba, która miała je docenić, daje serduszko.
create function public.link_done(p_link uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  update public.tasks set state = 'done' where link = p_link and state = 'open' returning * into t;
  if t.id is null then return false; end if;
  update public.contacts set hearts = hearts + 1 where owner = t.owner and id = t.data->>'fan';
  return true;
end $$;

revoke execute on function public.new_doer(), public.share_task(text), public.link_task(uuid), public.link_check(uuid, text, boolean), public.link_add(uuid, numeric), public.link_done(uuid) from public, anon, authenticated;
grant execute on function public.share_task(text) to authenticated;
grant execute on function public.link_task(uuid), public.link_check(uuid, text, boolean), public.link_add(uuid, numeric), public.link_done(uuid) to anon, authenticated;
