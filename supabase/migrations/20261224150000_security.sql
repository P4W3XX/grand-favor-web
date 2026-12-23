-- Zabezpieczenia po testach włamania.

-- 1. Samo wysłanie zaproszenia nie pokazuje imienia i nazwiska. Do zgody widać tylko nick, który i tak trzeba znać.
drop policy "swój profil i znajomych" on public.profiles;
create policy "swój profil i znajomych" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (select from public.contacts c where c.owner = (select auth.uid()) and c.friend = profiles.id and c.status <> 'sent'));
update public.contacts c set name = '@' || p.nick from public.profiles p where p.id = c.friend and c.status = 'sent' and c.name = '';

create or replace function public.invite(p_nick text, p_relation text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid; mine public.contacts;
begin
  if me is null then raise exception 'login'; end if;
  select id into them from public.profiles where nick = p_nick;
  if them is null then raise exception 'nobody'; end if;
  if them = me then raise exception 'self'; end if;
  select * into mine from public.contacts where owner = me and friend = them;
  if mine.status = 'received' then perform public.accept(mine.id, p_relation); return; end if;
  if found then raise exception 'already'; end if;
  if (select count(*) from public.contacts where owner = me and status = 'sent') >= 50 then raise exception 'limit'; end if; -- masowe zaproszenia
  insert into public.contacts (owner, friend, name, relation, status) values (me, them, '@' || p_nick, p_relation, 'sent'), (them, me, '', 'friend', 'received');
end $$;

create or replace function public.accept(p_id text, p_relation text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid;
begin
  update public.contacts set status = 'accepted', relation = p_relation where owner = me and id = p_id and status = 'received' returning friend into them;
  -- pusta nazwa = imię i nazwisko z konta
  if them is not null then update public.contacts set status = 'accepted', name = case when name like '@%' then '' else name end where owner = them and friend = me; end if;
end $$;

-- 2. Jedno konto nie zapcha bazy ani nie obciąży jej jednym zapisem.
create function public.not_too_many() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'tasks' then
    if exists (select from public.tasks where id = new.id) then return new; end if; -- save_task zapisuje tak też zmiany
    select count(*) into n from public.tasks where owner = new.owner;
  else
    if new.status = 'received' then return new; end if; -- cudze zaproszenia nie zabierają miejsca
    select count(*) into n from public.contacts where owner = new.owner and status <> 'received';
  end if;
  if n >= 500 then raise exception 'limit'; end if;
  return new;
end $$;
create trigger not_too_many before insert on public.tasks for each row execute function public.not_too_many();
create trigger not_too_many before insert on public.contacts for each row execute function public.not_too_many();

-- Powtórzone id na liście mnożyły się przez siebie, więc 60 rzeczy dawało ponad 200 tysięcy.
create or replace function public.merge_list(cur jsonb, a jsonb, b jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(v order by o), '[]') from (
    select case when y.e is distinct from x.e and y.e is not null then y.e else c.e end as v, c.o
    from jsonb_array_elements(cur) with ordinality c(e, o)
    left join (select distinct on (e->>'id') e from jsonb_array_elements(a) i(e)) x on x.e->>'id' = c.e->>'id'
    left join (select distinct on (e->>'id') e from jsonb_array_elements(b) i(e)) y on y.e->>'id' = c.e->>'id'
    where x.e is null or y.e is not null
    union all
    select n.e, 1000000 + n.o from jsonb_array_elements(b) with ordinality n(e, o)
    where not exists (select from jsonb_array_elements(a) x(e) where x.e->>'id' = n.e->>'id') and not exists (select from jsonb_array_elements(cur) c(e) where c.e->>'id' = n.e->>'id')
  ) q;
$$;

-- Historia trzyma krótki wpis i 200 ostatnich zadań, tyle samo pokazuje strona.
create or replace function public.remember(p_owner uuid, t public.tasks, p_people jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.history (owner, id, data) select p_owner, t.id, jsonb_strip_nulls(p_people || jsonb_build_object(
    'title', left(t.data->>'title', 60), 'icon', left(t.data->>'icon', 60), 'big', case when t.data->'big' = 'true' then true end, 'at', case when length(place::text) <= 100 then place end))
  from (select coalesce(nullif(t.data->'at', 'null'), t.data#>'{shops,0,at}') as place) p
  on conflict do nothing;
  delete from public.history h where h.owner = p_owner and h.id in (select id from public.history where owner = p_owner order by done_at desc, id offset 200);
$$;

-- 3. Bez potwierdzania e-maila ktoś mógł założyć konto na cudzy adres i czekać, aż właściciel wejdzie na nie przez Google.
-- Przy pierwszym wejściu przez Google stare hasło i stare logowania przestają więc działać.
create function public.google_takes_over() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update auth.users set encrypted_password = null where id = new.user_id and encrypted_password <> '';
  if found then delete from auth.sessions where user_id = new.user_id; end if;
  return null;
end $$;
create trigger google_takes_over after insert on auth.identities for each row when (new.provider = 'google') execute function public.google_takes_over();

revoke execute on function public.not_too_many(), public.google_takes_over() from public, anon, authenticated;
