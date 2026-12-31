-- Dos telefones recebidos, devolve os que NAO podem receber campanha: quem
-- pediu para sair e numeros que nao da para conferir (na duvida, nao envia).
create or replace function convite_bloqueados(p_tenant uuid, p_telefones text[])
returns text[] language sql stable set search_path = public as $$
  select coalesce(array_agg(t.fone), '{}')
  from unnest(p_telefones) as t(fone)
  where convite_phone_key(t.fone) is null
     or exists (select 1 from convite_descadastros d
                where d.tenant_id = p_tenant and d.phone_key = convite_phone_key(t.fone))
$$;
revoke execute on function convite_bloqueados(uuid, text[]) from public, anon, authenticated;
grant execute on function convite_bloqueados(uuid, text[]) to service_role;
