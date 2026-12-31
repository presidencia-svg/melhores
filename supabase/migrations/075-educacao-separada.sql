-- 075: edicao 2026 (CDL Aracaju): Educacao separada em Bercario, Escola infantil,
-- Escolas, Cursinho e Faculdade (Cursos livres e Idiomas continuam).
-- Pedido em 31/12/2026. A edicao 2025 nao e alterada.
do $$
declare
  v_ed uuid;
  v_edu uuid;
  v_fac uuid;
  v_liv uuid;
  v_n int;
begin
  select e.id into strict v_ed from edicao e join tenants t on t.id = e.tenant_id
    where t.slug = 'aracaju' and e.ano = 2026;
  if exists (select 1 from votos where edicao_id = v_ed) then
    raise exception 'edicao 2026 ja tem votos';
  end if;
  select id into strict v_edu from categorias where edicao_id = v_ed and slug = 'educacao';
  select id into strict v_fac from subcategorias where edicao_id = v_ed and slug = 'faculdade';
  select id into strict v_liv from subcategorias where edicao_id = v_ed and slug = 'cursos-livres';

  insert into subcategorias (categoria_id, edicao_id, nome, slug, ordem, ativa) values
    (v_edu, v_ed, 'Berçário', 'bercario', 1, true),
    (v_edu, v_ed, 'Escola infantil', 'escola-infantil', 2, true),
    (v_edu, v_ed, 'Cursinho', 'cursinho', 4, true);

  update subcategorias s set ordem = o.ordem
  from (values ('escolas', 3), ('faculdade', 5), ('cursos-livres', 6), ('idiomas', 7)) o(slug, ordem)
  where s.edicao_id = v_ed and s.slug = o.slug;
  get diagnostics v_n = row_count;
  if v_n <> 4 then raise exception 'ordem: %', v_n; end if;

  -- Faculdades que estavam em Cursos livres. Estacio e Unit ja existem em Faculdade.
  update candidatos set subcategoria_id = v_fac
    where subcategoria_id = v_liv and nome in ('Ufs', 'Uninassau', 'Facar');
  get diagnostics v_n = row_count;
  if v_n <> 3 then raise exception 'faculdades movidas: %', v_n; end if;
  delete from candidatos
    where subcategoria_id = v_liv and nome in ('Estácio (Unesa)', 'Universidade Tiradentes (Unit)');
  get diagnostics v_n = row_count;
  if v_n <> 2 then raise exception 'repetidas removidas: %', v_n; end if;

  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, origem, status)
  select s.id, v_ed, n.nome,
    translate(lower(n.nome), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc'), 'oficial', 'aprovado'
  from (values
    ('bercario', array['Berçário Primeiros Passos','Alfa e Beto Hotelzinho Berçário e Escola',
      'Escola e Berçário Mamãe Coruja','Bebê e Cia','Brincar e Aprender Berçário e Escola',
      'Girassol Berçário e Escola','Meu Bebê Berçário e Pré Escola','Balão Mágico Berçário e Educação Infantil']),
    ('escola-infantil', array['Babylandia','Colégio Recanto do Pequeno Príncipe','Alfa e Beto Hotelzinho Berçário e Escola',
      'Escola e Berçário Mamãe Coruja','Le Petit','Sesinho','Sonho de Criança','A Mágica do Saber','Sonho de Ícaro',
      'Escola Gente Miúda e Genial','O Mundo da Criança','Escola Castelo Mágico','Jardim Escola Aurora',
      'Balão Mágico Berçário e Educação Infantil']),
    ('cursinho', array['G8 Cursos','Ponto dos Concursos Aracaju','Porta Concursos','Curso do Dan','Cursos Passei',
      'Professor Orlanne Português Objetivo Para Concursos']),
    ('faculdade', array['Faculdade Pio Décimo','Fanese'])
  ) l(slug, nomes)
  cross join lateral unnest(l.nomes) n(nome)
  join subcategorias s on s.edicao_id = v_ed and s.slug = l.slug;
  get diagnostics v_n = row_count;
  if v_n <> 30 then raise exception 'candidatos inseridos: %', v_n; end if;
end $$;
