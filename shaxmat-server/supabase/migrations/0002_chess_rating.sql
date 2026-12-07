-- Energetika shaxmati: reyting, soat va durang taklifi.
-- Reyting jadvali oyinlar-src/lib/shaxmat/online/rating.ts dagi RATING bilan bir xil bo'lishi shart.

create table public.chess_players (
  id          bigint primary key,            -- Telegram user id
  name        text not null default '',
  rating      integer not null default 100 check (rating between 100 and 4000),
  games       integer not null default 0,
  wins        integer not null default 0,
  losses      integer not null default 0,
  draws       integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index chess_players_rating_idx on public.chess_players (rating desc, updated_at) where games > 0;

alter table public.chess_players enable row level security;
revoke all on public.chess_players from anon, authenticated;

alter table public.chess_rooms
  add column clock          jsonb,                         -- { limitMs, w, b, since }
  add column draw           jsonb,                         -- { offer, lastPly: { w, b } }
  add column abandoned      text check (abandoned in ('w', 'b')),
  add column rated          boolean not null default false,
  add column rating_change  jsonb,                         -- { w: {before, after}, b: {...} } — faqat chess_apply_rating yozadi
  add column seen_w         timestamptz,
  add column seen_b         timestamptz;

-- Juftlik limiti (24 soatda 5 ta reytingli o'yin) uchun
create index chess_rooms_pair_idx on public.chess_rooms (white_id, black_id, created_at desc) where rated;

-- Reyting o'zgarishi (chegaralashdan oldin). Jadval o'yin tugagan paytdagi reytingga qarab: 1000 va undan yuqori — +12 / −15.
create or replace function public.chess_rating_delta(p_rating integer, p_result text, p_penalty integer)
returns integer language sql immutable as $$
  select (case p_result
            when 'win'  then case when p_rating >= 1000 then 12 else 8 end
            when 'loss' then case when p_rating >= 1000 then -15 else -7 end
            else 0
          end) - coalesce(p_penalty, 0);
$$;

-- Tugagan xona uchun reytingni BIR MARTA qo'llaydi (qayta chaqirilsa — avvalgi natijani qaytaradi).
-- p_events: [{ color, id, name, result: win|loss|draw, penalty }] — id bo'yicha tartiblangan (bloklash tartibi).
create or replace function public.chess_apply_rating(p_code text, p_events jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_room   public.chess_rooms%rowtype;
  v_ev     jsonb;
  v_id     bigint;
  v_res    text;
  v_old    integer;
  v_new    integer;
  v_out    jsonb := '{}'::jsonb;
begin
  select * into v_room from public.chess_rooms where code = p_code for update;
  if not found then return null; end if;
  if v_room.rating_change is not null then return v_room.rating_change; end if;
  if v_room.status <> 'finished' or not v_room.rated then return null; end if;

  for v_ev in select value from jsonb_array_elements(p_events) loop
    v_id  := (v_ev->>'id')::bigint;
    v_res := v_ev->>'result';
    if v_id is distinct from v_room.white_id and v_id is distinct from v_room.black_id then
      raise exception 'chess_apply_rating: % bu xonaning o''yinchisi emas', v_id;
    end if;
    insert into public.chess_players (id, name) values (v_id, coalesce(v_ev->>'name', ''))
      on conflict (id) do update set name = excluded.name;
    select rating into v_old from public.chess_players where id = v_id for update;
    v_new := least(4000, greatest(100, v_old + public.chess_rating_delta(v_old, v_res, (v_ev->>'penalty')::integer)));
    update public.chess_players set
      rating = v_new,
      games  = games + 1,
      wins   = wins + (v_res = 'win')::integer,
      losses = losses + (v_res = 'loss')::integer,
      draws  = draws + (v_res = 'draw')::integer,
      updated_at = now()
    where id = v_id;
    v_out := v_out || jsonb_build_object(v_ev->>'color', jsonb_build_object('before', v_old, 'after', v_new));
  end loop;

  update public.chess_rooms set rating_change = v_out where code = p_code;
  return v_out;
end;
$$;

revoke all on function public.chess_apply_rating(text, jsonb) from public, anon, authenticated;
revoke all on function public.chess_rating_delta(integer, text, integer) from public, anon, authenticated;
grant execute on function public.chess_apply_rating(text, jsonb) to service_role;
grant all on public.chess_players to service_role;
