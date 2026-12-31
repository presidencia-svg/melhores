-- 071: convite para votar, enviado pelo WhatsApp a quem autorizou divulgacao.
-- Nasce DESLIGADO: sem app_config 'auto_convite' = 'on' nada sai.

-- DDD + ultimos 8 digitos (o 55 e o "9" nao contam).
create or replace function convite_phone_key(p text)
returns text language sql immutable set search_path = '' as $$
  select case when length(x.n) in (10, 11) then left(x.n, 2) || right(x.n, 8) end
  from (
    select case when length(d.v) >= 12 and d.v like '55%' then substr(d.v, 3) else d.v end as n
    from (select regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^0+', '') as v) d
  ) x
$$;

create table if not exists convite_contatos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  phone_key text not null,
  telefone text not null,
  primeiro_nome text not null default '',
  origem text not null,
  autorizou_em timestamptz not null,
  status text not null default 'na_fila'
    check (status in ('na_fila','enviando','enviado','entregue','lido','falhou','pulado')),
  mensagem_id text unique,
  reservado_em timestamptz,
  enviado_em timestamptz,
  status_em timestamptz,
  erro text,
  saiu_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (tenant_id, phone_key)
);
create index if not exists convite_contatos_fila on convite_contatos (tenant_id, status, autorizou_em desc);
create index if not exists convite_contatos_reserva on convite_contatos (tenant_id, reservado_em);

-- Quem pediu para sair. Vale para sempre, mesmo que a lista seja reimportada.
create table if not exists convite_descadastros (
  tenant_id uuid not null references tenants(id) on delete cascade,
  phone_key text not null,
  origem text not null,
  criado_em timestamptz not null default now(),
  primary key (tenant_id, phone_key)
);

alter table convite_contatos enable row level security;
alter table convite_descadastros enable row level security;
revoke all on convite_contatos, convite_descadastros from anon, authenticated;

create index if not exists votantes_edicao_phone_key on votantes (edicao_id, convite_phone_key(whatsapp));

-- Reserva o proximo lote. A trava impede duas execucoes de passarem do limite
-- do dia; quem foi reservado nunca volta sozinho para a fila (nao duplica).
create or replace function convite_reservar(p_tenant uuid, p_edicao uuid, p_cap int, p_lote int)
returns table (id uuid, telefone text, primeiro_nome text)
language plpgsql set search_path = public as $$
declare v_hoje int;
begin
  perform pg_advisory_xact_lock(hashtext('convite:' || p_tenant::text));
  select count(*) into v_hoje from convite_contatos c
  where c.tenant_id = p_tenant
    and c.reservado_em >= date_trunc('day', now() at time zone 'America/Maceio') at time zone 'America/Maceio';

  return query
  update convite_contatos u set status = 'enviando', reservado_em = now()
  where u.id in (
    select c.id from convite_contatos c
    where c.tenant_id = p_tenant and c.status = 'na_fila' and c.saiu_em is null
      and not exists (select 1 from convite_descadastros d
                      where d.tenant_id = p_tenant and d.phone_key = c.phone_key)
      and not exists (select 1 from votantes v
                      where v.edicao_id = p_edicao and convite_phone_key(v.whatsapp) = c.phone_key)
    order by c.autorizou_em desc, c.id
    limit greatest(0, least(p_lote, p_cap - v_hoje))
  )
  returning u.id, u.telefone, u.primeiro_nome;
end $$;

-- Descadastro: grava o pedido e tira da fila, na mesma transacao.
create or replace function convite_descadastrar(p_tenant uuid, p_telefone text, p_origem text)
returns boolean language plpgsql set search_path = public as $$
declare k text := convite_phone_key(p_telefone);
begin
  if k is null then return false; end if;
  insert into convite_descadastros (tenant_id, phone_key, origem) values (p_tenant, k, p_origem)
  on conflict do nothing;
  update convite_contatos c
  set saiu_em = coalesce(c.saiu_em, now()),
      status = case when c.status = 'na_fila' then 'pulado' else c.status end
  where c.tenant_id = p_tenant and c.phone_key = k;
  return true;
end $$;

revoke execute on function convite_reservar(uuid, uuid, int, int) from public, anon, authenticated;
revoke execute on function convite_descadastrar(uuid, text, text) from public, anon, authenticated;
grant execute on function convite_reservar(uuid, uuid, int, int) to service_role;
grant execute on function convite_descadastrar(uuid, text, text) to service_role;
