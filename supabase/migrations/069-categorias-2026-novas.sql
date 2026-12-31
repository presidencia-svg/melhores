-- Edicao 2026 (CDL Aracaju): categorias novas aprovadas em 31/12/2026.
-- Area Personalidades (Influenciador e Reporter mudam para ca), alimentacao,
-- faculdade, bancos e seguros. A edicao 2025 nao e alterada.
do $$
declare
  v_ed uuid;
  v_pers uuid;
  v_ali uuid;
  v_edu uuid;
  v_emp uuid;
  v_n int;
begin
  select e.id into strict v_ed from edicao e join tenants t on t.id = e.tenant_id
    where t.slug = 'aracaju' and e.ano = 2026;
  if exists (select 1 from votos v join subcategorias s on s.id = v.subcategoria_id where s.edicao_id = v_ed) then
    raise exception 'edicao 2026 ja tem votos';
  end if;
  select id into strict v_ali from categorias where edicao_id = v_ed and slug = 'alimentacao';
  select id into strict v_edu from categorias where edicao_id = v_ed and slug = 'educacao';
  select id into strict v_emp from categorias where edicao_id = v_ed and slug = 'empresas-negocios';

  insert into categorias (edicao_id, nome, slug, ordem, ativa)
    values (v_ed, 'Personalidades', 'personalidades', 11, true) returning id into v_pers;

  update subcategorias set categoria_id = v_pers, ordem = 2 where edicao_id = v_ed and slug = 'influenciador';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'influenciador: %', v_n; end if;
  update subcategorias set categoria_id = v_pers, ordem = 3, nome = 'Repórter' where edicao_id = v_ed and slug = 'reporter';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'reporter: %', v_n; end if;

  insert into subcategorias (categoria_id, edicao_id, nome, slug, ordem, ativa) values
    (v_pers, v_ed, 'Político do Ano', 'politico-do-ano', 1, true),
    (v_pers, v_ed, 'Cantor / Banda', 'cantor-banda', 4, true),
    (v_ali, v_ed, 'Churrascaria', 'churrascaria', 10, true),
    (v_ali, v_ed, 'Comida regional', 'comida-regional', 11, true),
    (v_ali, v_ed, 'Açaí', 'acai', 12, true),
    (v_ali, v_ed, 'Delivery', 'delivery', 13, true),
    (v_edu, v_ed, 'Faculdade', 'faculdade', 4, true),
    (v_emp, v_ed, 'Banco', 'banco', 6, true),
    (v_emp, v_ed, 'Seguro residencial', 'seguro-residencial', 7, true),
    (v_emp, v_ed, 'Seguro empresarial', 'seguro-empresarial', 8, true),
    (v_emp, v_ed, 'Seguro de veículos', 'seguro-veiculos', 9, true);

  -- Bancos citados pela CDL
  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, origem, status)
  select s.id, v_ed, n.nome, lower(n.nome), 'oficial', 'aprovado'
  from subcategorias s, (values ('Banese'), ('Sicredi')) n(nome)
  where s.edicao_id = v_ed and s.slug = 'banco';

  -- Ja cadastrados em categoria vizinha: copia, sem tirar da origem
  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, descricao, foto_url, origem, status)
  select d.id, v_ed, c.nome, c.nome_normalizado, c.descricao, c.foto_url, 'oficial', 'aprovado'
  from candidatos c
  join subcategorias o on o.id = c.subcategoria_id
  join subcategorias d on d.edicao_id = v_ed and d.slug =
    case o.slug when 'credito-financiamento' then 'banco' when 'cursos-livres' then 'faculdade' end
  where c.edicao_id = v_ed and c.status = 'aprovado' and c.nome in
    ('Banco do Brasil', 'Banco do Nordeste', 'Caixa', 'Estácio (Unesa)', 'Universidade Tiradentes (Unit)');
end $$;
