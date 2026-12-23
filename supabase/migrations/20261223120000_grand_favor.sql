-- Grand Favor: konta, znajomi i zadania. Każdy widzi tylko swoje dane i zadania, które zlecił albo dostał.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nick text not null unique check (nick ~ '^[a-z0-9._]{3,20}$'),
  first text not null default '' check (length(first) <= 80),
  last text not null default '' check (length(last) <= 80),
  emoji text not null default '' check (emoji = '' or emoji ~ '^/faces/[a-z]{1,20}\.webp$') -- tylko nasze obrazki, bo widzą je inni
);

-- Każda strona ma własny wiersz, bo Mama jest dla mnie rodziną, a dla znajomego znajomą. friend: null = osoba bez konta
create table public.contacts (
  owner uuid not null references public.profiles on delete cascade,
  id text not null default gen_random_uuid()::text check (length(id) between 1 and 60),
  friend uuid references public.profiles on delete cascade check (friend <> owner),
  name text not null default '' check (length(name) <= 80),
  relation text not null default 'friend' check (relation in ('partner', 'family', 'friend')),
  hearts int not null default 0 check (hearts >= 0),
  status text not null default 'accepted' check (status in ('accepted', 'sent', 'received')),
  created_at timestamptz not null default now(),
  primary key (owner, id),
  unique (owner, friend)
);
create index on public.contacts (friend);

-- doer: konto osoby, która robi zadanie, null = właściciel albo ktoś bez konta. state i news_by: wiadomość dla właściciela
create table public.tasks (
  id text primary key check (length(id) between 1 and 60),
  owner uuid not null references public.profiles on delete cascade,
  doer uuid references public.profiles on delete set null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) <= 60000),
  seen boolean not null default false,
  state text not null default 'open' check (state in ('open', 'done', 'refused')),
  news_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index on public.tasks (owner);
create index on public.tasks (doer);

alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.tasks enable row level security;

create policy "swój profil i znajomych" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (select from public.contacts c where c.owner = (select auth.uid()) and c.friend = profiles.id));
create policy "zmiana swojego profilu" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "swoje kontakty" on public.contacts for select to authenticated using (owner = (select auth.uid()));
create policy "nowa osoba bez konta" on public.contacts for insert to authenticated with check (owner = (select auth.uid()) and friend is null and status = 'accepted');
create policy "zmiana swojego kontaktu" on public.contacts for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "usunięcie swojego kontaktu" on public.contacts for delete to authenticated using (owner = (select auth.uid()));
create policy "zadania zlecone i dostane" on public.tasks for select to authenticated using (owner = (select auth.uid()) or doer = (select auth.uid()));

-- Zaproszeń i zadań nie zapisuje się wprost, tylko funkcjami niżej, które pilnują zgody drugiej strony.
revoke all on public.profiles, public.contacts, public.tasks from anon, authenticated;
grant select, update (nick, first, last, emoji) on public.profiles to authenticated;
grant select, insert, delete, update (name, relation, hearts) on public.contacts to authenticated;
grant select on public.tasks to authenticated;

create function public.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := new.raw_user_meta_data;
begin
  insert into public.profiles (id, nick, first, last, emoji) values (new.id, m->>'nick', left(coalesce(m->>'first', ''), 80), left(coalesce(m->>'last', ''), 80),
    case when m->>'emoji' ~ '^/faces/[a-z]{1,20}\.webp$' then m->>'emoji' else '' end);
  return new;
end $$;
create trigger new_profile after insert on auth.users for each row execute function public.new_profile();

create function public.nick_free(p_nick text) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select from public.profiles where nick = p_nick);
$$;

create function public.delete_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

-- Zaproszenie po nicku. Gdy druga osoba zaprosiła wcześniej, od razu są znajomymi.
create function public.invite(p_nick text, p_relation text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid; mine public.contacts;
begin
  if me is null then raise exception 'login'; end if;
  select id into them from public.profiles where nick = p_nick;
  if them is null then raise exception 'nobody'; end if;
  if them = me then raise exception 'self'; end if;
  select * into mine from public.contacts where owner = me and friend = them;
  if mine.status = 'received' then perform public.accept(mine.id, p_relation); return; end if;
  if found then raise exception 'already'; end if;
  insert into public.contacts (owner, friend, relation, status) values (me, them, p_relation, 'sent'), (them, me, 'friend', 'received');
end $$;

create function public.accept(p_id text, p_relation text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid;
begin
  update public.contacts set status = 'accepted', relation = p_relation where owner = me and id = p_id and status = 'received' returning friend into them;
  if them is not null then update public.contacts set status = 'accepted' where owner = them and friend = me; end if;
end $$;

-- Usunięcie działa w obie strony i zabiera zadania zlecone tej osobie.
create function public.contact_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.tasks where owner = old.owner and data->>'doer' = old.id;
  update public.tasks set data = data || '{"fan": null}' where owner = old.owner and data->>'fan' = old.id;
  delete from public.contacts where owner = old.friend and friend = old.owner;
  return null;
end $$;
create trigger contact_gone after delete on public.contacts for each row execute function public.contact_gone();

-- Łączy listy po id: zmienione, dodane i usunięte rzeczy z `b` trafiają na listę, a cudze zmiany w `cur` zostają.
create function public.merge_list(cur jsonb, a jsonb, b jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(v order by o), '[]') from (
    select case when y.e is distinct from x.e and y.e is not null then y.e else c.e end as v, c.o
    from jsonb_array_elements(cur) with ordinality c(e, o)
    left join jsonb_array_elements(a) x(e) on x.e->>'id' = c.e->>'id'
    left join jsonb_array_elements(b) y(e) on y.e->>'id' = c.e->>'id'
    where x.e is null or y.e is not null
    union all
    select n.e, 1000000 + n.o from jsonb_array_elements(b) with ordinality n(e, o)
    where not exists (select from jsonb_array_elements(a) x(e) where x.e->>'id' = n.e->>'id') and not exists (select from jsonb_array_elements(cur) c(e) where c.e->>'id' = n.e->>'id')
  ) q;
$$;

-- Zapisuje tylko różnicę między `p_before` i `p_after`, żeby dwie osoby mogły naraz odhaczać tę samą listę. p_before: null = nowe zadanie
create function public.save_task(p_id text, p_before jsonb, p_after jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks; d jsonb; k text; a jsonb; b jsonb; who uuid;
begin
  if me is null then raise exception 'login'; end if;
  select * into t from public.tasks where id = p_id for update;
  if not found then
    if p_before is not null then return; end if; -- ktoś je właśnie usunął albo zrobił
    d := p_after;
  else
    if t.owner <> me and t.doer is distinct from me then raise exception 'forbidden'; end if;
    if p_before is null then return; end if; -- powtórzony zapis tego samego nowego zadania
    d := t.data;
    for k in select jsonb_object_keys(p_before || p_after) loop
      a := p_before->k; b := p_after->k;
      continue when a is not distinct from b or (t.owner <> me and (b is null or k not in ('items', 'shops', 'goal')));
      if b is null then d := d - k;
      elsif k in ('items', 'shops') and jsonb_typeof(a) = 'array' and jsonb_typeof(b) = 'array' and jsonb_typeof(d->k) = 'array' then
        d := jsonb_set(d, array[k], public.merge_list(d->k, a, b));
      elsif k = 'goal' and a - 'now' = b - 'now' and d->'goal' ? 'now' then
        d := jsonb_set(d, '{goal,now}', to_jsonb(greatest(0, round((d#>>'{goal,now}')::numeric + (b->>'now')::numeric - (a->>'now')::numeric, 2))));
      else d := d || jsonb_build_object(k, b);
      end if;
    end loop;
  end if;
  if t.id is null or t.owner = me then
    select friend into who from public.contacts where owner = me and id = d->>'doer' and status = 'accepted';
  else who := t.doer;
  end if;
  insert into public.tasks as x (id, owner, doer, data) values (p_id, me, who, d)
  on conflict (id) do update set data = excluded.data, doer = excluded.doer, seen = x.seen and x.doer is not distinct from excluded.doer;
end $$;

-- Zrobione przez znajomego czeka, aż właściciel się o tym dowie. Odrzucone wraca do właściciela.
create function public.end_task(p_id text, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks;
begin
  delete from public.tasks where id = p_id and owner = me;
  if found then return; end if;
  update public.tasks set state = case when p_done then 'done' else 'refused' end, news_by = me, doer = null, data = data || '{"doer": null}' where id = p_id and doer = me returning * into t;
  -- serduszko u właściciela dla osoby, która miała docenić zadanie
  if p_done and t.id is not null then update public.contacts set hearts = hearts + 1 where owner = t.owner and id = t.data->>'fan'; end if;
end $$;

-- Potwierdzenie, że wiadomość o zadaniu została pokazana.
create function public.read_news(p_ids text[]) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.tasks set seen = true where id = any(p_ids) and doer = me;
  delete from public.tasks where id = any(p_ids) and owner = me and state = 'done';
  update public.tasks set state = 'open', news_by = null where id = any(p_ids) and owner = me and state = 'refused';
end $$;

-- Na żywo: każdy słucha własnego kanału, a baza daje na nim znak „coś się zmieniło”. Samej treści tam nie ma.
create function public.notify_users() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid[]; u uuid;
begin
  if tg_table_name = 'tasks' then who := array[old.owner, old.doer, new.owner, new.doer];
  elsif tg_table_name = 'contacts' then who := array[old.owner, new.owner];
  else who := array(select owner from public.contacts where friend = new.id) || new.id;
  end if;
  for u in select distinct x from unnest(who) x where x is not null loop
    perform realtime.send('{}'::jsonb, 'change', 'user:' || u, true);
  end loop;
  return null;
end $$;
create trigger notify_users after insert or update or delete on public.tasks for each row execute function public.notify_users();
create trigger notify_users after insert or update or delete on public.contacts for each row execute function public.notify_users();
create trigger notify_users after update on public.profiles for each row execute function public.notify_users();

create policy "swój kanał" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);

revoke execute on function public.new_profile(), public.nick_free(text), public.delete_account(), public.invite(text, text), public.accept(text, text), public.contact_gone(), public.merge_list(jsonb, jsonb, jsonb),
  public.save_task(text, jsonb, jsonb), public.end_task(text, boolean), public.read_news(text[]), public.notify_users() from public, anon, authenticated;
grant execute on function public.nick_free(text) to anon, authenticated;
grant execute on function public.delete_account(), public.invite(text, text), public.accept(text, text), public.save_task(text, jsonb, jsonb), public.end_task(text, boolean), public.read_news(text[]) to authenticated;
