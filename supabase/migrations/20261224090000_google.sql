-- Konto z Google nie podaje nicku, więc dostaje tymczasowy „gracz…”, a strona od razu prosi o własny (tempNick w src/logic.ts).
-- Imię i nazwisko przychodzą od Google razem, w full_name.
create or replace function public.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'); whole text := trim(coalesce(m->>'full_name', m->>'name', ''));
begin
  insert into public.profiles (id, nick, first, last, emoji) values (new.id, coalesce(m->>'nick', 'gracz' || left(replace(new.id::text, '-', ''), 10)),
    left(coalesce(m->>'first', split_part(whole, ' ', 1)), 80), left(coalesce(m->>'last', trim(substr(whole, length(split_part(whole, ' ', 1)) + 1))), 80),
    case when m->>'emoji' ~ '^/faces/[a-z]{1,20}\.webp$' then m->>'emoji' else '' end);
  return new;
end $$;
