-- Quem votou na edicao anterior nao precisa tirar outra selfie.
-- Guarda quando a pessoa foi dispensada; a foto antiga nao e' copiada.
alter table public.votantes
  add column if not exists selfie_dispensada_em timestamptz;

comment on column public.votantes.selfie_dispensada_em is
  'Dispensado da selfie por ter votado na edicao anterior do mesmo tenant.';

-- Liga so para a CDL Aracaju. Para desligar: valor = 'desligada'.
insert into public.app_config (tenant_id, chave, valor)
select id, 'dispensa_selfie_recorrente', 'ligada' from public.tenants where slug = 'aracaju'
on conflict (tenant_id, chave) do update set valor = excluded.valor;
