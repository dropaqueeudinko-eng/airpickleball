-- ═══════════════════════════════════════════════════════════════════════════
-- AIR Pickleball — Sistema de Propostas
-- Cole este arquivo inteiro em: Supabase → SQL Editor → New query → Run
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) SÓCIOS COM ACESSO AO PAINEL ─────────────────────────────────────────────
-- ⚠️ TROQUE pelo e-mail com que você vai entrar no painel (o mesmo do Supabase Auth)
create table if not exists public.partners (
  email      text primary key,
  created_at timestamptz not null default now()
);
insert into public.partners (email) values ('TROQUE-PELO-SEU-EMAIL@exemplo.com')
on conflict do nothing;

create or replace function public.is_partner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.partners
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2) DADOS DA ARENA (uma linha só, usada em todas as propostas) ──────────────
create table if not exists public.arena (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.arena (id, data) values (1, '{}'::jsonb) on conflict do nothing;

-- 3) PROPOSTAS ───────────────────────────────────────────────────────────────
create table if not exists public.proposals (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  status           text not null default 'draft' check (status in ('draft','published','accepted')),
  client_name      text not null default '',
  client_company   text not null default '',
  title            text not null default '',
  message          text not null default '',
  video_url        text not null default '',
  cover_image      text not null default '',
  items            jsonb not null default '[]'::jsonb,
  discount_pct     numeric not null default 0,
  payment_terms    text not null default '',
  terms            text not null default '',
  valid_until      date,
  contact_name     text not null default '',
  contact_whatsapp text not null default '',
  show_arena       boolean not null default true,
  views            int not null default 0,
  last_viewed_at   timestamptz,
  accepted_at      timestamptz,
  accepted_name    text,
  accepted_phone   text,
  accepted_total   numeric,
  accepted_selection jsonb,
  created_by       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists proposals_touch on public.proposals;
create trigger proposals_touch before update on public.proposals
  for each row execute function public.touch_updated_at();

-- 4) SEGURANÇA (RLS): só sócios mexem nas tabelas ────────────────────────────
alter table public.partners  enable row level security;
alter table public.arena     enable row level security;
alter table public.proposals enable row level security;

drop policy if exists partners_all  on public.partners;
drop policy if exists arena_all     on public.arena;
drop policy if exists proposals_all on public.proposals;
create policy partners_all  on public.partners  for all to authenticated using (public.is_partner()) with check (public.is_partner());
create policy arena_all     on public.arena     for all to authenticated using (public.is_partner()) with check (public.is_partner());
create policy proposals_all on public.proposals for all to authenticated using (public.is_partner()) with check (public.is_partner());

-- 5) FUNÇÕES PÚBLICAS (o cliente acessa só a proposta do link dele) ──────────
create or replace function public.get_proposal(p_slug text, p_track boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.proposals; a jsonb;
begin
  select * into r from public.proposals where slug = p_slug and status <> 'draft';
  if not found then return null; end if;
  if p_track then
    update public.proposals set views = views + 1, last_viewed_at = now() where id = r.id;
  end if;
  select data into a from public.arena where id = 1;
  return jsonb_build_object(
    'proposal', to_jsonb(r) - 'created_by' - 'accepted_phone',
    'arena', coalesce(a, '{}'::jsonb)
  );
end $$;

create or replace function public.accept_proposal(
  p_slug text, p_name text, p_phone text, p_selected jsonb, p_total numeric
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.proposals
     set status = 'accepted', accepted_at = now(), accepted_name = p_name,
         accepted_phone = p_phone, accepted_selection = p_selected, accepted_total = p_total
   where slug = p_slug and status = 'published'
     and (valid_until is null or valid_until >= current_date);
  return found;
end $$;

grant execute on function public.get_proposal(text, boolean) to anon, authenticated;
grant execute on function public.accept_proposal(text, text, text, jsonb, numeric) to anon, authenticated;

-- 6) ARMAZENAMENTO DE IMAGENS / VÍDEOS ───────────────────────────────────────
insert into storage.buckets (id, name, public) values ('proposals', 'proposals', true)
on conflict (id) do nothing;

drop policy if exists "proposals_write"  on storage.objects;
drop policy if exists "proposals_update" on storage.objects;
drop policy if exists "proposals_delete" on storage.objects;
create policy "proposals_write"  on storage.objects for insert to authenticated with check (bucket_id = 'proposals' and public.is_partner());
create policy "proposals_update" on storage.objects for update to authenticated using (bucket_id = 'proposals' and public.is_partner());
create policy "proposals_delete" on storage.objects for delete to authenticated using (bucket_id = 'proposals' and public.is_partner());
