-- =====================================================================
-- SwingLab: accounts, statistieken, vrienden, groepen, klassement en uitdagingen
-- Eenmalig uitvoeren in Supabase: SQL Editor > New query > plakken > Run.
-- Je mag het gerust opnieuw uitvoeren: bestaande gegevens blijven behouden.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tabellen ----------

-- Profiel: naam, foto, vriendcode en instellingen (die je op al je toestellen terugkrijgt)
create table if not exists public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        text not null default 'Speler' check (char_length(display_name) between 1 and 40),
  avatar_url          text check (avatar_url is null or char_length(avatar_url) < 500),
  friend_code         text not null unique default upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 6)),
  settings            jsonb not null default '{}'::jsonb,
  settings_updated_at timestamptz not null default now(),
  created_at          timestamptz not null default now()
);

-- Statistieken per toestel: elk toestel schrijft alleen zijn eigen rij, de app telt ze op
create table if not exists public.device_stats (
  user_id    uuid not null references auth.users (id) on delete cascade,
  device_id  text not null check (char_length(device_id) between 8 and 64),
  stats      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id)
);

-- Vrienden: een verzoek (pending) wordt een vriendschap (accepted) zodra de ander het aanvaardt
create table if not exists public.friendships (
  requester  uuid not null references auth.users (id) on delete cascade,
  addressee  uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

-- Clubs of groepen, met een code om lid te worden
create table if not exists public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  code       text not null unique default upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 6)),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Scores van tv-rondes, voor het klassement
create table if not exists public.scores (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sport        text not null check (sport in ('padel', 'tennis', 'pickleball')),
  drill        text not null check (char_length(drill) <= 20),
  level        text not null check (level in ('rustig', 'normaal', 'snel')),
  score        integer not null check (score between 0 and 99999),
  perfect      integer check (perfect between 0 and 50),
  good         integer check (good between 0 and 50),
  miss         integer check (miss between 0 and 50),
  outs         integer check (outs between 0 and 50),
  best_speed   integer check (best_speed between 0 and 300),
  challenge_id uuid,
  created_at   timestamptz not null default now()
);
create index if not exists scores_lookup on public.scores (sport, drill, level, created_at desc);

-- Uitdagingen: allebei een ronde van dezelfde training spelen, de hoogste score wint
create table if not exists public.challenges (
  id               uuid primary key default gen_random_uuid(),
  challenger       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  opponent         uuid not null references auth.users (id) on delete cascade,
  sport            text not null check (sport in ('padel', 'tennis', 'pickleball')),
  drill            text not null check (char_length(drill) <= 20),
  level            text not null check (level in ('rustig', 'normaal', 'snel')),
  challenger_score integer,
  opponent_score   integer,
  status           text not null default 'open' check (status in ('open', 'declined', 'done')),
  created_at       timestamptz not null default now(),
  check (challenger <> opponent)
);

-- ---------- Hulpfuncties (veilig, zonder elkaar eindeloos aan te roepen) ----------

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

create or replace function public.share_group(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members m1 join group_members m2 on m1.group_id = m2.group_id
    where m1.user_id = a and m2.user_id = b
  );
$$;

create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;

-- Mag ik deze speler zien? Jezelf, vrienden, groepsgenoten en wie je een vriendschapsverzoek stuurde of kreeg
create or replace function public.can_see(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid()
      or are_friends(auth.uid(), other)
      or share_group(auth.uid(), other)
      or exists (
        select 1 from friendships
        where (requester = auth.uid() and addressee = other)
           or (requester = other and addressee = auth.uid())
      );
$$;

-- Nieuw account: maak meteen een profiel aan
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Speler'), 40))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Acties die de app oproept ----------

-- Vriend toevoegen met een vriendcode. Had die persoon jou al gevraagd, dan zijn jullie meteen vrienden.
create or replace function public.add_friend(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them uuid;
  them_name text;
begin
  if me is null then raise exception 'not_logged_in'; end if;
  select id, display_name into them, them_name from profiles where friend_code = upper(trim(p_code));
  if them is null then raise exception 'code_not_found'; end if;
  if them = me then raise exception 'own_code'; end if;
  if exists (select 1 from friendships where requester = them and addressee = me) then
    update friendships set status = 'accepted' where requester = them and addressee = me;
    return them_name;
  end if;
  insert into friendships (requester, addressee) values (me, them) on conflict do nothing;
  return them_name;
end;
$$;

create or replace function public.accept_friend(p_requester uuid) returns void
language sql security definer set search_path = public as $$
  update friendships set status = 'accepted' where requester = p_requester and addressee = auth.uid();
$$;

create or replace function public.remove_friend(p_other uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships
  where (requester = auth.uid() and addressee = p_other) or (requester = p_other and addressee = auth.uid());
$$;

create or replace function public.create_group(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  insert into groups (name, created_by) values (left(trim(p_name), 60), auth.uid()) returning * into g;
  insert into group_members (group_id, user_id) values (g.id, auth.uid());
  return g.code;
end;
$$;

create or replace function public.join_group(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  select * into g from groups where code = upper(trim(p_code));
  if g.id is null then raise exception 'code_not_found'; end if;
  insert into group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return g.name;
end;
$$;

create or replace function public.leave_group(p_group uuid) returns void
language sql security definer set search_path = public as $$
  delete from group_members where group_id = p_group and user_id = auth.uid();
  delete from groups where id = p_group and not exists (select 1 from group_members where group_id = p_group);
$$;

-- Score bij een uitdaging invullen; de uitdaging is klaar zodra beide spelers gespeeld hebben
create or replace function public.submit_challenge_score(p_challenge uuid, p_score integer) returns challenges
language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  if p_score < 0 or p_score > 99999 then raise exception 'bad_score'; end if;
  update challenges set
    challenger_score = case when challenger = auth.uid() and challenger_score is null then p_score else challenger_score end,
    opponent_score   = case when opponent   = auth.uid() and opponent_score   is null then p_score else opponent_score end
  where id = p_challenge and status = 'open' and (challenger = auth.uid() or opponent = auth.uid())
  returning * into c;
  if c.id is null then raise exception 'challenge_not_open'; end if;
  if c.challenger_score is not null and c.opponent_score is not null then
    update challenges set status = 'done' where id = c.id returning * into c;
  end if;
  return c;
end;
$$;

create or replace function public.decline_challenge(p_challenge uuid) returns void
language sql security definer set search_path = public as $$
  update challenges set status = 'declined'
  where id = p_challenge and opponent = auth.uid() and status = 'open';
$$;

-- Account en alle gegevens verwijderen (de profielfoto wist de app vooraf zelf)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  delete from groups g where g.created_by = auth.uid()
    and not exists (select 1 from group_members m where m.group_id = g.id and m.user_id <> auth.uid());
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------- Wie mag wat (Row Level Security) ----------

alter table public.profiles      enable row level security;
alter table public.device_stats  enable row level security;
alter table public.friendships   enable row level security;
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
alter table public.scores        enable row level security;
alter table public.challenges    enable row level security;

drop policy if exists profiles_read   on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_read   on public.profiles for select to authenticated using (public.can_see(id));
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists stats_read  on public.device_stats;
drop policy if exists stats_write on public.device_stats;
drop policy if exists stats_change on public.device_stats;
drop policy if exists stats_delete on public.device_stats;
create policy stats_read   on public.device_stats for select to authenticated using (public.can_see(user_id));
create policy stats_write  on public.device_stats for insert to authenticated with check (user_id = auth.uid());
create policy stats_change on public.device_stats for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy stats_delete on public.device_stats for delete to authenticated using (user_id = auth.uid());

drop policy if exists friends_read on public.friendships;
create policy friends_read on public.friendships for select to authenticated using (requester = auth.uid() or addressee = auth.uid());

drop policy if exists groups_read  on public.groups;
drop policy if exists members_read on public.group_members;
create policy groups_read  on public.groups        for select to authenticated using (public.is_member(id));
create policy members_read on public.group_members for select to authenticated using (public.is_member(group_id));

drop policy if exists scores_read   on public.scores;
drop policy if exists scores_insert on public.scores;
drop policy if exists scores_delete on public.scores;
create policy scores_read   on public.scores for select to authenticated using (public.can_see(user_id));
create policy scores_insert on public.scores for insert to authenticated with check (user_id = auth.uid());
create policy scores_delete on public.scores for delete to authenticated using (user_id = auth.uid());

drop policy if exists challenges_read   on public.challenges;
drop policy if exists challenges_insert on public.challenges;
create policy challenges_read   on public.challenges for select to authenticated using (challenger = auth.uid() or opponent = auth.uid());
create policy challenges_insert on public.challenges for insert to authenticated
  with check (challenger = auth.uid() and public.are_friends(auth.uid(), opponent) and challenger_score is null and opponent_score is null and status = 'open');

-- Niet-ingelogde bezoekers mogen niets
revoke all on public.profiles, public.device_stats, public.friendships, public.groups, public.group_members, public.scores, public.challenges from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.device_stats to authenticated;
grant select on public.friendships, public.groups, public.group_members to authenticated;
grant select, insert, delete on public.scores to authenticated;
grant select, insert on public.challenges to authenticated;

revoke execute on function public.add_friend(text), public.accept_friend(uuid), public.remove_friend(uuid),
  public.create_group(text), public.join_group(text), public.leave_group(uuid),
  public.submit_challenge_score(uuid, integer), public.decline_challenge(uuid), public.delete_my_account() from anon, public;
grant execute on function public.add_friend(text), public.accept_friend(uuid), public.remove_friend(uuid),
  public.create_group(text), public.join_group(text), public.leave_group(uuid),
  public.submit_challenge_score(uuid, integer), public.decline_challenge(uuid), public.delete_my_account() to authenticated;

-- ---------- Profielfoto's: verwijderd (versie 49) ----------
-- De profielafbeelding is nu het 3D-karakter. De opslag van foto's wordt niet meer gebruikt.
drop policy if exists avatars_read   on storage.objects;
drop policy if exists avatars_insert on storage.objects;
drop policy if exists avatars_update on storage.objects;
drop policy if exists avatars_delete on storage.objects;
update public.profiles set avatar_url = null where avatar_url is not null;
-- Verwijder daarna in het dashboard (Storage) de bucket 'avatars' met de oude foto's.

-- =====================================================================
--  VERSIE 49: OVERZICHT, BEHEERDER EN ONLINE UITNODIGINGEN
--  Veilig om opnieuw uit te voeren.
-- =====================================================================

-- ---------- 1. Leesbare kolommen in profiles ----------
-- De app bewaart alles in de kolom settings (JSON). Een trigger zet daaruit de belangrijkste
-- gegevens in gewone kolommen, zodat je in het dashboard in één oogopslag ziet wie wat draagt en welke rang iedereen heeft.
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists points integer not null default 0;
alter table public.profiles add column if not exists title text;
alter table public.profiles add column if not exists division_padel integer not null default 0;
alter table public.profiles add column if not exists division_tennis integer not null default 0;
alter table public.profiles add column if not exists division_pickleball integer not null default 0;
alter table public.profiles add column if not exists rank_points_padel integer not null default 0;
alter table public.profiles add column if not exists rank_points_tennis integer not null default 0;
alter table public.profiles add column if not exists rank_points_pickleball integer not null default 0;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists skin text;
alter table public.profiles add column if not exists hair text;
alter table public.profiles add column if not exists beard text;
alter table public.profiles add column if not exists hair_color text;
alter table public.profiles add column if not exists shirt text;
alter table public.profiles add column if not exists shorts text;
alter table public.profiles add column if not exists shoes text;
alter table public.profiles add column if not exists extra text;
alter table public.profiles add column if not exists racket jsonb;
alter table public.profiles add column if not exists avatar jsonb;
alter table public.profiles add column if not exists unlocked text[] not null default '{}';
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
create index if not exists profiles_username_idx on public.profiles (lower(username));

-- ---------- 2. Beheerder ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- divisienamen (0 = Brons ... 6 = Legende)
create or replace function public.division_name(d integer) returns text language sql immutable as $$
  select (array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende'])[least(greatest(coalesce(d,0),0),6) + 1];
$$;

-- ---------- 3. Trigger: kolommen <-> settings ----------
create or replace function public.profiles_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare s jsonb; a jsonb; from_app boolean;
begin
  -- niemand maakt zichzelf beheerder (behalve via de SQL-editor of als bestaande beheerder)
  if tg_op = 'UPDATE' and new.is_admin is distinct from old.is_admin and auth.uid() is not null and not public.is_admin() then
    new.is_admin := old.is_admin;
  end if;
  from_app := tg_op = 'INSERT' or new.settings is distinct from old.settings;
  if from_app then
    s := coalesce(new.settings, '{}'::jsonb); a := s -> 'avatar';
    new.username   := coalesce(nullif(new.display_name, ''), new.username);
    new.points     := coalesce((s ->> 'points')::numeric::int, new.points, 0);
    new.title      := coalesce(s ->> 'title', new.title);
    new.division_padel        := coalesce((s #>> '{career,padel,div}')::int, new.division_padel, 0);
    new.division_tennis       := coalesce((s #>> '{career,tennis,div}')::int, new.division_tennis, 0);
    new.division_pickleball   := coalesce((s #>> '{career,pickleball,div}')::int, new.division_pickleball, 0);
    new.rank_points_padel     := coalesce((s #>> '{career,padel,pts}')::numeric::int, new.rank_points_padel, 0);
    new.rank_points_tennis    := coalesce((s #>> '{career,tennis,pts}')::numeric::int, new.rank_points_tennis, 0);
    new.rank_points_pickleball:= coalesce((s #>> '{career,pickleball,pts}')::numeric::int, new.rank_points_pickleball, 0);
    if a is not null then
      new.avatar := a; new.gender := a ->> 'gender'; new.skin := a ->> 'skin'; new.hair := a ->> 'hair'; new.beard := a ->> 'beard';
      new.hair_color := a ->> 'hairCol'; new.shirt := a ->> 'shirt'; new.shorts := a ->> 'shorts'; new.shoes := a ->> 'shoes'; new.extra := a ->> 'extra'; new.racket := a -> 'racket';
    end if;
    if jsonb_typeof(s -> 'owned') = 'array' then new.unlocked := array(select jsonb_array_elements_text(s -> 'owned')); end if;
  else
    -- de beheerder paste kolommen aan: terugschrijven naar settings, zodat de app het overneemt
    s := coalesce(new.settings, '{}'::jsonb);
    s := jsonb_set(s, '{points}', to_jsonb(new.points));
    if new.title is not null then s := jsonb_set(s, '{title}', to_jsonb(new.title)); end if;
    s := jsonb_set(s, '{career}', coalesce(s -> 'career', '{}'::jsonb));
    s := jsonb_set(s, '{career,padel}', coalesce(s #> '{career,padel}', '{}'::jsonb) || jsonb_build_object('div', new.division_padel, 'pts', new.rank_points_padel));
    s := jsonb_set(s, '{career,tennis}', coalesce(s #> '{career,tennis}', '{}'::jsonb) || jsonb_build_object('div', new.division_tennis, 'pts', new.rank_points_tennis));
    s := jsonb_set(s, '{career,pickleball}', coalesce(s #> '{career,pickleball}', '{}'::jsonb) || jsonb_build_object('div', new.division_pickleball, 'pts', new.rank_points_pickleball));
    s := jsonb_set(s, '{owned}', to_jsonb(coalesce(new.unlocked, '{}')));
    if new.shirt is not null then
      s := jsonb_set(s, '{avatar}', coalesce(s -> 'avatar', '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('gender', new.gender, 'skin', new.skin, 'hair', new.hair, 'beard', new.beard,
        'hairCol', new.hair_color, 'shirt', new.shirt, 'shorts', new.shorts, 'shoes', new.shoes, 'extra', new.extra)));
    end if;
    new.settings := s; new.settings_updated_at := now();
    new.username := coalesce(nullif(new.display_name, ''), new.username);
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_sync on public.profiles;
create trigger profiles_sync before insert or update on public.profiles for each row execute function public.profiles_sync();
update public.profiles set settings = settings;   -- kolommen meteen vullen voor bestaande accounts

-- ---------- 4. Beveiliging: de beheerder ziet en wijzigt alles ----------
drop policy if exists profiles_admin_read on public.profiles;
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_read   on public.profiles for select to authenticated using (public.is_admin());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists stats_admin_read on public.device_stats;       create policy stats_admin_read on public.device_stats for select to authenticated using (public.is_admin());
drop policy if exists friends_admin_read on public.friendships;      create policy friends_admin_read on public.friendships for select to authenticated using (public.is_admin());
drop policy if exists groups_admin_read on public.groups;            create policy groups_admin_read on public.groups for select to authenticated using (public.is_admin());
drop policy if exists members_admin_read on public.group_members;    create policy members_admin_read on public.group_members for select to authenticated using (public.is_admin());
drop policy if exists scores_admin_read on public.scores;            create policy scores_admin_read on public.scores for select to authenticated using (public.is_admin());
drop policy if exists challenges_admin_read on public.challenges;    create policy challenges_admin_read on public.challenges for select to authenticated using (public.is_admin());

-- ---------- 5. Online uitnodigingen ----------
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  sport text,
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;
drop policy if exists invites_read on public.invites;
drop policy if exists invites_insert on public.invites;
drop policy if exists invites_delete on public.invites;
create policy invites_read   on public.invites for select to authenticated using (from_user = auth.uid() or to_user = auth.uid() or public.is_admin());
create policy invites_insert on public.invites for insert to authenticated with check (from_user = auth.uid() and public.are_friends(from_user, to_user));
create policy invites_delete on public.invites for delete to authenticated using (from_user = auth.uid() or to_user = auth.uid());

-- ---------- 6. Spelersoverzicht: een gewone tabel die je in het dashboard kunt aanpassen ----------
-- Elke wijziging in de app komt hier vanzelf in. Pas je hier iets aan (punten, divisie, kleding, ...),
-- dan gaat dat naar profiles en van daaruit naar de app van die speler.
do $$ begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'spelers_overzicht' and c.relkind = 'v') then
    execute 'drop view public.spelers_overzicht';
  end if;
end $$;
create table if not exists public.spelers_overzicht (
  id uuid primary key references public.profiles(id) on delete cascade,
  speler text, punten integer, titel text,
  divisie_padel text, divisie_tennis text, divisie_pickleball text,
  ranking_padel integer, ranking_tennis integer, ranking_pickleball integer,
  geslacht text, kapsel text, baard text, haarkleur text, shirt text, broek text, schoenen text, extra text,
  racket jsonb, vrijgespeeld text[], beheerder boolean not null default false, laatst_gewijzigd timestamptz
);
create or replace function public.division_index(t text) returns integer language sql immutable as $$
  select coalesce(array_position(array['brons','zilver','goud','platina','diamant','pro','legende'], lower(trim(coalesce(t, 'brons')))) - 1, 0);
$$;
-- van profiles naar het overzicht
create or replace function public.overzicht_from_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.spelers_overzicht as o (id, speler, punten, titel, divisie_padel, divisie_tennis, divisie_pickleball, ranking_padel, ranking_tennis, ranking_pickleball,
    geslacht, kapsel, baard, haarkleur, shirt, broek, schoenen, extra, racket, vrijgespeeld, beheerder, laatst_gewijzigd)
  values (new.id, new.username, new.points, new.title, public.division_name(new.division_padel), public.division_name(new.division_tennis), public.division_name(new.division_pickleball),
    new.rank_points_padel, new.rank_points_tennis, new.rank_points_pickleball, new.gender, new.hair, new.beard, new.hair_color, new.shirt, new.shorts, new.shoes, new.extra,
    new.racket, new.unlocked, new.is_admin, new.updated_at)
  on conflict (id) do update set speler = excluded.speler, punten = excluded.punten, titel = excluded.titel, divisie_padel = excluded.divisie_padel, divisie_tennis = excluded.divisie_tennis,
    divisie_pickleball = excluded.divisie_pickleball, ranking_padel = excluded.ranking_padel, ranking_tennis = excluded.ranking_tennis, ranking_pickleball = excluded.ranking_pickleball,
    geslacht = excluded.geslacht, kapsel = excluded.kapsel, baard = excluded.baard, haarkleur = excluded.haarkleur, shirt = excluded.shirt, broek = excluded.broek, schoenen = excluded.schoenen,
    extra = excluded.extra, racket = excluded.racket, vrijgespeeld = excluded.vrijgespeeld, beheerder = excluded.beheerder, laatst_gewijzigd = excluded.laatst_gewijzigd;
  return new;
end $$;
drop trigger if exists overzicht_sync on public.profiles;
create trigger overzicht_sync after insert or update on public.profiles for each row execute function public.overzicht_from_profile();
-- van het overzicht naar profiles (alleen bij een rechtstreekse aanpassing in het overzicht)
create or replace function public.overzicht_to_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  update public.profiles set
    display_name = coalesce(nullif(new.speler, ''), display_name), points = coalesce(new.punten, points), title = new.titel,
    division_padel = public.division_index(new.divisie_padel), division_tennis = public.division_index(new.divisie_tennis), division_pickleball = public.division_index(new.divisie_pickleball),
    rank_points_padel = coalesce(new.ranking_padel, rank_points_padel), rank_points_tennis = coalesce(new.ranking_tennis, rank_points_tennis), rank_points_pickleball = coalesce(new.ranking_pickleball, rank_points_pickleball),
    gender = new.geslacht, hair = new.kapsel, beard = new.baard, hair_color = new.haarkleur, shirt = new.shirt, shorts = new.broek, shoes = new.schoenen, extra = new.extra,
    unlocked = coalesce(new.vrijgespeeld, '{}'), is_admin = new.beheerder
  where id = new.id;
  return new;
end $$;
drop trigger if exists overzicht_edit on public.spelers_overzicht;
create trigger overzicht_edit after update on public.spelers_overzicht for each row execute function public.overzicht_to_profile();
alter table public.spelers_overzicht enable row level security;
drop policy if exists overzicht_admin_read on public.spelers_overzicht;
drop policy if exists overzicht_admin_update on public.spelers_overzicht;
create policy overzicht_admin_read   on public.spelers_overzicht for select to authenticated using (public.is_admin());
create policy overzicht_admin_update on public.spelers_overzicht for update to authenticated using (public.is_admin()) with check (public.is_admin());
update public.profiles set updated_at = updated_at;   -- het overzicht meteen vullen voor bestaande accounts

-- ---------- 7. Jezelf beheerder maken (één keer, in de SQL-editor) ----------
-- Vervang 'Victor' door je eigen spelersnaam in de app:
-- update public.profiles set is_admin = true where username = 'Victor';
