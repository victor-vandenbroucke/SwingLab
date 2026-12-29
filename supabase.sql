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

-- =====================================================================
--  VERSIE 53: ANTI-CHEAT, SWINGPOINTS, WINKEL, PROFIELFOTO'S, ONLINE KAMERS
--  Veilig om opnieuw uit te voeren.
-- =====================================================================

-- ---------- A. Nieuwe kolommen ----------
alter table public.profiles add column if not exists first_name text;
alter table public.profiles add column if not exists last_name text;
alter table public.profiles add column if not exists coins integer not null default 0;            -- winkelpunten
alter table public.profiles add column if not exists swing_points integer not null default 0;     -- SwingPoints (ranking)
alter table public.profiles add column if not exists division text not null default 'Brons';
alter table public.profiles add column if not exists equipped_gear jsonb;                        -- wat de speler draagt (kleding, racket)
alter table public.profiles add column if not exists unlocked_items text[] not null default '{}';
alter table public.profiles add column if not exists avatar_version integer not null default 0;
alter table public.profiles add column if not exists last_award_at timestamptz;
update public.profiles set coins = greatest(coins, coalesce(points, 0)), unlocked_items = case when cardinality(unlocked_items) = 0 then coalesce(unlocked, '{}') else unlocked_items end;

-- ---------- B. Divisies op basis van SwingPoints ----------
create or replace function public.division_for(sp integer) returns text language sql immutable as $$
  select case when sp >= 3500 then 'Legende' when sp >= 2500 then 'Pro' when sp >= 1800 then 'Diamant' when sp >= 1200 then 'Platina'
              when sp >= 700 then 'Goud' when sp >= 300 then 'Zilver' else 'Brons' end;
$$;
create or replace function public.title_for(d text) returns text language sql immutable as $$
  select case d when 'Legende' then 'SwingLab Legende' when 'Pro' then 'Pro Tour' when 'Diamant' then 'All-Star' when 'Platina' then 'Master'
                when 'Goud' then 'Competitiespeler' when 'Zilver' then 'Clubspeler' else 'Rookie' end;
$$;

-- ---------- C. Bewaking: spelers kunnen beschermde velden niet zelf aanpassen ----------
-- Toegelaten voor een speler zelf: naam, voornaam, achternaam, avatar_version, equipped_gear, settings (zonder punten).
-- Coins, swing_points, division, unlocked_items, titel en is_admin veranderen alleen via de veilige functies hieronder,
-- door de beheerder, of in het Supabase-dashboard.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb;
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_admin() and coalesce(current_setting('swinglab.rpc', true), '') <> '1' then
    new.coins := old.coins; new.swing_points := old.swing_points; new.division := old.division; new.unlocked_items := old.unlocked_items;
    new.is_admin := old.is_admin; new.title := old.title; new.points := old.points; new.unlocked := old.unlocked;
    new.division_padel := old.division_padel; new.division_tennis := old.division_tennis; new.division_pickleball := old.division_pickleball;
    new.rank_points_padel := old.rank_points_padel; new.rank_points_tennis := old.rank_points_tennis; new.rank_points_pickleball := old.rank_points_pickleball;
    new.last_award_at := old.last_award_at;
  end if;
  -- wat de speler draagt komt uit de app (veilig om zelf te kiezen)
  a := new.settings -> 'avatar';
  if a is not null and (tg_op = 'INSERT' or new.settings is distinct from old.settings) then
    new.equipped_gear := a; new.avatar := a; new.gender := a ->> 'gender'; new.skin := a ->> 'skin'; new.hair := a ->> 'hair'; new.beard := a ->> 'beard';
    new.hair_color := a ->> 'hairCol'; new.shirt := a ->> 'shirt'; new.shorts := a ->> 'shorts'; new.shoes := a ->> 'shoes'; new.extra := a ->> 'extra'; new.racket := a -> 'racket';
  end if;
  new.username := coalesce(nullif(trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '')), ''), nullif(new.display_name, ''), new.username);
  new.points := new.coins; new.unlocked := new.unlocked_items;
  new.division := public.division_for(new.swing_points);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_sync on public.profiles;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update on public.profiles for each row execute function public.profiles_guard();

-- ---------- D. Veilige functies (RPC) ----------
-- Na een training of wedstrijd: winkelpunten (coins) en SwingPoints toekennen, met de juiste divisie.
create or replace function public.award_match(p_mode text, p_good integer default 0, p_won boolean default false, p_stronger boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare me public.profiles; c integer := 0; sp integer := 0; before_div text; good integer := least(greatest(coalesce(p_good, 0), 0), 300);
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.last_award_at is not null and me.last_award_at > now() - interval '10 seconds' then raise exception 'Te snel na elkaar'; end if;
  before_div := public.division_for(me.swing_points);
  if p_mode = 'ranked' then sp := case when p_won then (case when p_stronger then 30 else 25 end) else -12 end;     -- ranking: alleen SwingPoints
  elsif p_mode = 'match' then c := good * 10 + case when p_won then 500 else 150 end;                              -- wedstrijd: winkelpunten
  else c := good * 10; end if;                                                                                     -- training: winkelpunten
  perform set_config('swinglab.rpc', '1', true);
  update public.profiles set coins = coins + c, swing_points = greatest(0, swing_points + sp), last_award_at = now() where id = auth.uid() returning * into me;
  -- exclusieve items en titels voor elke bereikte divisie
  update public.profiles set
    unlocked_items = (select array(select distinct unnest(me.unlocked_items || (select array_agg('div:' || lower(d)) from unnest(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende']) with ordinality t(d, n)
                       where n <= array_position(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende'], public.division_for(me.swing_points)))))),
    title = public.title_for(public.division_for(me.swing_points))
  where id = auth.uid() returning * into me;
  return json_build_object('coins', me.coins, 'swing_points', me.swing_points, 'division', me.division, 'title', me.title, 'unlocked_items', me.unlocked_items,
    'promoted', me.division <> before_div and me.swing_points > 0 and sp > 0, 'demoted', me.division <> before_div and sp < 0, 'coins_added', c, 'sp_added', sp);
end $$;

-- De winkel: prijzen staan op de server, niet in de browser.
create table if not exists public.shop_items (id text primary key, price integer not null check (price >= 0));
insert into public.shop_items (id, price) values
  ('hair:kort', 3000),
  ('hair:buzz', 3000),
  ('hair:afro', 6000),
  ('hair:hanenkam', 15000),
  ('hair:cornrows', 8000),
  ('hair:bob', 3000),
  ('hair:lang', 5000),
  ('hair:vlecht', 6000),
  ('hair:boxbraids', 12000),
  ('beard:sik', 4000),
  ('beard:kort', 6000),
  ('beard:vol', 9000),
  ('shirt:navy', 2000),
  ('shirt:rood', 2000),
  ('shirt:groen', 2000),
  ('shirt:oranje', 2000),
  ('shirt:roze', 3000),
  ('shirt:paars', 3000),
  ('shirt:streep', 8000),
  ('shirt:hoepels', 8000),
  ('shirt:ruit', 10000),
  ('shirt:stippen', 10000),
  ('shirt:diagonaal', 12000),
  ('shirt:pro', 20000),
  ('shirt:camo', 30000),
  ('shirt:goud', 60000),
  ('shirt:regenboog', 80000),
  ('shorts:grijs', 1500),
  ('shorts:blauw', 2000),
  ('shorts:groen', 2000),
  ('shorts:oranje', 3000),
  ('shorts:rood', 6000),
  ('shorts:camo', 25000),
  ('shoes:rood', 4000),
  ('shoes:blauw', 4000),
  ('shoes:neon', 15000),
  ('shoes:goud', 50000),
  ('extra:zweetband', 6000),
  ('extra:pet', 10000),
  ('extra:bril', 5000),
  ('extra:zonnebril', 20000),
  ('extra:oorbellen', 4000),
  ('rkshape:padel:traan', 4000),
  ('rkshape:padel:diamant', 8000),
  ('rkshape:tennis:oversize', 4000),
  ('rkshape:tennis:compact', 4000),
  ('rkshape:pickleball:lang', 4000),
  ('rkshape:pickleball:breed', 4000),
  ('rkcol:roze', 1500),
  ('rkcol:paars', 1500),
  ('rkcol:navy', 1500),
  ('rkcol:neon', 6000)
on conflict (id) do update set price = excluded.price;
alter table public.shop_items enable row level security;
drop policy if exists shop_read on public.shop_items;
create policy shop_read on public.shop_items for select to anon, authenticated using (true);

create or replace function public.buy_item(p_item text)
returns json language plpgsql security definer set search_path = public as $$
declare pr integer; me public.profiles;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select price into pr from public.shop_items where id = p_item;
  if pr is null then raise exception 'Onbekend item'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if p_item = any(me.unlocked_items) then return json_build_object('coins', me.coins, 'unlocked_items', me.unlocked_items, 'already', true); end if;
  if me.coins < pr then raise exception 'Niet genoeg punten'; end if;
  perform set_config('swinglab.rpc', '1', true);
  update public.profiles set coins = coins - pr, unlocked_items = array_append(unlocked_items, p_item) where id = auth.uid() returning * into me;
  return json_build_object('coins', me.coins, 'unlocked_items', me.unlocked_items);
end $$;

-- Beheerder: alles van elk account aanpassen (ook via het verborgen paneel in de app)
create or replace function public.admin_update_profile(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  perform set_config('swinglab.rpc', '1', true);
  update public.profiles set
    first_name = coalesce(p ->> 'first_name', first_name), last_name = coalesce(p ->> 'last_name', last_name), display_name = coalesce(p ->> 'display_name', display_name),
    coins = coalesce((p ->> 'coins')::bigint, coins), swing_points = coalesce((p ->> 'swing_points')::bigint, swing_points),
    unlocked_items = coalesce(array(select jsonb_array_elements_text(p -> 'unlocked_items')), unlocked_items), is_admin = coalesce((p ->> 'is_admin')::boolean, is_admin)
  where id = p_id;
end $$;
create or replace function public.admin_delete_profile(p_id uuid) returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  delete from auth.users where id = p_id;
end $$;
-- Je eigen account verwijderen (de app wist eerst je profielfoto uit de opslag)
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.award_match(text, integer, boolean, boolean) from public, anon;
revoke all on function public.buy_item(text) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.admin_update_profile(uuid, jsonb) from public, anon;
revoke all on function public.admin_delete_profile(uuid) from public, anon;
grant execute on function public.award_match(text, integer, boolean, boolean) to authenticated;
grant execute on function public.buy_item(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.admin_update_profile(uuid, jsonb) to authenticated;
grant execute on function public.admin_delete_profile(uuid) to authenticated;
drop policy if exists profiles_admin_delete on public.profiles;
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin());

-- ---------- E. Ranglijst: alleen echte spelers ----------
create or replace view public.ranglijst with (security_invoker = true) as
select id, username, swing_points, division, title, avatar_version, rank() over (order by swing_points desc) as plaats
from public.profiles where coalesce(username, '') <> '' order by swing_points desc;

-- ---------- F. Online kamers ----------
create table if not exists public.rooms (
  code text primary key check (code ~ '^[0-9]{4}$'),
  host uuid not null references public.profiles(id) on delete cascade,
  sport text, open boolean not null default true, created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
drop policy if exists rooms_read on public.rooms; drop policy if exists rooms_write on public.rooms; drop policy if exists rooms_admin on public.rooms;
create policy rooms_read  on public.rooms for select to authenticated using (true);
create policy rooms_write on public.rooms for all to authenticated using (host = auth.uid()) with check (host = auth.uid());
create policy rooms_admin on public.rooms for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- G. Profielfoto's: kleine bestanden, één per speler ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 102400, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 102400, allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png'];
drop policy if exists avatars_read on storage.objects;
drop policy if exists avatars_insert on storage.objects;
drop policy if exists avatars_update on storage.objects;
drop policy if exists avatars_delete on storage.objects;
create policy avatars_read   on storage.objects for select using (bucket_id = 'avatars');
create policy avatars_insert on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------- H. Spelersoverzicht bijwerken met de nieuwe kolommen ----------
alter table public.spelers_overzicht add column if not exists coins integer;
alter table public.spelers_overzicht add column if not exists swing_points integer;
alter table public.spelers_overzicht add column if not exists divisie text;
create or replace function public.overzicht_from_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.spelers_overzicht as o (id, speler, punten, coins, swing_points, divisie, titel, geslacht, kapsel, baard, haarkleur, shirt, broek, schoenen, extra, racket, vrijgespeeld, beheerder, laatst_gewijzigd)
  values (new.id, new.username, new.coins, new.coins, new.swing_points, new.division, new.title, new.gender, new.hair, new.beard, new.hair_color, new.shirt, new.shorts, new.shoes, new.extra, new.racket, new.unlocked_items, new.is_admin, new.updated_at)
  on conflict (id) do update set speler = excluded.speler, punten = excluded.punten, coins = excluded.coins, swing_points = excluded.swing_points, divisie = excluded.divisie, titel = excluded.titel,
    geslacht = excluded.geslacht, kapsel = excluded.kapsel, baard = excluded.baard, haarkleur = excluded.haarkleur, shirt = excluded.shirt, broek = excluded.broek, schoenen = excluded.schoenen,
    extra = excluded.extra, racket = excluded.racket, vrijgespeeld = excluded.vrijgespeeld, beheerder = excluded.beheerder, laatst_gewijzigd = excluded.laatst_gewijzigd;
  return new;
end $$;
create or replace function public.overzicht_to_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  perform set_config('swinglab.rpc', '1', true);
  update public.profiles set display_name = coalesce(nullif(new.speler, ''), display_name), coins = coalesce(new.coins, new.punten, coins), swing_points = coalesce(new.swing_points, swing_points),
    title = new.titel, gender = new.geslacht, hair = new.kapsel, beard = new.baard, hair_color = new.haarkleur, shirt = new.shirt, shorts = new.broek, shoes = new.schoenen, extra = new.extra,
    unlocked_items = coalesce(new.vrijgespeeld, '{}'), is_admin = new.beheerder
  where id = new.id;
  return new;
end $$;
update public.profiles set updated_at = now();

-- =====================================================================
--  VERSIE 61: AANPASSEN IN HET DASHBOARD WERKT OOK VIA DE OUDE KOLOMMEN
-- =====================================================================
create or replace function public.division_start(d text) returns integer language sql immutable as $$
  select case lower(trim(coalesce(d, ''))) when 'legende' then 3500 when 'pro' then 2500 when 'diamant' then 1800 when 'platina' then 1200
    when 'goud' then 700 when 'zilver' then 300 when 'brons' then 0 else null end;
$$;
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb; dash boolean := auth.uid() is null;
begin
  if tg_op = 'UPDATE' and not dash and not public.is_admin() and coalesce(current_setting('swinglab.rpc', true), '') <> '1' then
    new.coins := old.coins; new.swing_points := old.swing_points; new.division := old.division; new.unlocked_items := old.unlocked_items;
    new.is_admin := old.is_admin; new.title := old.title; new.points := old.points; new.unlocked := old.unlocked;
    new.division_padel := old.division_padel; new.division_tennis := old.division_tennis; new.division_pickleball := old.division_pickleball;
    new.rank_points_padel := old.rank_points_padel; new.rank_points_tennis := old.rank_points_tennis; new.rank_points_pickleball := old.rank_points_pickleball;
    new.last_award_at := old.last_award_at;
  end if;
  -- in het dashboard of de SQL-editor: een aanpassing in een oude kolom gaat naar de echte kolom
  if tg_op = 'UPDATE' and (dash or public.is_admin()) then
    if new.points is distinct from old.points and new.coins is not distinct from old.coins then new.coins := coalesce(new.points, 0); end if;
    if new.unlocked is distinct from old.unlocked and new.unlocked_items is not distinct from old.unlocked_items then new.unlocked_items := coalesce(new.unlocked, '{}'); end if;
    if new.division is distinct from old.division and new.swing_points is not distinct from old.swing_points and public.division_start(new.division) is not null then
      new.swing_points := public.division_start(new.division); new.title := public.title_for(public.division_for(new.swing_points));
    end if;
  end if;
  a := new.settings -> 'avatar';
  if a is not null and (tg_op = 'INSERT' or new.settings is distinct from old.settings) then
    new.equipped_gear := a; new.avatar := a; new.gender := a ->> 'gender'; new.skin := a ->> 'skin'; new.hair := a ->> 'hair'; new.beard := a ->> 'beard';
    new.hair_color := a ->> 'hairCol'; new.shirt := a ->> 'shirt'; new.shorts := a ->> 'shorts'; new.shoes := a ->> 'shoes'; new.extra := a ->> 'extra'; new.racket := a -> 'racket';
  end if;
  new.username := coalesce(nullif(trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '')), ''), nullif(new.display_name, ''), new.username);
  new.points := new.coins; new.unlocked := new.unlocked_items;
  new.division := public.division_for(new.swing_points);
  if tg_op = 'UPDATE' and new.swing_points is distinct from old.swing_points then new.title := public.title_for(new.division); end if;
  new.updated_at := now();
  return new;
end $$;
create or replace function public.overzicht_to_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare c bigint; sp bigint;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  c := case when new.coins is distinct from old.coins then new.coins when new.punten is distinct from old.punten then new.punten else null end;
  sp := case when new.swing_points is distinct from old.swing_points then new.swing_points when new.divisie is distinct from old.divisie then public.division_start(new.divisie) else null end;
  perform set_config('swinglab.rpc', '1', true);
  update public.profiles set display_name = coalesce(nullif(new.speler, ''), display_name), coins = coalesce(c, coins), swing_points = coalesce(sp, swing_points),
    title = case when new.titel is distinct from old.titel then new.titel else title end, gender = new.geslacht, hair = new.kapsel, beard = new.baard, hair_color = new.haarkleur, shirt = new.shirt, shorts = new.broek, shoes = new.schoenen, extra = new.extra,
    unlocked_items = coalesce(new.vrijgespeeld, '{}'), is_admin = new.beheerder
  where id = new.id;
  return new;
end $$;

-- =====================================================================
--  VERSIE 66: GROTE GETALLEN (punten en SwingPoints tot ruim 9 triljoen)
-- =====================================================================
drop view if exists public.ranglijst;
do $$ begin
  -- alleen wijzigen als het nog geen groot getaltype is (veilig om opnieuw uit te voeren)
  if (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'coins') <> 'bigint' then
    drop trigger if exists overzicht_sync_upd on public.profiles;
    alter table public.profiles alter column coins type bigint, alter column points type bigint, alter column swing_points type bigint;
  end if;
  if (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'spelers_overzicht' and column_name = 'coins') <> 'bigint' then
    alter table public.spelers_overzicht alter column coins type bigint, alter column punten type bigint, alter column swing_points type bigint;
  end if;
end $$;
create or replace function public.division_for(sp bigint) returns text language sql immutable as $$
  select case when sp >= 3500 then 'Legende' when sp >= 2500 then 'Pro' when sp >= 1800 then 'Diamant' when sp >= 1200 then 'Platina'
              when sp >= 700 then 'Goud' when sp >= 300 then 'Zilver' else 'Brons' end;
$$;
create or replace view public.ranglijst with (security_invoker = true) as
select id, username, swing_points, division, title, avatar_version, rank() over (order by swing_points desc) as plaats
from public.profiles where coalesce(username, '') <> '' order by swing_points desc;

-- =====================================================================
--  VERSIE 67: ROND MAXIMUM (1.000.000.000.000 = duizend miljard) EN NOOIT ONDER 0
-- =====================================================================
create or replace function public.points_cap() returns trigger language plpgsql as $$
begin
  new.coins := least(greatest(coalesce(new.coins, 0), 0), 1000000000000);
  new.swing_points := least(greatest(coalesce(new.swing_points, 0), 0), 1000000000000);
  new.points := new.coins;
  return new;
end $$;
drop trigger if exists zz_points_cap on public.profiles;
create trigger zz_points_cap before insert or update on public.profiles for each row execute function public.points_cap();   -- loopt na de andere triggers (alfabetisch)

-- =====================================================================
--  VERSIE 77: ZUINIGER (minder geheugen en werk voor de database)
-- =====================================================================
-- snel zoeken zonder alles te doorlopen
create index if not exists profiles_swing_points_idx on public.profiles (swing_points desc);
create index if not exists friendships_requester_idx on public.friendships (requester);
create index if not exists friendships_addressee_idx on public.friendships (addressee);
create index if not exists rooms_host_created_idx on public.rooms (host, created_at desc);
create index if not exists rooms_created_idx on public.rooms (created_at);
create index if not exists invites_to_user_idx on public.invites (to_user, created_at desc);

-- het spelersoverzicht alleen bijwerken als er iets verandert dat erin staat
drop trigger if exists overzicht_sync on public.profiles;
create trigger overzicht_sync after insert on public.profiles for each row execute function public.overzicht_from_profile();
drop trigger if exists overzicht_sync_upd on public.profiles;
create trigger overzicht_sync_upd after update on public.profiles for each row
  when (old.username is distinct from new.username or old.coins is distinct from new.coins or old.swing_points is distinct from new.swing_points
        or old.division is distinct from new.division or old.title is distinct from new.title or old.gender is distinct from new.gender
        or old.hair is distinct from new.hair or old.beard is distinct from new.beard or old.hair_color is distinct from new.hair_color
        or old.shirt is distinct from new.shirt or old.shorts is distinct from new.shorts or old.shoes is distinct from new.shoes
        or old.extra is distinct from new.extra or old.racket is distinct from new.racket or old.unlocked_items is distinct from new.unlocked_items
        or old.is_admin is distinct from new.is_admin)
  execute function public.overzicht_from_profile();

-- automatisch opruimen: oude speelmeldingen (na 10 minuten) en oude uitnodigingen en antwoorden (na 30 dagen, sinds versie 201; daarvoor 1 dag)
create or replace function public.cleanup_old() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.rooms where created_at < now() - interval '10 minutes';
  delete from public.invites where created_at < now() - interval '30 days';
  return null;
end $$;
drop trigger if exists rooms_cleanup on public.rooms;
create trigger rooms_cleanup after insert on public.rooms for each statement execute function public.cleanup_old();
drop trigger if exists invites_cleanup on public.invites;
create trigger invites_cleanup after insert on public.invites for each statement execute function public.cleanup_old();
delete from public.rooms where created_at < now() - interval '10 minutes';
delete from public.invites where created_at < now() - interval '30 days';

-- de ranglijst wordt rechtstreeks uit de spelers gelezen: de aparte weergave is niet meer nodig
drop view if exists public.ranglijst;

-- =====================================================================
--  VERSIE 84: BEHEERDER KAN EEN HERSTELMAIL LATEN STUREN (zonder het wachtwoord te kennen)
-- =====================================================================
-- Geeft het e-mailadres van een speler terug, alleen aan een beheerder. De app stuurt daarmee een gewone herstelmail.
create or replace function public.admin_email_of(p_id uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
declare adres text;
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  select email into adres from auth.users where id = p_id;
  return adres;
end $$;
revoke all on function public.admin_email_of(uuid) from public, anon;
grant execute on function public.admin_email_of(uuid) to authenticated;

-- =====================================================================
--  VERSIE 94: ONTBREKENDE WINKELITEMS (blauw en roze haar)
-- =====================================================================
insert into public.shop_items (id, price) values
  ('hairCol:blauw', 12000),
  ('hairCol:roze', 12000)
on conflict (id) do update set price = excluded.price;

-- =====================================================================
--  VERSIE 146: NIEUWE KLEDING EN EXTRA'S IN DE WINKEL (55 stuks)
--  Hoofd, bril, sieraad en pols heten hier allemaal extra:<id>, zodat oude aankopen blijven gelden.
-- =====================================================================
insert into public.shop_items (id, price) values
  ('shirt:lichtblauw', 2000),
  ('shirt:geel', 2000),
  ('shirt:bordeaux', 2000),
  ('shirt:mint', 3000),
  ('shirt:raglan', 9000),
  ('shirt:borstband', 9000),
  ('shirt:krijtstreep', 9000),
  ('shirt:sjerp', 11000),
  ('shirt:helft', 11000),
  ('shirt:golven', 14000),
  ('shirt:verloop', 15000),
  ('shirt:retro', 16000),
  ('shirt:bliksem', 18000),
  ('shirt:mozaiek', 18000),
  ('shirt:neon', 25000),
  ('shirt:galaxy', 70000),
  ('shorts:sport', 2500),
  ('shorts:zoom', 4000),
  ('shorts:zijstreep', 5000),
  ('shorts:wit_streep', 5000),
  ('shorts:verloop', 8000),
  ('shorts:galaxy', 30000),
  ('shoes:sport', 5000),
  ('shoes:tweekleur', 8000),
  ('shoes:retro', 9000),
  ('shoes:zilver', 35000),
  ('shoes:galaxy', 40000),
  ('sokken:hoog', 1500),
  ('sokken:hoogzwart', 1500),
  ('sokken:sport', 2000),
  ('sokken:strepen', 3000),
  ('sokken:retro', 4000),
  ('sokken:knie', 5000),
  ('extra:zweetbandwit', 6000),
  ('extra:zweetbandzwart', 6000),
  ('extra:haarband', 5000),
  ('extra:zonneklep', 8000),
  ('extra:muts', 9000),
  ('extra:petwit', 10000),
  ('extra:petzwart', 10000),
  ('extra:petachter', 12000),
  ('extra:kerstmuts', 12000),
  ('extra:vissershoedje', 14000),
  ('extra:lauwerkrans', 45000),
  ('extra:rond', 6000),
  ('extra:sportbril', 15000),
  ('extra:piloot', 25000),
  ('extra:oorstekers', 3000),
  ('extra:ketting', 18000),
  ('extra:polsband', 3000),
  ('extra:polsbandwit', 3000),
  ('extra:polsbandzwart', 3000),
  ('extra:armsleeve', 8000),
  ('extra:ondershirt', 9000),
  ('extra:horloge', 22000)
on conflict (id) do update set price = excluded.price;

-- =====================================================================
--  VERSIE 150: NIEUWE RACKETVORMEN, KLEUREN, PATRONEN EN WIKKELINGEN (28 stuks)
--  Een kleur, patroon of wikkeling koop je een keer en geldt voor elke sport; een vorm hoort bij een sport.
-- =====================================================================
insert into public.shop_items (id, price) values
  ('rkshape:padel:dubbel', 9000),
  ('rkshape:padel:aero', 14000),
  ('rkshape:tennis:klassiek', 9000),
  ('rkshape:tennis:aero', 14000),
  ('rkshape:pickleball:ovaal', 9000),
  ('rkshape:pickleball:open', 14000),
  ('rkcol:lichtblauw', 1500),
  ('rkcol:turkoois', 1500),
  ('rkcol:bordeaux', 1500),
  ('rkcol:zand', 1500),
  ('rkcol:olijf', 1500),
  ('rkcol:koraal', 2500),
  ('rkcol:lavendel', 2500),
  ('rkcol:titanium', 10000),
  ('rkcol:rosegoud', 15000),
  ('rkcol:parelmoer', 20000),
  ('rkcol:chroom', 25000),
  ('rkprint:lijnen', 3000),
  ('rkprint:verloop', 4000),
  ('rkprint:helft', 4000),
  ('rkprint:golven', 6000),
  ('rkprint:kroon', 6000),
  ('rkprint:geo', 8000),
  ('rkprint:karbon', 10000),
  ('rkprint:topo', 12000),
  ('rkwrap:ribbel', 3000),
  ('rkwrap:tweekleur', 4000),
  ('rkwrap:leer', 7000)
on conflict (id) do update set price = excluded.price;

-- =====================================================================
--  VERSIE 154: BERICHT ALS EEN BEHEERDER IETS AANPAST
--  Elke aanpassing via Beheer laat een bericht na. De app toont het een keer en wist het daarna.
-- =====================================================================
create table if not exists public.beheer_berichten (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  wat jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists beheer_berichten_user_idx on public.beheer_berichten (user_id);
alter table public.beheer_berichten enable row level security;
revoke all on public.beheer_berichten from public, anon, authenticated;
grant select, delete on public.beheer_berichten to authenticated;
drop policy if exists beheer_berichten_read on public.beheer_berichten;
drop policy if exists beheer_berichten_delete on public.beheer_berichten;
create policy beheer_berichten_read   on public.beheer_berichten for select to authenticated using (user_id = (select auth.uid()));
create policy beheer_berichten_delete on public.beheer_berichten for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.admin_update_profile(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare o public.profiles; n public.profiles; w jsonb := '{}'; bij text[]; weg text[];
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  perform set_config('swinglab.rpc', '1', true);
  select * into o from public.profiles where id = p_id for update;
  if not found then raise exception 'Speler niet gevonden'; end if;
  update public.profiles set
    first_name = coalesce(p ->> 'first_name', first_name), last_name = coalesce(p ->> 'last_name', last_name), display_name = coalesce(p ->> 'display_name', display_name),
    coins = coalesce((p ->> 'coins')::bigint, coins), swing_points = coalesce((p ->> 'swing_points')::bigint, swing_points),
    unlocked_items = case when jsonb_typeof(p -> 'unlocked_items') = 'array' then array(select jsonb_array_elements_text(p -> 'unlocked_items')) else unlocked_items end,
    is_admin = coalesce((p ->> 'is_admin')::boolean, is_admin)
  where id = p_id
  returning * into n;
  if n.coins is distinct from o.coins then w := w || jsonb_build_object('coins', jsonb_build_array(coalesce(o.coins, 0), n.coins)); end if;
  if n.swing_points is distinct from o.swing_points then w := w || jsonb_build_object('sp', jsonb_build_array(coalesce(o.swing_points, 0), n.swing_points)); end if;
  if n.username is distinct from o.username then w := w || jsonb_build_object('naam', jsonb_build_array(o.username, n.username)); end if;
  bij := array(select unnest(n.unlocked_items) except select unnest(o.unlocked_items));
  weg := array(select unnest(o.unlocked_items) except select unnest(n.unlocked_items));
  if cardinality(bij) > 0 then w := w || jsonb_build_object('erbij', to_jsonb(bij)); end if;
  if cardinality(weg) > 0 then w := w || jsonb_build_object('weg', to_jsonb(weg)); end if;
  if w <> '{}'::jsonb then insert into public.beheer_berichten (user_id, wat) values (p_id, w); end if;
end $$;
revoke all on function public.admin_update_profile(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_profile(uuid, jsonb) to authenticated;

-- ============================================================
--  VERSIE 157: CLUBSCHILD (vorm.patroon.kleur1.kleur2.symbool)
--  Alleen wie de club maakte mag het aanpassen, of elk lid als die persoon weg is.
-- ============================================================
alter table public.groups add column if not exists schild text;
create or replace function public.club_schild(p_group uuid, p_schild text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if p_schild is null or length(p_schild) > 60 or p_schild !~ '^[a-z]+(\.[a-z]+){4}$' then raise exception 'bad_schild'; end if;
  update groups g set schild = p_schild
   where g.id = p_group
     and exists (select 1 from group_members m where m.group_id = g.id and m.user_id = auth.uid())
     and (g.created_by = auth.uid() or not exists (select 1 from group_members m where m.group_id = g.id and m.user_id = g.created_by));
  if not found then raise exception 'not_allowed'; end if;
end;
$$;
revoke all on function public.club_schild(uuid, text) from public, anon;
grant execute on function public.club_schild(uuid, text) to authenticated;

-- ============================================================
--  VERSIE 162: EEN DUEL ANNULEREN
--  Alleen wie uitdaagde, en alleen zolang het duel niet afgelopen is.
-- ============================================================
create or replace function public.cancel_challenge(p_challenge uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  delete from challenges where id = p_challenge and challenger = auth.uid() and status = 'open';
  if not found then raise exception 'challenge_not_open'; end if;
end;
$$;
revoke all on function public.cancel_challenge(uuid) from public, anon;
grant execute on function public.cancel_challenge(uuid) to authenticated;

-- ============================================================
--  VERSIE 163: ALLEEN DE MAKER PAST DE CLUB AAN
--  Naam, schild en leden. Gaat de maker weg, dan neemt wie het langst lid is de club over.
-- ============================================================
create or replace function public.club_van_mij(p_group uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  if not exists (select 1 from groups g join group_members m on m.group_id = g.id and m.user_id = g.created_by where g.id = p_group and g.created_by = auth.uid()) then raise exception 'not_allowed'; end if;
end;
$$;
create or replace function public.club_schild(p_group uuid, p_schild text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.club_van_mij(p_group);
  if p_schild is null or length(p_schild) > 60 or p_schild !~ '^[a-z]+(\.[a-z]+){4}$' then raise exception 'bad_schild'; end if;
  update groups set schild = p_schild where id = p_group;
end;
$$;
create or replace function public.club_naam(p_group uuid, p_naam text) returns text
language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(p_naam, '')), 60);
begin
  perform public.club_van_mij(p_group);
  if n = '' then raise exception 'bad_name'; end if;
  update groups set name = n where id = p_group;
  return n;
end;
$$;
-- een lid verwijderen: de club krijgt meteen een nieuwe code, anders kan die persoon gewoon terugkomen
create or replace function public.club_lid_weg(p_group uuid, p_lid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  perform public.club_van_mij(p_group);
  if p_lid is null or p_lid = auth.uid() then raise exception 'not_allowed'; end if;
  delete from group_members where group_id = p_group and user_id = p_lid;
  if not found then raise exception 'not_member'; end if;
  update groups set code = upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 6)) where id = p_group returning code into c;
  return c;
end;
$$;
create or replace function public.club_opvolger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update groups g set created_by = (select m.user_id from group_members m where m.group_id = g.id order by m.joined_at, m.user_id limit 1)
   where g.id = old.group_id and (g.created_by is null or g.created_by = old.user_id)
     and exists (select 1 from group_members m where m.group_id = g.id);
  return null;
end;
$$;
drop trigger if exists club_opvolger on public.group_members;
create trigger club_opvolger after delete on public.group_members for each row execute function public.club_opvolger();
revoke all on function public.club_van_mij(uuid), public.club_schild(uuid, text), public.club_naam(uuid, text), public.club_lid_weg(uuid, uuid), public.club_opvolger() from public, anon, authenticated;
grant execute on function public.club_schild(uuid, text), public.club_naam(uuid, text), public.club_lid_weg(uuid, uuid) to authenticated;

-- =====================================================================
--  VERSIE 168: wie mag wat zien (goedgekeurd door Victor)
-- =====================================================================
-- Een open vriendverzoek geeft geen inzage meer in de ander. Wie het verzoek krijgt, mag wel zien wie het stuurt.
create or replace function public.can_see(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid()
      or are_friends(auth.uid(), other)
      or share_group(auth.uid(), other)
      or exists (select 1 from friendships where requester = other and addressee = auth.uid());
$$;

-- Cijfers en scores: alleen van jezelf, van echte vrienden en van je clubgenoten.
create or replace function public.can_see_stats(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid() or are_friends(auth.uid(), other) or share_group(auth.uid(), other);
$$;
revoke all on function public.can_see_stats(uuid) from public, anon;
grant execute on function public.can_see_stats(uuid) to authenticated;
drop policy if exists stats_read on public.device_stats;
create policy stats_read on public.device_stats for select to authenticated using (public.can_see_stats(user_id));
drop policy if exists scores_read on public.scores;
create policy scores_read on public.scores for select to authenticated using (public.can_see_stats(user_id));

-- Naam en foto van wie jij een verzoek stuurde, meer niet: zo weet je nog aan wie.
create or replace function public.mijn_verzoeken() returns table (id uuid, username text, display_name text, avatar_version integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_version
  from friendships f join profiles p on p.id = f.addressee
  where f.requester = auth.uid() and f.status = 'pending';
$$;
revoke all on function public.mijn_verzoeken() from public, anon;
grant execute on function public.mijn_verzoeken() to authenticated;

-- De lijst met profielfoto's is niet meer op te vragen. Een foto tonen blijft werken: dat gaat via haar eigen adres.
drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Kijk mee en Uitnodigen werkten niet: de rechten op deze twee tabellen ontbraken. Een spel is alleen zichtbaar voor vrienden.
revoke all on public.rooms, public.invites from anon, authenticated;
grant select, insert, update, delete on public.rooms to authenticated;
grant select, insert, delete on public.invites to authenticated;
drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select to authenticated using (host = auth.uid() or public.are_friends(auth.uid(), host));

-- =====================================================================
--  VERSIE 184: Kijk mee voor elke speler op een scherm, geen lege clubs (goedgekeurd door Victor)
-- =====================================================================
-- Twee ingelogde spelers op hetzelfde scherm hebben dezelfde code: een rij per speler, niet per code.
alter table public.rooms drop constraint if exists rooms_pkey;
alter table public.rooms add primary key (code, host);

-- Gaat het laatste lid weg (ook door zijn account te verwijderen), dan verdwijnt de club. Vervangt de functie van versie 163.
create or replace function public.club_opvolger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update groups g set created_by = (select m.user_id from group_members m where m.group_id = g.id order by m.joined_at, m.user_id limit 1)
   where g.id = old.group_id and (g.created_by is null or g.created_by = old.user_id)
     and exists (select 1 from group_members m where m.group_id = g.id);
  delete from groups g where g.id = old.group_id and not exists (select 1 from group_members m where m.group_id = g.id);
  return null;
end;
$$;
revoke all on function public.club_opvolger() from public, anon, authenticated;

-- =====================================================================
--  VERSIE 207: TROFEEEN AANPASSEN IN BEHEER
--  { "trofee": [niveau, wat de speler toen zelf verdiend had] }. Leeg = gewoon wat de speler verdient.
-- =====================================================================
alter table public.profiles add column if not exists trofeeen jsonb not null default '{}'::jsonb;

-- Een speler kan zijn eigen trofeeen niet aanpassen, alleen een beheerder.
create or replace function public.trofeeen_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then new.trofeeen := old.trofeeen; end if;
  return new;
end $$;
revoke all on function public.trofeeen_guard() from public, anon, authenticated;
drop trigger if exists trofeeen_guard on public.profiles;
create trigger trofeeen_guard before update on public.profiles for each row
  when (new.trofeeen is distinct from old.trofeeen) execute function public.trofeeen_guard();

-- Vervangt de functie van versie 154: nu ook met trofeeen, en die komen mee in het bericht voor de speler.
create or replace function public.admin_update_profile(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare o public.profiles; n public.profiles; w jsonb := '{}'; bij text[]; weg text[]; tr jsonb;
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  perform set_config('swinglab.rpc', '1', true);
  select * into o from public.profiles where id = p_id for update;
  if not found then raise exception 'Speler niet gevonden'; end if;
  update public.profiles set
    first_name = coalesce(p ->> 'first_name', first_name), last_name = coalesce(p ->> 'last_name', last_name), display_name = coalesce(p ->> 'display_name', display_name),
    coins = coalesce((p ->> 'coins')::bigint, coins), swing_points = coalesce((p ->> 'swing_points')::bigint, swing_points),
    unlocked_items = case when jsonb_typeof(p -> 'unlocked_items') = 'array' then array(select jsonb_array_elements_text(p -> 'unlocked_items')) else unlocked_items end,
    trofeeen = case when jsonb_typeof(p -> 'trofeeen') = 'object' then jsonb_strip_nulls(trofeeen || (p -> 'trofeeen')) else trofeeen end,
    is_admin = coalesce((p ->> 'is_admin')::boolean, is_admin)
  where id = p_id
  returning * into n;
  if n.coins is distinct from o.coins then w := w || jsonb_build_object('coins', jsonb_build_array(coalesce(o.coins, 0), n.coins)); end if;
  if n.swing_points is distinct from o.swing_points then w := w || jsonb_build_object('sp', jsonb_build_array(coalesce(o.swing_points, 0), n.swing_points)); end if;
  if n.username is distinct from o.username then w := w || jsonb_build_object('naam', jsonb_build_array(o.username, n.username)); end if;
  bij := array(select unnest(n.unlocked_items) except select unnest(o.unlocked_items));
  weg := array(select unnest(o.unlocked_items) except select unnest(n.unlocked_items));
  if cardinality(bij) > 0 then w := w || jsonb_build_object('erbij', to_jsonb(bij)); end if;
  if cardinality(weg) > 0 then w := w || jsonb_build_object('weg', to_jsonb(weg)); end if;
  select jsonb_object_agg(k, jsonb_build_array(o.trofeeen -> k, n.trofeeen -> k)) into tr
    from (select jsonb_object_keys(o.trofeeen || n.trofeeen) as k) s where (o.trofeeen -> k) is distinct from (n.trofeeen -> k);
  if tr is not null then w := w || jsonb_build_object('trof', tr); end if;
  if w <> '{}'::jsonb then insert into public.beheer_berichten (user_id, wat) values (p_id, w); end if;
end $$;
revoke all on function public.admin_update_profile(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_profile(uuid, jsonb) to authenticated;

-- =====================================================================
--  VERSIE 270: NIEUWE EXTRA'S, EXCLUSIEVE STUKKEN EN KOSTUUMS (29 stuks)
--  Hoofd, bril, sieraad en pols heten allemaal extra:<id>, een kostuum heet kostuum:<id>.
-- =====================================================================
insert into public.shop_items (id, price) values
  ('extra:bandana', 7000),
  ('extra:kattenoren', 13000),
  ('extra:cowboyhoed', 16000),
  ('extra:koptelefoon', 20000),
  ('extra:hogehoed', 26000),
  ('extra:vikinghelm', 36000),
  ('extra:tiara', 42000),
  ('extra:aureool', 70000),
  ('extra:ijskroon', 80000),
  ('extra:hartbril', 17000),
  ('extra:skibril', 28000),
  ('extra:pixelbril', 30000),
  ('extra:diamantbril', 65000),
  ('extra:oorhangers', 8000),
  ('extra:racketketting', 20000),
  ('extra:parelketting', 25000),
  ('extra:schakelketting', 40000),
  ('extra:diamantketting', 75000),
  ('extra:vriendenbandjes', 3000),
  ('extra:armband', 26000),
  ('extra:goudhorloge', 60000),
  ('kostuum:eenhoorn', 26000),
  ('kostuum:dino', 28000),
  ('kostuum:kikker', 30000),
  ('kostuum:banaan', 30000),
  ('kostuum:kip', 32000),
  ('kostuum:haai', 34000),
  ('kostuum:superheld', 40000),
  ('kostuum:astronaut', 85000)
on conflict (id) do update set price = excluded.price;

-- =====================================================================
--  VERSIE 271: ACHT NIEUWE KOSTUUMS
-- =====================================================================
insert into public.shop_items (id, price) values
  ('kostuum:skelet', 24000),
  ('kostuum:bij', 25000),
  ('kostuum:panda', 26000),
  ('kostuum:ninja', 29000),
  ('kostuum:piraat', 33000),

  ('kostuum:robot', 65000),
  ('kostuum:ridder', 75000)
on conflict (id) do update set price = excluded.price;

-- =====================================================================
--  VERSIE 272: DE MASCOTTE ERBIJ, DE SPINNENHELD WEG
-- =====================================================================
insert into public.shop_items (id, price) values
  ('kostuum:mascotte', 200000)
on conflict (id) do update set price = excluded.price;
delete from public.shop_items where id = 'kostuum:spin';

-- ---------- 7. Jezelf beheerder maken (één keer, in de SQL-editor) ----------
-- Vervang 'Victor' door je eigen spelersnaam in de app:
-- update public.profiles set is_admin = true where username = 'Victor';

-- =====================================================================
--  VERSIE 115: RANGLIJST MET ALLE SPELERS (niet alleen je vrienden)
-- =====================================================================
-- Geeft alleen naam, SwingPoints, divisie en fotonummer terug: de top 100 en jezelf. Alleen voor wie ingelogd is.
create or replace function public.ranglijst()
returns table (id uuid, username text, display_name text, swing_points bigint, division text, avatar_version integer)
language sql stable security definer set search_path = public as $$
  with top as (
    select p.id from public.profiles p
    where coalesce(p.username, '') <> '' order by p.swing_points desc, p.username limit 100
  )
  select p.id, p.username, p.display_name, p.swing_points, p.division, p.avatar_version
  from public.profiles p
  where auth.uid() is not null and (p.id in (select t.id from top t) or p.id = auth.uid())
  order by p.swing_points desc, p.username
$$;
revoke all on function public.ranglijst() from public, anon;
grant execute on function public.ranglijst() to authenticated;

-- =====================================================================
--  VERSIE 211: IS EEN BERICHT AFGELEVERD OF GELEZEN
-- =====================================================================
-- 0 = verstuurd, 1 = afgeleverd, 2 = gelezen. Alleen de ontvanger kan dit zetten, alleen vooruit, en verder niets aan een bericht veranderen.
alter table public.invites add column if not exists stand smallint not null default 0;
alter table public.invites drop constraint if exists invites_stand_check;
alter table public.invites add constraint invites_stand_check check (stand between 0 and 2);
create or replace function public.bericht_stand(p_afgeleverd uuid[], p_gelezen uuid[])
returns void language sql security definer set search_path = public as $$
  update public.invites set stand = case when id = any(coalesce(p_gelezen, '{}')) then 2 else 1 end
  where auth.uid() is not null and to_user = auth.uid()
    and ((id = any(coalesce(p_gelezen, '{}')) and stand < 2) or (id = any(coalesce(p_afgeleverd, '{}')) and stand < 1));
$$;
revoke all on function public.bericht_stand(uuid[], uuid[]) from public, anon;
grant execute on function public.bericht_stand(uuid[], uuid[]) to authenticated;
-- =====================================================================
--  VERSIE 213: NIEUWS KOMT METEEN BINNEN (seintjes)
-- =====================================================================
-- De server geeft een seintje op het eigen kanaal van een speler (speler:<id>). Er staat alleen in welke soort nieuws het is, nooit de inhoud.
create or replace function public.sein(p_wie uuid, p_wat text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_wie is not null then perform realtime.send(jsonb_build_object('wat', p_wat), 'sein', 'speler:' || p_wie::text, true); end if;
exception when others then null;   -- een seintje mag nooit een bericht of duel tegenhouden
end $$;
revoke all on function public.sein(uuid, text) from public, anon, authenticated;

create or replace function public.sein_trigger() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; w uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_table_name = 'invites' then perform public.sein(r.to_user, 'bericht');
  elsif tg_table_name = 'beheer_berichten' then
    perform public.sein(r.user_id, 'beheer');
    for w in select case when f.requester = r.user_id then f.addressee else f.requester end from public.friendships f where f.status = 'accepted' and r.user_id in (f.requester, f.addressee) loop perform public.sein(w, 'sociaal'); end loop;
  elsif tg_table_name = 'friendships' then perform public.sein(r.requester, 'sociaal'); perform public.sein(r.addressee, 'sociaal');
  elsif tg_table_name = 'challenges' then perform public.sein(r.challenger, 'sociaal'); perform public.sein(r.opponent, 'sociaal');
  elsif tg_table_name = 'group_members' then
    perform public.sein(r.user_id, 'sociaal');
    for w in select m.user_id from public.group_members m where m.group_id = r.group_id and m.user_id <> r.user_id loop perform public.sein(w, 'sociaal'); end loop;
  elsif tg_table_name = 'groups' then
    for w in select m.user_id from public.group_members m where m.group_id = r.id loop perform public.sein(w, 'sociaal'); end loop;
  end if;
  return null;
end $$;
create or replace function public.sein_stand() returns trigger language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  for w in select distinct n.from_user from nieuw n loop perform public.sein(w, 'stand'); end loop;
  return null;
end $$;
revoke all on function public.sein_trigger() from public, anon, authenticated;
revoke all on function public.sein_stand() from public, anon, authenticated;

drop trigger if exists sein_bericht on public.invites;           create trigger sein_bericht after insert on public.invites for each row execute function public.sein_trigger();
drop trigger if exists sein_stand on public.invites;             create trigger sein_stand after update on public.invites referencing new table as nieuw for each statement execute function public.sein_stand();
drop trigger if exists sein_beheer on public.beheer_berichten;   create trigger sein_beheer after insert on public.beheer_berichten for each row execute function public.sein_trigger();
drop trigger if exists sein_vrienden on public.friendships;      create trigger sein_vrienden after insert or update or delete on public.friendships for each row execute function public.sein_trigger();
drop trigger if exists sein_duels on public.challenges;          create trigger sein_duels after insert or update or delete on public.challenges for each row execute function public.sein_trigger();
drop trigger if exists sein_leden on public.group_members;       create trigger sein_leden after insert or delete on public.group_members for each row execute function public.sein_trigger();
drop trigger if exists sein_club on public.groups;               create trigger sein_club after update on public.groups for each row execute function public.sein_trigger();

-- ieder luistert alleen op zijn eigen kanaal; er is geen regel om te sturen, dus dat kan alleen de server
drop policy if exists sein_lezen on realtime.messages;
create policy sein_lezen on realtime.messages for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = 'speler:' || (select auth.uid())::text);

-- =====================================================================
--  VERSIE 216: METEEN ZIEN DAT IEMAND WEG IS (aanwezig op het kanaal zien:<id>)
-- =====================================================================
-- Wie iemands slagen mag zien (vrienden en clubgenoten), mag ook horen of die speler verbonden is. Aanwezig zijn kan alleen op je eigen kanaal.
-- 'broadcast' staat erbij omdat Supabase dat eist om een kanaal te openen; sturen kan niemand, want daar is geen regel voor.
drop policy if exists zien_lezen on realtime.messages;
create policy zien_lezen on realtime.messages for select to authenticated using (
  extension in ('broadcast', 'presence')
  and case when (select realtime.topic()) ~ '^zien:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_see_stats(substr((select realtime.topic()), 6)::uuid) else false end);
drop policy if exists zien_zetten on realtime.messages;
create policy zien_zetten on realtime.messages for insert to authenticated with check (
  extension = 'presence' and (select realtime.topic()) = 'zien:' || (select auth.uid())::text);

-- =====================================================================
--  VERSIE 232: BIJ ELKE USER ID OOK DE PROFIELNAAM, EN LEESBARE LIJSTEN
-- =====================================================================
-- De database vult de naam zelf in en houdt hem bij; een speler kan hem niet zelf kiezen. De app leest deze velden niet.
alter table public.device_stats     add column if not exists user_naam text;
alter table public.scores           add column if not exists user_naam text;
alter table public.beheer_berichten add column if not exists user_naam text;
alter table public.friendships      add column if not exists requester_naam text, add column if not exists addressee_naam text;
alter table public.challenges       add column if not exists challenger_naam text, add column if not exists opponent_naam text;
alter table public.invites          add column if not exists from_user_naam text, add column if not exists to_user_naam text;
alter table public.groups           add column if not exists created_by_naam text;
alter table public.group_members    add column if not exists user_naam text, add column if not exists group_naam text;
alter table public.rooms            add column if not exists host_naam text;

create or replace function public.naam_van(p uuid) returns text language sql stable security definer set search_path to '' as $$ select display_name from public.profiles where id = p $$;

create or replace function public.naam_erbij() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    if tg_table_name in ('device_stats', 'scores', 'beheer_berichten') then new.user_naam := public.naam_van(new.user_id);
    elsif tg_table_name = 'friendships' then new.requester_naam := public.naam_van(new.requester); new.addressee_naam := public.naam_van(new.addressee);
    elsif tg_table_name = 'challenges' then new.challenger_naam := public.naam_van(new.challenger); new.opponent_naam := public.naam_van(new.opponent);
    elsif tg_table_name = 'invites' then new.from_user_naam := public.naam_van(new.from_user); new.to_user_naam := public.naam_van(new.to_user);
    elsif tg_table_name = 'groups' then new.created_by_naam := public.naam_van(new.created_by);
    elsif tg_table_name = 'group_members' then new.user_naam := public.naam_van(new.user_id); new.group_naam := (select g.name from public.groups g where g.id = new.group_id);
    elsif tg_table_name = 'rooms' then new.host_naam := public.naam_van(new.host);
    end if;
  exception when others then null;   -- een naam mag nooit een slag, bericht of duel tegenhouden
  end;
  return new;
end $$;

-- enkel als de code of de naam zelf geschreven wordt: het bijwerken van "laatst gezien" kost dus niets extra
drop trigger if exists naam_erbij on public.device_stats;     create trigger naam_erbij before insert or update of user_id, user_naam on public.device_stats for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.scores;           create trigger naam_erbij before insert or update of user_id, user_naam on public.scores for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.beheer_berichten; create trigger naam_erbij before insert or update of user_id, user_naam on public.beheer_berichten for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.friendships;      create trigger naam_erbij before insert or update of requester, addressee, requester_naam, addressee_naam on public.friendships for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.challenges;       create trigger naam_erbij before insert or update of challenger, opponent, challenger_naam, opponent_naam on public.challenges for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.invites;          create trigger naam_erbij before insert or update of from_user, to_user, from_user_naam, to_user_naam on public.invites for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.groups;           create trigger naam_erbij before insert or update of created_by, created_by_naam on public.groups for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.group_members;    create trigger naam_erbij before insert or update of user_id, group_id, user_naam, group_naam on public.group_members for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.rooms;            create trigger naam_erbij before insert or update of host, host_naam on public.rooms for each row execute function public.naam_erbij();

-- verandert een speler of een club van naam, dan volgt de naam overal
create or replace function public.naam_volgt() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    if tg_table_name = 'groups' then update public.group_members set group_naam = new.name where group_id = new.id; return null; end if;
    update public.device_stats set user_naam = new.display_name where user_id = new.id;
    update public.scores set user_naam = new.display_name where user_id = new.id;
    update public.beheer_berichten set user_naam = new.display_name where user_id = new.id;
    update public.friendships set requester_naam = requester_naam where new.id in (requester, addressee);
    update public.challenges set challenger_naam = challenger_naam where new.id in (challenger, opponent);
    update public.invites set from_user_naam = from_user_naam where new.id in (from_user, to_user);
    update public.groups set created_by_naam = new.display_name where created_by = new.id;
    update public.group_members set user_naam = new.display_name where user_id = new.id;
    update public.rooms set host_naam = new.display_name where host = new.id;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists naam_volgt on public.profiles; create trigger naam_volgt after update on public.profiles for each row when (old.display_name is distinct from new.display_name) execute function public.naam_volgt();
drop trigger if exists naam_volgt on public.groups;   create trigger naam_volgt after update on public.groups for each row when (old.name is distinct from new.name) execute function public.naam_volgt();
revoke all on function public.naam_van(uuid), public.naam_erbij(), public.naam_volgt() from public, anon, authenticated;

-- wat er al staat invullen, alleen waar de naam nog niet klopt
update public.device_stats set user_naam = '' where user_naam is distinct from public.naam_van(user_id);
update public.scores set user_naam = '' where user_naam is distinct from public.naam_van(user_id);
update public.beheer_berichten set user_naam = '' where user_naam is distinct from public.naam_van(user_id);
update public.friendships set requester_naam = '' where requester_naam is distinct from public.naam_van(requester) or addressee_naam is distinct from public.naam_van(addressee);
update public.challenges set challenger_naam = '' where challenger_naam is distinct from public.naam_van(challenger) or opponent_naam is distinct from public.naam_van(opponent);
update public.invites set from_user_naam = '' where from_user_naam is distinct from public.naam_van(from_user) or to_user_naam is distinct from public.naam_van(to_user);
update public.groups set created_by_naam = '' where created_by_naam is distinct from public.naam_van(created_by);
update public.group_members m set user_naam = '' where m.user_naam is distinct from public.naam_van(m.user_id) or m.group_naam is distinct from (select g.name from public.groups g where g.id = m.group_id);
update public.rooms set host_naam = '' where host_naam is distinct from public.naam_van(host);

-- Acht lijsten om te kijken: in de Table Editor linksboven het schema overzicht kiezen. Spelers en de app kunnen er niet bij.
create schema if not exists overzicht;
revoke all on schema overzicht from public, anon, authenticated;

create or replace view overzicht."1 Spelers" as
select p.display_name as "Naam",
  date_trunc('minute', timezone('Europe/Brussels', d.gezien)) as "Laatst in de app",
  coalesce(d.slagen, 0) as "Slagen", coalesce(d.goed, 0) as "Goede slagen",
  p.coins as "Winkelpunten", p.swing_points as "SwingPoints", p.division as "Divisie", p.title as "Titel",
  (select count(*) from public.friendships f where f.status = 'accepted' and p.id in (f.requester, f.addressee)) as "Vrienden",
  (select string_agg(g.name, ', ' order by g.name) from public.group_members m join public.groups g on g.id = m.group_id where m.user_id = p.id) as "Clubs",
  p.friend_code as "Vriendcode", timezone('Europe/Brussels', p.created_at)::date as "Lid sinds", p.is_admin as "Beheerder"
from public.profiles p
left join (select user_id, max(updated_at) gezien, sum((stats->>'total')::numeric)::int slagen, sum((stats->>'hits')::numeric)::int goed from public.device_stats group by user_id) d on d.user_id = p.id
order by d.gezien desc nulls last;

create or replace view overzicht."2 Records per sport" as
select p.display_name as "Speler", initcap(s.sport) as "Sport", s.goed as "Goede slagen", s.snelst as "Hardste slag (km/u)"
from (select d.user_id, k.sport, sum(coalesce((d.stats->'perSport'->>k.sport)::numeric, 0))::int goed, round(max(coalesce((d.stats->'best'->>k.sport)::numeric, 0)))::int snelst
  from public.device_stats d cross join (values ('padel'), ('tennis'), ('pickleball')) k(sport) group by 1, 2) s
join public.profiles p on p.id = s.user_id where s.goed > 0 or s.snelst > 0 order by 1, 3 desc;

create or replace view overzicht."3 Trainingen" as
select date_trunc('minute', timezone('Europe/Brussels', s.created_at)) as "Wanneer", p.display_name as "Speler", initcap(s.sport) as "Sport",
  case s.drill when 'basis' then 'Slagen vanaf achter' when 'volley' then 'Volleys' when 'bandeja' then 'Bandeja en smash' when 'glas' then 'Spelen met het glas' when 'kort' then 'Korte ballen'
    when 'opslag' then 'Opslag' when 'smash' then 'Smash' when 'return' then 'Return' when 'dink' then 'Dinks' when 'mix' then 'Mix van alles' else s.drill end as "Training",
  initcap(s.level) as "Tempo", s.score as "Score", s.perfect as "Perfect", s.good as "Goed", s.miss as "Gemist", s.outs as "Uit", s.best_speed as "Hardste slag (km/u)", s.challenge_id is not null as "Voor een duel"
from public.scores s left join public.profiles p on p.id = s.user_id order by s.created_at desc;

create or replace view overzicht."4 Vrienden" as
select a.display_name as "Speler", b.display_name as "Vriend", case f.status when 'accepted' then 'Vrienden' else 'Verzoek nog open' end as "Stand", timezone('Europe/Brussels', f.created_at)::date as "Sinds"
from public.friendships f left join public.profiles a on a.id = f.requester left join public.profiles b on b.id = f.addressee order by f.created_at desc;

create or replace view overzicht."5 Clubs" as
select g.name as "Club", p.display_name as "Lid", m.user_id = g.created_by as "Maker", timezone('Europe/Brussels', m.joined_at)::date as "Lid sinds", g.code as "Clubcode"
from public.groups g left join public.group_members m on m.group_id = g.id left join public.profiles p on p.id = m.user_id order by g.name, 3 desc nulls last, m.joined_at;

create or replace view overzicht."6 Duels" as
select date_trunc('minute', timezone('Europe/Brussels', c.created_at)) as "Gestart", a.display_name as "Uitdager", c.challenger_score as "Score uitdager", b.display_name as "Tegenstander", c.opponent_score as "Score tegenstander",
  case when c.status = 'open' then 'Nog bezig' when c.status = 'declined' then 'Geweigerd' when c.challenger_score > c.opponent_score then a.display_name || ' wint' when c.challenger_score < c.opponent_score then b.display_name || ' wint' else 'Gelijk' end as "Stand", initcap(c.sport) as "Sport"
from public.challenges c left join public.profiles a on a.id = c.challenger left join public.profiles b on b.id = c.opponent order by c.created_at desc;

create or replace view overzicht."7 Berichten" as
select date_trunc('minute', timezone('Europe/Brussels', i.created_at)) as "Wanneer", a.display_name as "Van", b.display_name as "Aan",
  case when i.sport like 'chat:%' then 'Snelchat' when i.sport like 'club:%' then 'Club ' || split_part(i.sport, ':', 5) else initcap(split_part(i.sport, ':', 1)) end as "Waarover",
  case when i.sport like 'chat:%' then '' else case split_part(i.sport, ':', 2) when 'vraag' then 'Uitnodiging' when 'ja' then 'Zegt ja' when 'nee' then 'Zegt nee' else 'Code om mee te spelen' end end as "Soort",
  case i.stand when 2 then 'Gelezen' when 1 then 'Afgeleverd' else 'Nog niet afgeleverd' end as "Stand"
from public.invites i left join public.profiles a on a.id = i.from_user left join public.profiles b on b.id = i.to_user order by i.created_at desc;

create or replace view overzicht."8 Winkel" as
select case split_part(s.id, ':', 1) when 'shirt' then 'Shirt' when 'shorts' then 'Broek of rok' when 'shoes' then 'Schoenen' when 'sokken' then 'Sokken' when 'hair' then 'Kapsel' when 'hairCol' then 'Haarkleur' when 'beard' then 'Baard' when 'extra' then 'Extra'
    when 'rkshape' then 'Racket: vorm' when 'rkcol' then 'Racket: kleur' when 'rkprint' then 'Racket: patroon' when 'rkwrap' then 'Racket: grip' else split_part(s.id, ':', 1) end as "Soort",
  initcap(replace(substr(s.id, strpos(s.id, ':') + 1), ':', ' ')) as "Wat", s.price as "Prijs", (select count(*) from public.profiles p where s.id = any(p.unlocked_items)) as "Aantal keer gekocht"
from public.shop_items s order by 1, 3, 2;

revoke all on all tables in schema overzicht from public, anon, authenticated;

-- ============================================================
--  VERSIE 238: ECHTE CHAT EN BLOKKEREN (26 december 2026)
--  Een getypt bericht staat in invites.tekst (sport 'chat:tekst', hooguit 500 tekens). blokkades = wie wie blokkeerde.
-- ============================================================
alter table public.invites add column if not exists tekst text;
alter table public.invites drop constraint if exists invites_tekst_check;
alter table public.invites add constraint invites_tekst_check check ((coalesce(sport, '') = 'chat:tekst') = (tekst is not null) and (tekst is null or (char_length(tekst) <= 500 and tekst ~ '\S')));

create table if not exists public.blokkades (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  blocker_naam text,
  blocked_naam text,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blokkades_blocked_idx on public.blokkades (blocked);
alter table public.blokkades enable row level security;
revoke all on public.blokkades from public, anon, authenticated;
grant select, delete on public.blokkades to authenticated;
drop policy if exists blokkades_read on public.blokkades;
drop policy if exists blokkades_delete on public.blokkades;
create policy blokkades_read   on public.blokkades for select to authenticated using (blocker = (select auth.uid()));
create policy blokkades_delete on public.blokkades for delete to authenticated using (blocker = (select auth.uid()));

create or replace function public.blokkeer(p_wie uuid) returns void language plpgsql security definer set search_path = '' as $f$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_logged_in'; end if;
  if p_wie is null or p_wie = me then raise exception 'not_allowed'; end if;
  insert into public.blokkades (blocker, blocked) values (me, p_wie) on conflict do nothing;
  delete from public.friendships where (requester = me and addressee = p_wie) or (requester = p_wie and addressee = me);
end $f$;
revoke all on function public.blokkeer(uuid) from public, anon;
grant execute on function public.blokkeer(uuid) to authenticated;

create or replace function public.add_friend(p_code text) returns text
language plpgsql security definer set search_path = public as $f$
declare
  me uuid := auth.uid();
  them uuid;
  them_name text;
begin
  if me is null then raise exception 'not_logged_in'; end if;
  select id, display_name into them, them_name from profiles where friend_code = upper(trim(p_code));
  if them is null then raise exception 'code_not_found'; end if;
  if them = me then raise exception 'own_code'; end if;
  if exists (select 1 from blokkades where blocker = me and blocked = them) then raise exception 'you_blocked'; end if;
  if exists (select 1 from blokkades where blocker = them and blocked = me) then raise exception 'code_not_found'; end if;
  if exists (select 1 from friendships where requester = them and addressee = me) then
    update friendships set status = 'accepted' where requester = them and addressee = me;
    return them_name;
  end if;
  insert into friendships (requester, addressee) values (me, them) on conflict do nothing;
  return them_name;
end;
$f$;

create or replace function public.naam_erbij() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  begin
    if tg_table_name in ('device_stats', 'scores', 'beheer_berichten') then new.user_naam := public.naam_van(new.user_id);
    elsif tg_table_name = 'friendships' then new.requester_naam := public.naam_van(new.requester); new.addressee_naam := public.naam_van(new.addressee);
    elsif tg_table_name = 'challenges' then new.challenger_naam := public.naam_van(new.challenger); new.opponent_naam := public.naam_van(new.opponent);
    elsif tg_table_name = 'invites' then new.from_user_naam := public.naam_van(new.from_user); new.to_user_naam := public.naam_van(new.to_user);
    elsif tg_table_name = 'blokkades' then new.blocker_naam := public.naam_van(new.blocker); new.blocked_naam := public.naam_van(new.blocked);
    elsif tg_table_name = 'groups' then new.created_by_naam := public.naam_van(new.created_by);
    elsif tg_table_name = 'group_members' then new.user_naam := public.naam_van(new.user_id); new.group_naam := (select g.name from public.groups g where g.id = new.group_id);
    elsif tg_table_name = 'rooms' then new.host_naam := public.naam_van(new.host);
    end if;
  exception when others then null;
  end;
  return new;
end $f$;
drop trigger if exists naam_erbij on public.blokkades;
create trigger naam_erbij before insert or update of blocker, blocked, blocker_naam, blocked_naam on public.blokkades for each row execute function public.naam_erbij();

create or replace function public.naam_volgt() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  begin
    if tg_table_name = 'groups' then update public.group_members set group_naam = new.name where group_id = new.id; return null; end if;
    update public.device_stats set user_naam = new.display_name where user_id = new.id;
    update public.scores set user_naam = new.display_name where user_id = new.id;
    update public.beheer_berichten set user_naam = new.display_name where user_id = new.id;
    update public.friendships set requester_naam = requester_naam where new.id in (requester, addressee);
    update public.challenges set challenger_naam = challenger_naam where new.id in (challenger, opponent);
    update public.invites set from_user_naam = from_user_naam where new.id in (from_user, to_user);
    update public.blokkades set blocker_naam = blocker_naam where new.id in (blocker, blocked);
    update public.groups set created_by_naam = new.display_name where created_by = new.id;
    update public.group_members set user_naam = new.display_name where user_id = new.id;
    update public.rooms set host_naam = new.display_name where host = new.id;
  exception when others then null;
  end;
  return null;
end $f$;

create or replace view overzicht."7 Berichten" as
select date_trunc('minute', timezone('Europe/Brussels', i.created_at)) as "Wanneer", a.display_name as "Van", b.display_name as "Aan",
  case when i.sport = 'chat:tekst' then 'Chatbericht' when i.sport like 'chat:%' then 'Snelchat' when i.sport like 'club:%' then 'Club ' || split_part(i.sport, ':', 5) else initcap(split_part(i.sport, ':', 1)) end as "Waarover",
  case when i.sport like 'chat:%' then '' else case split_part(i.sport, ':', 2) when 'vraag' then 'Uitnodiging' when 'ja' then 'Zegt ja' when 'nee' then 'Zegt nee' else 'Code om mee te spelen' end end as "Soort",
  case i.stand when 2 then 'Gelezen' when 1 then 'Afgeleverd' else 'Nog niet afgeleverd' end as "Stand"
from public.invites i left join public.profiles a on a.id = i.from_user left join public.profiles b on b.id = i.to_user order by i.created_at desc;

revoke all on all tables in schema overzicht from public, anon, authenticated;

-- =====================================================================
--  VERSIE 246: een beloning telt nooit twee keer
--  Viel het internet net weg na een training of wedstrijd, dan stuurde de app dezelfde beloning later opnieuw en telde ze dubbel.
--  Elke beloning heeft nu een eigen nummer (p_id). De laatste 20 nummers per speler blijven bewaard: komt hetzelfde nummer nog eens,
--  dan geeft de functie gewoon de stand van nu terug. Zonder nummer (app tot en met versie 245) werkt alles zoals vroeger.
-- =====================================================================
alter table public.profiles add column if not exists award_ids text[] not null default '{}';

create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb; dash boolean := auth.uid() is null;
begin
  if tg_op = 'UPDATE' and not dash and not public.is_admin() and coalesce(current_setting('swinglab.rpc', true), '') <> '1' then
    new.coins := old.coins; new.swing_points := old.swing_points; new.division := old.division; new.unlocked_items := old.unlocked_items;
    new.is_admin := old.is_admin; new.title := old.title; new.points := old.points; new.unlocked := old.unlocked;
    new.division_padel := old.division_padel; new.division_tennis := old.division_tennis; new.division_pickleball := old.division_pickleball;
    new.rank_points_padel := old.rank_points_padel; new.rank_points_tennis := old.rank_points_tennis; new.rank_points_pickleball := old.rank_points_pickleball;
    new.last_award_at := old.last_award_at; new.award_ids := old.award_ids;
  end if;
  -- in het dashboard of de SQL-editor: een aanpassing in een oude kolom gaat naar de echte kolom
  if tg_op = 'UPDATE' and (dash or public.is_admin()) then
    if new.points is distinct from old.points and new.coins is not distinct from old.coins then new.coins := coalesce(new.points, 0); end if;
    if new.unlocked is distinct from old.unlocked and new.unlocked_items is not distinct from old.unlocked_items then new.unlocked_items := coalesce(new.unlocked, '{}'); end if;
    if new.division is distinct from old.division and new.swing_points is not distinct from old.swing_points and public.division_start(new.division) is not null then
      new.swing_points := public.division_start(new.division); new.title := public.title_for(public.division_for(new.swing_points));
    end if;
  end if;
  a := new.settings -> 'avatar';
  if a is not null and (tg_op = 'INSERT' or new.settings is distinct from old.settings) then
    new.equipped_gear := a; new.avatar := a; new.gender := a ->> 'gender'; new.skin := a ->> 'skin'; new.hair := a ->> 'hair'; new.beard := a ->> 'beard';
    new.hair_color := a ->> 'hairCol'; new.shirt := a ->> 'shirt'; new.shorts := a ->> 'shorts'; new.shoes := a ->> 'shoes'; new.extra := a ->> 'extra'; new.racket := a -> 'racket';
  end if;
  new.username := coalesce(nullif(trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, '')), ''), nullif(new.display_name, ''), new.username);
  new.points := new.coins; new.unlocked := new.unlocked_items;
  new.division := public.division_for(new.swing_points);
  if tg_op = 'UPDATE' and new.swing_points is distinct from old.swing_points then new.title := public.title_for(new.division); end if;
  new.updated_at := now();
  return new;
end $$;

-- de oude functie met vier waarden moet weg, anders zijn er twee met dezelfde naam
drop function if exists public.award_match(text, integer, boolean, boolean);
create or replace function public.award_match(p_mode text, p_good integer default 0, p_won boolean default false, p_stronger boolean default false, p_id text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me public.profiles; c integer := 0; sp integer := 0; before_div text; al boolean; good integer := least(greatest(coalesce(p_good, 0), 0), 300);
  nr text := nullif(left(trim(coalesce(p_id, '')), 40), '');
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  al := nr is not null and nr = any(me.award_ids);                                                                 -- deze beloning is al geteld
  if not al and me.last_award_at is not null and me.last_award_at > now() - interval '10 seconds' then raise exception 'Te snel na elkaar'; end if;
  if p_mode = 'ranked' then sp := case when p_won then (case when p_stronger then 30 else 25 end) else -12 end;     -- ranking: alleen SwingPoints
  elsif p_mode = 'match' then c := good * 10 + case when p_won then 500 else 150 end;                              -- wedstrijd: winkelpunten
  else c := good * 10; end if;                                                                                     -- training: winkelpunten
  if al then
    before_div := public.division_for(greatest(0, me.swing_points - sp));
  else
    before_div := public.division_for(me.swing_points);
    perform set_config('swinglab.rpc', '1', true);
    update public.profiles set coins = coins + c, swing_points = greatest(0, swing_points + sp), last_award_at = now(),
      award_ids = case when nr is null then award_ids else (array_append(award_ids, nr))[greatest(1, cardinality(award_ids) - 18):] end
    where id = auth.uid() returning * into me;
    -- exclusieve items en titels voor elke bereikte divisie
    update public.profiles set
      unlocked_items = (select array(select distinct unnest(me.unlocked_items || (select array_agg('div:' || lower(d)) from unnest(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende']) with ordinality t(d, n)
                         where n <= array_position(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende'], public.division_for(me.swing_points)))))),
      title = public.title_for(public.division_for(me.swing_points))
    where id = auth.uid() returning * into me;
  end if;
  return json_build_object('coins', me.coins, 'swing_points', me.swing_points, 'division', me.division, 'title', me.title, 'unlocked_items', me.unlocked_items,
    'promoted', me.division <> before_div and me.swing_points > 0 and sp > 0, 'demoted', me.division <> before_div and sp < 0, 'coins_added', c, 'sp_added', sp, 'eerder', al);
end $$;
revoke all on function public.award_match(text, integer, boolean, boolean, text) from public, anon;
grant execute on function public.award_match(text, integer, boolean, boolean, text) to authenticated;
notify pgrst, 'reload schema';

-- =====================================================================
--  NA VERSIE 246 (26 december 2026): berichten en duels dicht, blokkeren volledig, sneller zoeken
-- =====================================================================
-- 1. Een speler vult bij een bericht of duel enkel in wat de app nodig heeft. Datum, stand, nummer, namen en scores zet de database zelf.
--    Krijgt de app er een veld bij, voeg het dan ook hier toe, anders weigert de database het bericht.
revoke insert on public.invites from authenticated;
grant insert (from_user, to_user, code, sport, tekst) on public.invites to authenticated;
revoke insert on public.challenges from authenticated;
grant insert (challenger, opponent, sport, drill, level) on public.challenges to authenticated;

-- 2. Wie jij blokkeert, ziet je cijfers en of je online bent niet meer, ook niet als clubgenoot. Open duels tussen jullie verdwijnen.
create or replace function public.can_see_stats(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid() or ((are_friends(auth.uid(), other) or share_group(auth.uid(), other))
    and not exists (select 1 from blokkades b where b.blocker = other and b.blocked = auth.uid()));
$$;
revoke all on function public.can_see_stats(uuid) from public, anon;
grant execute on function public.can_see_stats(uuid) to authenticated;
create or replace function public.blokkeer(p_wie uuid) returns void language plpgsql security definer set search_path = '' as $f$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_logged_in'; end if;
  if p_wie is null or p_wie = me then raise exception 'not_allowed'; end if;
  insert into public.blokkades (blocker, blocked) values (me, p_wie) on conflict do nothing;
  delete from public.friendships where (requester = me and addressee = p_wie) or (requester = p_wie and addressee = me);
  delete from public.challenges where status = 'open' and ((challenger = me and opponent = p_wie) or (challenger = p_wie and opponent = me));
end $f$;
revoke all on function public.blokkeer(uuid) from public, anon;
grant execute on function public.blokkeer(uuid) to authenticated;

-- 3. Sneller zoeken per speler
create index if not exists group_members_user_idx    on public.group_members (user_id);
create index if not exists invites_from_user_idx     on public.invites (from_user, created_at desc);
create index if not exists invites_created_idx       on public.invites (created_at);
create index if not exists scores_user_idx           on public.scores (user_id, sport);
create index if not exists challenges_challenger_idx on public.challenges (challenger);
create index if not exists challenges_opponent_idx   on public.challenges (opponent);
notify pgrst, 'reload schema';

-- =====================================================================
--  NA VERSIE 246 (26 december 2026): de score van een duel wordt nagerekend
-- =====================================================================
-- Kan deze ronde echt gespeeld zijn? Zelfde punten als resolveShot in spel.js: 20 ballen, 60 (goed) of 100 (perfect) per bal, plus de snelheid boven 30 km/u,
-- plus hooguit 90 bonus, maal hooguit 2 voor een reeks. Een bal die uit gaat, geeft niets.
-- Verander je de punten of het aantal ballen in spel.js, pas dit dan EERST aan, anders worden eerlijke duels geweigerd.
create or replace function public.ronde_kan(p_score integer, p_perfect integer, p_good integer, p_miss integer, p_outs integer, p_best integer) returns boolean
language sql immutable set search_path = '' as $f$
  select coalesce(
    least(p_perfect, p_good, p_miss, p_outs, p_best) >= 0
    and p_perfect + p_good + p_miss = 20
    and p_outs <= p_perfect + p_good
    and p_best <= 230
    and p_score >= 40 * (p_perfect + p_good - p_outs)
    and p_score <= coalesce((
      select sum((case when i > p_good - p_outs then 100 else 60 end + greatest(0, p_best - 30) + 90) * (1 + least(i - 1, 10) * 0.1) + 0.5)
      from generate_series(1, p_perfect + p_good - p_outs) i), 0), false);
$f$;
revoke all on function public.ronde_kan(integer, integer, integer, integer, integer, integer) from public, anon, authenticated;

-- Een duelscore telt enkel als ze hoort bij een ronde die de speler voor dit duel bewaarde, in dezelfde sport, training en tempo, en die echt kan.
create or replace function public.submit_challenge_score(p_challenge uuid, p_score integer) returns public.challenges
language plpgsql security definer set search_path = public as $f$
declare me uuid := auth.uid(); c challenges;
begin
  if me is null then raise exception 'not_logged_in'; end if;
  if p_score is null or p_score < 0 or p_score > 99999 then raise exception 'bad_score'; end if;
  select * into c from challenges where id = p_challenge and status = 'open' and me in (challenger, opponent) for update;
  if c.id is null then raise exception 'challenge_not_open'; end if;
  if (case when c.challenger = me then c.challenger_score else c.opponent_score end) is not null then return c; end if;
  if c.created_at > now() - interval '30 seconds' or not exists (
    select 1 from scores s where s.user_id = me and s.challenge_id = c.id and s.sport = c.sport and s.drill = c.drill and s.level = c.level
      and s.score = p_score and ronde_kan(s.score, s.perfect, s.good, s.miss, s.outs, s.best_speed)) then raise exception 'bad_score'; end if;
  update challenges set
    challenger_score = case when challenger = me then p_score else challenger_score end,
    opponent_score   = case when opponent   = me then p_score else opponent_score end
  where id = c.id returning * into c;
  if c.challenger_score is not null and c.opponent_score is not null then
    update challenges set status = 'done' where id = c.id returning * into c;
  end if;
  return c;
end $f$;
revoke all on function public.submit_challenge_score(uuid, integer) from public, anon;
grant execute on function public.submit_challenge_score(uuid, integer) to authenticated;
notify pgrst, 'reload schema';

-- Een ronde komt enkel in het klassement (Beste score) als ze echt kan: zelfde regel als bij een duel (ronde_kan).
create or replace function public.scores_guard() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if not public.ronde_kan(new.score, new.perfect, new.good, new.miss, new.outs, new.best_speed) then raise exception 'bad_score'; end if;
  return new;
end $f$;
revoke all on function public.scores_guard() from public, anon, authenticated;
drop trigger if exists scores_guard on public.scores;
create trigger scores_guard before insert on public.scores for each row execute function public.scores_guard();

-- De datum van een ronde komt altijd van de server: een speler mag enkel deze velden invullen.
revoke insert on public.scores from authenticated;
grant insert (user_id, sport, drill, level, score, perfect, good, miss, outs, best_speed, challenge_id) on public.scores to authenticated;

-- Slagen per dag: hooguit 5000 slagen en 3000 goede per speler, over al zijn toestellen samen. Wat niet kan, wordt teruggebracht; de rest blijft precies zoals de gsm het stuurt.
create or replace function public.cijfers_guard() returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  morgen text := to_char((now() at time zone 'utc')::date + 1, 'YYYY-MM-DD');
  dagen jsonb; ses jsonb; sporten jsonb; som_s numeric; som_h numeric; anders boolean; g text; som numeric;
begin
  if jsonb_typeof(new.stats) <> 'object' then new.stats := '{}'::jsonb; return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('cijfers:' || new.user_id::text, 0));
  with ander as (
    select k.key as dag, sum((k.value->>'s')::numeric) as s, sum((k.value->>'h')::numeric) as h
    from public.device_stats d cross join lateral jsonb_each(case when jsonb_typeof(d.stats->'days') = 'object' then d.stats->'days' else '{}'::jsonb end) k
    where d.user_id = new.user_id and d.device_id <> new.device_id and jsonb_typeof(k.value->'s') = 'number' and jsonb_typeof(k.value->'h') = 'number' group by 1
  ), nu as (
    select k.key as dag, case when jsonb_typeof(k.value) = 'object' then k.value else '{}'::jsonb end as v,
      case when k.key ~ '^\d{4}-\d{2}-\d{2}$' and k.key between '2026-11-01' and morgen then pg_input_is_valid(k.key, 'date') else false end as ok,
      case when jsonb_typeof(k.value->'s') = 'number' then greatest(0, floor((k.value->>'s')::numeric)) else 0 end as s,
      case when jsonb_typeof(k.value->'h') = 'number' then greatest(0, floor((k.value->>'h')::numeric)) else 0 end as h
    from jsonb_each(case when jsonb_typeof(new.stats->'days') = 'object' then new.stats->'days' else '{}'::jsonb end) k
  ), t1 as (
    select nu.dag, nu.v, nu.ok, nu.h, least(nu.s, greatest(0, 5000 - coalesce(a.s, 0))) as s2, greatest(0, 3000 - coalesce(a.h, 0)) as ruimte from nu left join ander a using (dag)
  ), t2 as (select *, least(h, s2, ruimte) as h2 from t1)
  select coalesce(jsonb_object_agg(dag, v || jsonb_build_object('s', s2, 'h', h2)) filter (where ok), '{}'::jsonb), coalesce(sum(s2) filter (where ok), 0), coalesce(sum(h2) filter (where ok), 0),
    coalesce(bool_or(not ok or coalesce(v->'s', '0'::jsonb) <> to_jsonb(s2) or coalesce(v->'h', '0'::jsonb) <> to_jsonb(h2)), false)
  into dagen, som_s, som_h, anders from t2;
  if anders or (new.stats ? 'days' and jsonb_typeof(new.stats->'days') <> 'object') then new.stats := jsonb_set(new.stats, '{days}', dagen); end if;
  foreach g in array array['total', 'hits'] loop
    som := case g when 'total' then som_s else som_h end;
    if new.stats ? g and (case when jsonb_typeof(new.stats->g) = 'number' then (new.stats->>g)::numeric not between 0 and som else true end) then new.stats := jsonb_set(new.stats, array[g], to_jsonb(som)); end if;
  end loop;
  if new.stats ? 'perSport' then
    select coalesce(jsonb_object_agg(k.key, case when jsonb_typeof(k.value) = 'number' then case when (k.value #>> '{}')::numeric between 0 and som_s then k.value else to_jsonb(least(som_s, greatest(0, (k.value #>> '{}')::numeric))) end else '0'::jsonb end), '{}'::jsonb)
    into sporten from jsonb_each(case when jsonb_typeof(new.stats->'perSport') = 'object' then new.stats->'perSport' else '{}'::jsonb end) k;
    if sporten <> new.stats->'perSport' then new.stats := jsonb_set(new.stats, '{perSport}', sporten); end if;
  end if;
  if new.stats ? 'sessions' then
    with ander as (
      select floor((x->>'t')::numeric / 86400000) as d, sum((x->>'swings')::numeric) as s, sum((x->>'hits')::numeric) as h
      from public.device_stats d cross join lateral jsonb_array_elements(case when jsonb_typeof(d.stats->'sessions') = 'array' then d.stats->'sessions' else '[]'::jsonb end) x
      where d.user_id = new.user_id and d.device_id <> new.device_id and jsonb_typeof(x->'t') = 'number' and jsonb_typeof(x->'swings') = 'number' and jsonb_typeof(x->'hits') = 'number' group by 1
    ), nu as (
      select x, nr, floor((x->>'t')::numeric / 86400000) as d, (x->>'swings')::numeric as s, (x->>'hits')::numeric as h
      from jsonb_array_elements(case when jsonb_typeof(new.stats->'sessions') = 'array' then new.stats->'sessions' else '[]'::jsonb end) with ordinality e(x, nr)
      where jsonb_typeof(x->'t') = 'number' and jsonb_typeof(x->'swings') = 'number' and jsonb_typeof(x->'hits') = 'number'
    ), t as (select nu.*, coalesce(a.s, 0) + sum(nu.s) over w as cs, coalesce(a.h, 0) + sum(nu.h) over w as ch from nu left join ander a using (d) window w as (partition by nu.d order by nu.nr))
    select coalesce(jsonb_agg(x order by nr) filter (where s >= 0 and h >= 0 and cs <= 5000 and ch <= 3000), '[]'::jsonb) into ses from t;
    if ses <> new.stats->'sessions' then new.stats := jsonb_set(new.stats, '{sessions}', ses); end if;
  end if;
  return new;
end $f$;
revoke all on function public.cijfers_guard() from public, anon, authenticated;
drop trigger if exists cijfers_guard on public.device_stats;
create trigger cijfers_guard before insert or update of stats on public.device_stats for each row execute function public.cijfers_guard();
notify pgrst, 'reload schema';

-- =====================================================================
--  VERSIE 250: SLAGEN TELLEN LIVE MEE VOOR HET KLASSEMENT
--  Vroeger zei een gsm achteraf hoeveel slagen er waren, en geloofde de server dat. Nu meldt de gsm zich tijdens het spelen (slag_tel) en telt de server zelf:
--  hooguit 90 goede slagen per minuut dat hij je echt zag spelen, en 3000 per dag. Viel het internet weg, dan komt wat je intussen sloeg er later bij (tot 10 minuten speeltijd per onderbreking).
--  Een beheerder ziet verdachte cijfers (admin_klassement) en kan een speler uit het klassement halen (admin_klassement_zet).
-- =====================================================================
create table if not exists public.dag_slagen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  dag date not null,
  user_naam text,
  goed integer not null default 0 check (goed between 0 and 3000),
  tijd numeric not null default 0,               -- seconden dat de server deze speler zag spelen
  laatst timestamptz not null default now(),
  primary key (user_id, dag)
);
create table if not exists public.speelbeurten (
  id uuid primary key,                           -- een training of een keer spelen met de laptop, de gsm kiest het nummer
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_naam text,
  sport text,
  dag date not null,
  begon timestamptz not null default now(),
  laatst timestamptz not null default now(),
  gevraagd integer not null default 0,           -- wat de gsm telde
  geteld integer not null default 0,             -- wat de server liet meetellen
  sprong integer not null default 0              -- hoeveel er in een keer te veel binnenkwam
);
create index if not exists speelbeurten_user_idx on public.speelbeurten (user_id, begon);
alter table public.dag_slagen enable row level security;
alter table public.speelbeurten enable row level security;
revoke all on public.dag_slagen, public.speelbeurten from anon, authenticated;
grant select on public.dag_slagen to authenticated;      -- schrijven kan alleen via slag_tel
drop policy if exists dag_slagen_read on public.dag_slagen;       create policy dag_slagen_read on public.dag_slagen for select to authenticated using (user_id = (select auth.uid()) or public.can_see_stats(user_id));
drop policy if exists dag_slagen_admin_read on public.dag_slagen; create policy dag_slagen_admin_read on public.dag_slagen for select to authenticated using ((select public.is_admin()));

drop trigger if exists naam_erbij on public.dag_slagen;   create trigger naam_erbij before insert or update of user_id, user_naam on public.dag_slagen for each row execute function public.naam_erbij();
drop trigger if exists naam_erbij on public.speelbeurten; create trigger naam_erbij before insert or update of user_id, user_naam on public.speelbeurten for each row execute function public.naam_erbij();

-- een naam bij elke user id, ook in de nieuwe tabellen
create or replace function public.naam_erbij() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  begin
    if tg_table_name in ('device_stats', 'scores', 'beheer_berichten', 'dag_slagen', 'speelbeurten') then new.user_naam := public.naam_van(new.user_id);
    elsif tg_table_name = 'friendships' then new.requester_naam := public.naam_van(new.requester); new.addressee_naam := public.naam_van(new.addressee);
    elsif tg_table_name = 'challenges' then new.challenger_naam := public.naam_van(new.challenger); new.opponent_naam := public.naam_van(new.opponent);
    elsif tg_table_name = 'invites' then new.from_user_naam := public.naam_van(new.from_user); new.to_user_naam := public.naam_van(new.to_user);
    elsif tg_table_name = 'blokkades' then new.blocker_naam := public.naam_van(new.blocker); new.blocked_naam := public.naam_van(new.blocked);
    elsif tg_table_name = 'groups' then new.created_by_naam := public.naam_van(new.created_by);
    elsif tg_table_name = 'group_members' then new.user_naam := public.naam_van(new.user_id); new.group_naam := (select g.name from public.groups g where g.id = new.group_id);
    elsif tg_table_name = 'rooms' then new.host_naam := public.naam_van(new.host);
    end if;
  exception when others then null;
  end;
  return new;
end $f$;

create or replace function public.naam_volgt() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  begin
    if tg_table_name = 'groups' then update public.group_members set group_naam = new.name where group_id = new.id; return null; end if;
    update public.device_stats set user_naam = new.display_name where user_id = new.id;
    update public.scores set user_naam = new.display_name where user_id = new.id;
    update public.dag_slagen set user_naam = new.display_name where user_id = new.id;
    update public.speelbeurten set user_naam = new.display_name where user_id = new.id;
    update public.beheer_berichten set user_naam = new.display_name where user_id = new.id;
    update public.friendships set requester_naam = requester_naam where new.id in (requester, addressee);
    update public.challenges set challenger_naam = challenger_naam where new.id in (challenger, opponent);
    update public.invites set from_user_naam = from_user_naam where new.id in (from_user, to_user);
    update public.blokkades set blocker_naam = blocker_naam where new.id in (blocker, blocked);
    update public.groups set created_by_naam = new.display_name where created_by = new.id;
    update public.group_members set user_naam = new.display_name where user_id = new.id;
    update public.rooms set host_naam = new.display_name where host = new.id;
  exception when others then null;
  end;
  return null;
end $f$;

create or replace function public.slag_tel(p_beurt uuid, p_goed integer, p_sport text default null) returns jsonb
language plpgsql security definer set search_path = '' as $f$
declare me uuid := auth.uid(); nu timestamptz := clock_timestamp(); b public.speelbeurten; d public.dag_slagen; g integer := least(greatest(coalesce(p_goed, 0), 0), 100000); t numeric; open integer; erbij integer; nieuw integer;
begin
  if me is null then raise exception 'not_logged_in'; end if;
  if p_beurt is null then raise exception 'bad_beurt'; end if;
  insert into public.speelbeurten (id, user_id, sport, dag, begon, laatst)
    values (p_beurt, me, case when p_sport in ('padel', 'tennis', 'pickleball') then p_sport end, (nu at time zone 'Europe/Brussels')::date, nu, nu) on conflict (id) do nothing;
  get diagnostics nieuw = row_count;
  if nieuw = 1 then delete from public.speelbeurten where user_id = me and begon < nu - interval '8 days'; end if;
  select * into b from public.speelbeurten where id = p_beurt and user_id = me for update;
  if not found or b.begon < nu - interval '7 days' then raise exception 'bad_beurt'; end if;
  insert into public.dag_slagen (user_id, dag, laatst) values (me, b.dag, nu) on conflict (user_id, dag) do nothing;
  select * into d from public.dag_slagen where user_id = me and dag = b.dag for update;
  -- speeltijd die nog niet geteld was. Twee toestellen tegelijk geven dus geen dubbele tijd
  t := d.tijd + least(600, greatest(0, extract(epoch from nu - greatest(b.laatst, d.laatst))));
  open := greatest(g - b.geteld, 0);
  erbij := greatest(0, least(open, floor(5 + 1.5 * t)::integer - d.goed, 3000 - d.goed));
  update public.speelbeurten set laatst = nu, gevraagd = greatest(gevraagd, g), geteld = geteld + erbij, sprong = greatest(sprong, open - erbij) where id = b.id;
  update public.dag_slagen set laatst = nu, tijd = t, goed = goed + erbij where user_id = me and dag = b.dag;
  return jsonb_build_object('geteld', b.geteld + erbij, 'vandaag', d.goed + erbij, 'vol', d.goed + erbij >= 3000,
    'uit', (select p.klassement_uit from public.profiles p where p.id = me));
end $f$;

-- een speler uit het klassement halen: alleen een beheerder
alter table public.profiles add column if not exists klassement_uit boolean not null default false;
create or replace function public.klassement_guard() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is not null and not public.is_admin() then new.klassement_uit := old.klassement_uit; end if;
  return new;
end $f$;
drop trigger if exists klassement_guard on public.profiles;
create trigger klassement_guard before update on public.profiles for each row when (new.klassement_uit is distinct from old.klassement_uit) execute function public.klassement_guard();

create or replace function public.admin_klassement_zet(p_id uuid, p_uit boolean) returns void language plpgsql security definer set search_path = '' as $f$
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  update public.profiles set klassement_uit = coalesce(p_uit, false) where id = p_id and klassement_uit is distinct from coalesce(p_uit, false);
  if found then insert into public.beheer_berichten (user_id, wat) values (p_id, jsonb_build_object('klas', not coalesce(p_uit, false))); end if;
end $f$;

-- voor Beheer: per speler de cijfers van de laatste 14 dagen die iets zeggen over vals spelen
create or replace function public.admin_klassement(p_id uuid default null) returns table (user_id uuid, week integer, top integer, vlug integer, vlug_min integer, sprong integer, score integer)
language plpgsql stable security definer set search_path = '' as $f$
begin
  if not public.is_admin() then raise exception 'Alleen voor de beheerder'; end if;
  return query
    with d as (select x.user_id as u, x.dag, x.goed, x.tijd, case when x.tijd >= 60 then round(x.goed * 60 / x.tijd) else 0 end as pm from public.dag_slagen x
        where x.dag > (now() at time zone 'Europe/Brussels')::date - 14 and (p_id is null or x.user_id = p_id)),
      a as (select d.u, sum(d.goed) filter (where d.dag >= date_trunc('week', now() at time zone 'Europe/Brussels')::date) as w, max(d.goed) as t,
        (array_agg(d.pm order by d.pm desc) filter (where d.goed >= 300))[1] as v, (array_agg(d.tijd / 60 order by d.pm desc) filter (where d.goed >= 300))[1] as m from d group by d.u),
      b as (select s.user_id as u, max(s.sprong) as s from public.speelbeurten s where s.begon > now() - interval '14 days' and (p_id is null or s.user_id = p_id) group by s.user_id),
      c as (select s.user_id as u, max(s.score) as sc from public.scores s where s.created_at > now() - interval '14 days' and (p_id is null or s.user_id = p_id) group by s.user_id)
    select p.id, coalesce(a.w, 0)::integer, coalesce(a.t, 0)::integer, coalesce(a.v, 0)::integer, coalesce(a.m, 0)::integer, coalesce(b.s, 0)::integer, coalesce(c.sc, 0)::integer
    from public.profiles p left join a on a.u = p.id left join b on b.u = p.id left join c on c.u = p.id where p_id is null or p.id = p_id;
end $f$;

-- Overgang: wie nog met een versie tot 249 speelt, meldt zich niet live. Zijn slagen van deze week blijven meetellen tot maandag 4 januari 2027 of tot hij bijwerkt. Daarna telt alleen wat live geteld is.
-- En wie alles wist (stats.wis), begint ook in het klassement opnieuw.
create or replace function public.slagen_volgen() returns trigger language plpgsql security definer set search_path = '' as $f$
declare w numeric := case when jsonb_typeof(new.stats->'wis') = 'number' then (new.stats->>'wis')::numeric else 0 end; o numeric := 0;
begin
  if tg_op = 'UPDATE' and jsonb_typeof(old.stats->'wis') = 'number' then o := (old.stats->>'wis')::numeric; end if;
  if w > o then delete from public.dag_slagen where user_id = new.user_id and laatst <= to_timestamp(least(w, 4102444800000) / 1000); end if;
  if w = 0 and now() < '2027-01-04 00:00:00+01' and not exists (select 1 from public.speelbeurten s where s.user_id = new.user_id) then
    insert into public.dag_slagen as x (user_id, dag, goed, tijd)
      select new.user_id, e.key::date, least(3000, sum((e.value->>'h')::numeric))::integer, least(3000, sum((e.value->>'h')::numeric))
      from public.device_stats d, jsonb_each(case when jsonb_typeof(d.stats->'days') = 'object' then d.stats->'days' else '{}'::jsonb end) e
      where d.user_id = new.user_id and e.key ~ '^2026-12-(2[1-9]|3[01])$|^2027-01-0[1-3]$' and jsonb_typeof(e.value->'h') = 'number' and (e.value->>'h')::numeric > 0
      group by e.key
    on conflict (user_id, dag) do update set goed = greatest(x.goed, excluded.goed), tijd = greatest(x.tijd, excluded.tijd) where excluded.goed > x.goed;
  end if;
  return null;
exception when others then return null;   -- het bewaren van je eigen cijfers mag hier nooit op vastlopen
end $f$;
drop trigger if exists slagen_volgen on public.device_stats;
create trigger slagen_volgen after insert or update of stats on public.device_stats for each row execute function public.slagen_volgen();
insert into public.dag_slagen as x (user_id, dag, goed, tijd)
  select d.user_id, e.key::date, least(3000, sum((e.value->>'h')::numeric))::integer, least(3000, sum((e.value->>'h')::numeric))
  from public.device_stats d, jsonb_each(case when jsonb_typeof(d.stats->'days') = 'object' then d.stats->'days' else '{}'::jsonb end) e
  where now() < '2027-01-04 00:00:00+01' and e.key ~ '^2026-12-(2[1-9]|3[01])$|^2027-01-0[1-3]$' and jsonb_typeof(e.value->'h') = 'number' and (e.value->>'h')::numeric > 0
    and not exists (select 1 from public.speelbeurten s where s.user_id = d.user_id) and not exists (select 1 from public.device_stats w where w.user_id = d.user_id and coalesce(w.stats->>'wis', '0') <> '0')
  group by d.user_id, e.key
on conflict (user_id, dag) do update set goed = greatest(x.goed, excluded.goed), tijd = greatest(x.tijd, excluded.tijd) where excluded.goed > x.goed;

revoke all on function public.slag_tel(uuid, integer, text), public.klassement_guard(), public.admin_klassement_zet(uuid, boolean), public.admin_klassement(uuid), public.slagen_volgen() from public, anon, authenticated;
grant execute on function public.slag_tel(uuid, integer, text), public.admin_klassement_zet(uuid, boolean), public.admin_klassement(uuid) to authenticated;
notify pgrst, 'reload schema';

-- =====================================================================
--  VERSIE 269: drie kleine verstrengingen (goedgekeurd door Victor)
-- =====================================================================
-- 1. Of twee spelers vrienden of clubgenoten zijn, vraag je niet meer op zonder account.
revoke all on function public.are_friends(uuid, uuid), public.share_group(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid), public.share_group(uuid, uuid) to authenticated, service_role;

-- 2. Voor- en achternaam zijn hooguit 40 tekens (de app laat er 20 en 30 toe, de volledige naam had al een grens van 40).
alter table public.profiles drop constraint if exists profiles_first_name_check;
alter table public.profiles add constraint profiles_first_name_check check (first_name is null or char_length(first_name) <= 40);
alter table public.profiles drop constraint if exists profiles_last_name_check;
alter table public.profiles add constraint profiles_last_name_check check (last_name is null or char_length(last_name) <= 40);

-- 3. In je eigen profiel mag de app enkel nog deze velden aanpassen. Al de rest loopt via de veilige functies.
--    Krijgt de app er een veld bij, zet het dan ook hier, anders weigert de database de hele aanpassing.
revoke update on public.profiles from authenticated;
grant update (settings, settings_updated_at, avatar_version, display_name, first_name, last_name) on public.profiles to authenticated;
notify pgrst, 'reload schema';

-- =====================================================================
--  VERSIE 269: functies vast, regels sneller, een chatbericht nooit dubbel (goedgekeurd door Victor)
-- =====================================================================
-- 1. Deze zeven rekenen enkel met wat ze krijgen. Met een leeg zoekpad kan niemand ze iets anders laten gebruiken.
alter function public.division_for(bigint) set search_path = '';
alter function public.division_for(integer) set search_path = '';
alter function public.division_index(text) set search_path = '';
alter function public.division_name(integer) set search_path = '';
alter function public.division_start(text) set search_path = '';
alter function public.title_for(text) set search_path = '';
alter function public.points_cap() set search_path = '';

-- 2. Zelfde regels als voorheen, maar "wie ben ik" en "ben ik beheerder" worden een keer per vraag opgezocht in plaats van bij elke rij.
alter policy challenges_admin_read    on public.challenges        using ((select public.is_admin()));
alter policy challenges_insert        on public.challenges        with check (challenger = (select auth.uid()) and public.are_friends((select auth.uid()), opponent) and challenger_score is null and opponent_score is null and status = 'open');
alter policy challenges_read          on public.challenges        using (challenger = (select auth.uid()) or opponent = (select auth.uid()));
alter policy stats_admin_read         on public.device_stats      using ((select public.is_admin()));
alter policy stats_change             on public.device_stats      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy stats_delete             on public.device_stats      using (user_id = (select auth.uid()));
alter policy stats_write              on public.device_stats      with check (user_id = (select auth.uid()));
alter policy friends_admin_read       on public.friendships       using ((select public.is_admin()));
alter policy friends_read             on public.friendships       using (requester = (select auth.uid()) or addressee = (select auth.uid()));
alter policy members_admin_read       on public.group_members     using ((select public.is_admin()));
alter policy groups_admin_read        on public.groups            using ((select public.is_admin()));
alter policy invites_delete           on public.invites           using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
alter policy invites_insert           on public.invites           with check (from_user = (select auth.uid()) and public.are_friends(from_user, to_user));
alter policy invites_read             on public.invites           using (from_user = (select auth.uid()) or to_user = (select auth.uid()) or (select public.is_admin()));
alter policy profiles_admin_delete    on public.profiles          using ((select public.is_admin()));
alter policy profiles_admin_read      on public.profiles          using ((select public.is_admin()));
alter policy profiles_admin_update    on public.profiles          using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy profiles_update          on public.profiles          using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy rooms_admin              on public.rooms             using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy rooms_read               on public.rooms             using (host = (select auth.uid()) or public.are_friends((select auth.uid()), host));
alter policy rooms_write              on public.rooms             using (host = (select auth.uid())) with check (host = (select auth.uid()));
alter policy scores_admin_read        on public.scores            using ((select public.is_admin()));
alter policy scores_delete            on public.scores            using (user_id = (select auth.uid()));
alter policy scores_insert            on public.scores            with check (user_id = (select auth.uid()));
alter policy overzicht_admin_read     on public.spelers_overzicht using ((select public.is_admin()));
alter policy overzicht_admin_update   on public.spelers_overzicht using ((select public.is_admin())) with check ((select public.is_admin()));

-- 3. Elk bericht krijgt van de app een eigen nummer (nr). Komt hetzelfde nummer nog eens binnen, dan weigert de database het (23505):
--    de app weet dan dat het al aangekomen was. Versies tot 268 sturen geen nummer, daar verandert niets.
alter table public.invites add column if not exists nr uuid;
create unique index if not exists invites_nr_een on public.invites (from_user, nr) where nr is not null;
grant insert (nr) on public.invites to authenticated;
notify pgrst, 'reload schema';

-- =====================================================================
--  NA VERSIE 269 (29 december 2026): hooguit 100000 winkelpunten per speler per dag
-- =====================================================================
-- Let op: een training met laptop geeft de hele rondescore (hooguit 3000), dus een fanatieke speler haalt 100000 in ruim een uur. Drukste echte dag tot nu: 76841 punten in 40 rondes. SwingPoints van de ranking hebben geen grens.
-- Wat erboven komt, telt niet mee: geen fout, coins_added is dan 0. De teller staat bij het profiel en niet in dag_slagen, want die rijen verdwijnen als iemand zijn slagen wist.
-- Een speler kan de teller niet zelf aanpassen (geen update-recht op die kolommen). Andere grens? Het getal 100000 hieronder aanpassen.
alter table public.profiles add column if not exists punten_dag date;
alter table public.profiles add column if not exists punten_vandaag integer not null default 0;
create or replace function public.award_match(p_mode text, p_good integer default 0, p_won boolean default false, p_stronger boolean default false, p_id text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me public.profiles; c integer := 0; sp integer := 0; before_div text; al boolean; good integer := least(greatest(coalesce(p_good, 0), 0), 300);
  nr text := nullif(left(trim(coalesce(p_id, '')), 40), ''); vandaag date := (now() at time zone 'Europe/Brussels')::date; had integer;
begin
  if auth.uid() is null then raise exception 'Niet ingelogd'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  al := nr is not null and nr = any(me.award_ids);                                                                 -- deze beloning is al geteld
  if not al and me.last_award_at is not null and me.last_award_at > now() - interval '10 seconds' then raise exception 'Te snel na elkaar'; end if;
  if p_mode = 'ranked' then sp := case when p_won then (case when p_stronger then 30 else 25 end) else -12 end;     -- ranking: alleen SwingPoints
  elsif p_mode = 'match' then c := good * 10 + case when p_won then 500 else 150 end;                              -- wedstrijd: winkelpunten
  else c := good * 10; end if;                                                                                     -- training: winkelpunten
  if al then
    before_div := public.division_for(greatest(0, me.swing_points - sp));
  else
    before_div := public.division_for(me.swing_points);
    had := case when me.punten_dag = vandaag then me.punten_vandaag else 0 end;
    c := least(c, greatest(0, 100000 - had));                                                                      -- hooguit 100000 winkelpunten per dag
    perform set_config('swinglab.rpc', '1', true);
    update public.profiles set coins = coins + c, swing_points = greatest(0, swing_points + sp), last_award_at = now(), punten_dag = vandaag, punten_vandaag = had + c,
      award_ids = case when nr is null then award_ids else (array_append(award_ids, nr))[greatest(1, cardinality(award_ids) - 18):] end
    where id = auth.uid() returning * into me;
    -- exclusieve items en titels voor elke bereikte divisie
    update public.profiles set
      unlocked_items = (select array(select distinct unnest(me.unlocked_items || (select array_agg('div:' || lower(d)) from unnest(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende']) with ordinality t(d, n)
                         where n <= array_position(array['Brons','Zilver','Goud','Platina','Diamant','Pro','Legende'], public.division_for(me.swing_points)))))),
      title = public.title_for(public.division_for(me.swing_points))
    where id = auth.uid() returning * into me;
  end if;
  return json_build_object('coins', me.coins, 'swing_points', me.swing_points, 'division', me.division, 'title', me.title, 'unlocked_items', me.unlocked_items,
    'promoted', me.division <> before_div and me.swing_points > 0 and sp > 0, 'demoted', me.division <> before_div and sp < 0, 'coins_added', c, 'sp_added', sp, 'eerder', al);
end $$;
notify pgrst, 'reload schema';
