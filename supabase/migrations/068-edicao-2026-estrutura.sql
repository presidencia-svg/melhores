-- Melhores do Ano CDL Aracaju 2026 — prepara a edicao para a campanha.
--
-- 1) A edicao "2026" tinha sido criada com ano=2027 porque o ano 2026 estava
--    ocupado pela edicao demo (nome "...2024", dados sinteticos). O ano aparece
--    no site ("edicao 2027"), nas imagens de compartilhamento e na logo.
--    Demo vai para ano=2024 (bate com o nome) e a edicao real fica com 2026.
-- 2) Copia categorias e subcategorias da edicao 2025 (real, 10 cats / 103 subs).
-- 3) Candidatos oficiais de 2026 = oficiais aprovados de 2025 + o podio (top 3)
--    de cada subcategoria de 2025, sem duplicar por nome normalizado.
--    Vencedores de 2025 voltam para "defender o titulo"; sugestoes publicas
--    continuam abertas para novos nomes.
--
-- Idempotencia: aborta se a edicao destino ja tiver categorias.

do $$
declare
  v_src  uuid := '602eea78-25ea-4f4f-8e0a-e900d4a32990'; -- 2025 (real)
  v_dst  uuid := '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8'; -- 2026 (nova)
  v_demo uuid := '9cddd5c7-0755-4215-9daa-505a97eee547'; -- demo sintetica
begin
  if exists (select 1 from categorias where edicao_id = v_dst) then
    raise exception 'edicao 2026 ja tem categorias — nada a fazer';
  end if;

  update edicao set ano = 2024 where id = v_demo and ano = 2026;
  update edicao set ano = 2026 where id = v_dst;

  create temp table map_cat on commit drop as
    select id as old_id, gen_random_uuid() as new_id
    from categorias where edicao_id = v_src;

  insert into categorias (id, edicao_id, nome, slug, descricao, icone, ordem, ativa)
  select m.new_id, v_dst, c.nome, c.slug, c.descricao, c.icone, c.ordem, c.ativa
  from categorias c join map_cat m on m.old_id = c.id;

  create temp table map_sub on commit drop as
    select id as old_id, gen_random_uuid() as new_id
    from subcategorias where edicao_id = v_src;

  insert into subcategorias (id, categoria_id, edicao_id, nome, slug, descricao, ordem, ativa)
  select ms.new_id, mc.new_id, v_dst, s.nome, s.slug, s.descricao, s.ordem, s.ativa
  from subcategorias s
  join map_sub ms on ms.old_id = s.id
  join map_cat mc on mc.old_id = s.categoria_id;

  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, descricao, foto_url, origem, status)
  select distinct on (ms.new_id, coalesce(c.nome_normalizado, lower(c.nome)))
    ms.new_id, v_dst, c.nome, c.nome_normalizado, c.descricao, c.foto_url, 'oficial', 'aprovado'
  from candidatos c
  join map_sub ms on ms.old_id = c.subcategoria_id
  where c.edicao_id = v_src
    and c.status = 'aprovado'
    and c.candidato_canonico_id is null
    and (
      c.origem = 'oficial'
      or c.id in (
        select unnest(array[p.top1_id, p.top2_id, p.top3_id])
        from v_podium p where p.edicao_id = v_src
      )
    )
  order by ms.new_id, coalesce(c.nome_normalizado, lower(c.nome)), (c.origem = 'oficial') desc;
end $$;
