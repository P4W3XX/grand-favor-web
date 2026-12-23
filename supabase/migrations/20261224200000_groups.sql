-- Grupy do 5 osób ze wspólnymi zadaniami. Każdy, kto przyjął zaproszenie, może dodawać, zmieniać i kończyć zadania grupy.

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = trim(name) and length(name) between 1 and 30),
  created_at timestamptz not null default now()
);
-- invited: zaproszenie bez odpowiedzi, owner: zarządza grupą
create table public.members (
  group_id uuid not null references public.groups on delete cascade,
  member uuid not null references public.profiles on delete cascade,
  role text not null default 'invited' check (role in ('owner', 'member', 'invited')),
  invited_by uuid references public.profiles on delete set null,
  joined_at timestamptz not null default now(),
  primary key (group_id, member)
);
create index on public.members (member);

-- W zadaniu grupy owner to osoba, która je dodała, a null = nie ma jej już w grupie. seen_by: kto z grupy już je otworzył
alter table public.tasks add column group_id uuid references public.groups on delete cascade, add column seen_by uuid[] not null default '{}',
  alter column owner drop not null, add check (owner is not null or group_id is not null);
create index on public.tasks (group_id);
-- news: ktoś z grupy zrobił zadanie, a właściciel wpisu jeszcze o tym nie wie
alter table public.history add column news boolean not null default false;

-- Osobna funkcja, bo zasada dostępu do `members` nie może sama pytać o `members`.
create function public.my_groups() returns setof uuid language sql stable security definer set search_path = '' as $$
  select group_id from public.members where member = auth.uid() and role <> 'invited';
$$;

alter table public.groups enable row level security;
alter table public.members enable row level security;
create policy "swoje grupy i zaproszenia" on public.groups for select to authenticated
  using (exists (select from public.members m where m.group_id = groups.id and m.member = (select auth.uid())));
create policy "usunięcie grupy, którą się zarządza" on public.groups for delete to authenticated
  using (exists (select from public.members m where m.group_id = groups.id and m.member = (select auth.uid()) and m.role = 'owner'));
create policy "siebie i osoby ze swoich grup" on public.members for select to authenticated
  using (member = (select auth.uid()) or group_id in (select public.my_groups()));
revoke all on public.groups, public.members from anon, authenticated;
grant select, delete on public.groups to authenticated;
grant select on public.members to authenticated;

drop policy "zadania zlecone i dostane" on public.tasks;
create policy "zadania zlecone, dostane i ze swoich grup" on public.tasks for select to authenticated
  using (case when group_id is null then owner = (select auth.uid()) or doer = (select auth.uid()) else group_id in (select public.my_groups()) end);

-- Osoby z jednej grupy widzą swoje imiona, ale dopiero po przyjęciu zaproszenia.
drop policy "swój profil i znajomych" on public.profiles;
create policy "swój profil, znajomych i osób z grup" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (select from public.contacts c where c.owner = (select auth.uid()) and c.friend = profiles.id and c.status <> 'sent')
    or exists (select from public.members m where m.member = profiles.id and m.role <> 'invited' and m.group_id in (select public.my_groups())));

-- p_id: null = nowa grupa. p_people: id z kontaktów, zaprosić można tylko znajomego z kontem.
create function public.save_group(p_id uuid, p_name text, p_people text[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); crew uuid := p_id;
begin
  if me is null then raise exception 'login'; end if;
  if crew is null then
    if (select count(*) from public.members where member = me and role = 'owner') >= 20 then raise exception 'groups'; end if;
    insert into public.groups (name) values (trim(p_name)) returning id into crew;
    insert into public.members (group_id, member, role) values (crew, me, 'owner');
  else
    -- zmiana blokuje wiersz grupy, więc dwa zapisy naraz nie przekroczą 5 osób
    update public.groups set name = trim(p_name) where id = crew and exists (select from public.members where group_id = crew and member = me and role = 'owner');
    if not found then raise exception 'forbidden'; end if;
  end if;
  insert into public.members (group_id, member, invited_by) select crew, c.friend, me from public.contacts c
    where c.owner = me and c.id = any(p_people) and c.friend is not null and c.status = 'accepted' on conflict do nothing;
  if (select count(*) from public.members where group_id = crew) > 5 then raise exception 'limit'; end if;
  return crew;
end $$;

create function public.join_group(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.members set role = 'member', joined_at = now() where group_id = p_id and member = auth.uid() and role = 'invited';
$$;

-- Każdy może wyjść albo odrzucić zaproszenie, a osoba, która zarządza grupą, może też usunąć z niej kogoś innego.
create function public.leave_group(p_id uuid, p_member uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.members where group_id = p_id and member = p_member
    and (p_member = auth.uid() or exists (select from public.members where group_id = p_id and member = auth.uid() and role = 'owner'));
$$;

-- Zadania dodane przez tę osobę zostają w grupie. Zarządzanie przechodzi na osobę, która jest w niej najdłużej, a pusta grupa znika.
create function public.member_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set owner = null where group_id = old.group_id and owner = old.member;
  if not exists (select from public.members where group_id = old.group_id and role <> 'invited') then
    delete from public.groups where id = old.group_id;
  elsif old.role = 'owner' then
    update public.members set role = 'owner' where group_id = old.group_id and member = (
      select member from public.members where group_id = old.group_id and role = 'member' order by joined_at, member limit 1);
  end if;
  return null;
end $$;
create trigger member_gone after delete on public.members for each row execute function public.member_gone();

-- Przed usunięciem konta, bo inaczej razem z nim zniknęłyby zadania, które ta osoba dodała do grup.
create function public.leave_all() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.members where member = old.id;
  return old;
end $$;
create trigger leave_all before delete on public.profiles for each row execute function public.leave_all();

-- Jak wcześniej, a do tego `group` w p_after dodaje zadanie do grupy. Z grupy nie da się go wyjąć, bo zniknęłoby reszcie.
create or replace function public.save_task(p_id text, p_before jsonb, p_after jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks; d jsonb; k text; a jsonb; b jsonb; who uuid; crew uuid := (p_after->>'group')::uuid; full_edit boolean := true;
begin
  if me is null then raise exception 'login'; end if;
  p_before := p_before - 'group'; p_after := p_after - 'group';
  select * into t from public.tasks where id = p_id for update;
  if not found then
    if p_before is not null then return; end if; -- ktoś je właśnie usunął albo zrobił
    d := p_after;
  else
    full_edit := case when t.group_id is null then t.owner = me else t.group_id in (select public.my_groups()) end;
    if not full_edit and (t.group_id is not null or t.doer is distinct from me) then raise exception 'forbidden'; end if;
    if p_before is null then return; end if; -- powtórzony zapis tego samego nowego zadania
    d := t.data;
    for k in select jsonb_object_keys(p_before || p_after) loop
      a := p_before->k; b := p_after->k;
      continue when a is not distinct from b or (not full_edit and (b is null or k not in ('items', 'shops', 'goal')));
      if b is null then d := d - k;
      elsif k in ('items', 'shops') and jsonb_typeof(a) = 'array' and jsonb_typeof(b) = 'array' and jsonb_typeof(d->k) = 'array' then
        d := jsonb_set(d, array[k], public.merge_list(d->k, a, b));
      elsif k = 'goal' and a - 'now' = b - 'now' and d->'goal' ? 'now' then
        d := jsonb_set(d, '{goal,now}', to_jsonb(greatest(0, round((d#>>'{goal,now}')::numeric + (b->>'now')::numeric - (a->>'now')::numeric, 2))));
      else d := d || jsonb_build_object(k, b);
      end if;
    end loop;
  end if;
  crew := case when t.group_id is not null then t.group_id when full_edit then crew end;
  if crew is not null then
    if crew not in (select public.my_groups()) then raise exception 'forbidden'; end if;
    d := d || '{"doer": null, "fan": null}'; -- to id z kontaktów jednej osoby, a dla reszty grupy nic nie znaczą
  elsif full_edit then
    select friend into who from public.contacts where owner = me and id = d->>'doer' and status = 'accepted';
  else who := t.doer;
  end if;
  insert into public.tasks as x (id, owner, doer, data, group_id, seen_by) values (p_id, me, who, d, crew, array[me])
  on conflict (id) do update set data = excluded.data, doer = excluded.doer, seen = x.seen and x.doer is not distinct from excluded.doer,
    group_id = excluded.group_id, seen_by = case when x.group_id is null then excluded.seen_by else x.seen_by end;
end $$;

-- Zadanie grupy kończy albo usuwa każdy z niej. Wykonane trafia do historii wszystkich, a pozostali dowiadują się, kto je zrobił.
create or replace function public.end_task(p_id text, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks; boss public.contacts;
begin
  delete from public.tasks where id = p_id and group_id in (select public.my_groups()) returning * into t;
  if t.id is not null then
    if not p_done then return; end if;
    perform public.remember(m.member, t, jsonb_build_object('group', jsonb_build_object('id', g.id, 'name', g.name), 'by', me))
      from public.members m join public.groups g on g.id = m.group_id where m.group_id = t.group_id and m.role <> 'invited';
    update public.history set news = true where id = p_id and owner <> me and owner in (select member from public.members where group_id = t.group_id and role <> 'invited');
    return;
  end if;
  delete from public.tasks where id = p_id and owner = me and group_id is null returning * into t;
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

create or replace function public.read_news(p_ids text[]) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.tasks set seen = true where id = any(p_ids) and doer = me;
  update public.tasks set seen_by = seen_by || me where id = any(p_ids) and group_id in (select public.my_groups()) and me <> all(seen_by);
  update public.history set news = false where id = any(p_ids) and owner = me and news;
  delete from public.tasks where id = any(p_ids) and owner = me and state = 'done';
  update public.tasks set state = 'open', news_by = null where id = any(p_ids) and owner = me and state = 'refused';
end $$;

create or replace function public.notify_users() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid[]; u uuid;
begin
  if tg_table_name = 'tasks' then
    who := array[old.owner, old.doer, new.owner, new.doer] || array(select member from public.members where group_id in (old.group_id, new.group_id) and role <> 'invited');
  elsif tg_table_name = 'contacts' then who := array[old.owner, new.owner];
  elsif tg_table_name = 'members' then who := array[old.member, new.member] || array(select member from public.members where group_id in (old.group_id, new.group_id));
  elsif tg_table_name = 'groups' then who := array(select member from public.members where group_id = new.id);
  else who := array(select owner from public.contacts where friend = new.id) || array(select b.member from public.members a join public.members b using (group_id) where a.member = new.id) || new.id;
  end if;
  for u in select distinct x from unnest(who) x where x is not null loop
    perform realtime.send('{}'::jsonb, 'change', 'user:' || u, true);
  end loop;
  return null;
end $$;
create trigger notify_users after insert or update or delete on public.members for each row execute function public.notify_users();
create trigger notify_users after update on public.groups for each row execute function public.notify_users();

revoke execute on function public.my_groups(), public.save_group(uuid, text, text[]), public.join_group(uuid), public.leave_group(uuid, uuid), public.member_gone(), public.leave_all() from public, anon, authenticated;
grant execute on function public.my_groups(), public.save_group(uuid, text, text[]), public.join_group(uuid), public.leave_group(uuid, uuid) to authenticated;
