-- Edicao 2026 (CDL Aracaju): candidatos iniciais das categorias novas e juncao
-- dos tres seguros em "Corretora de seguros". Aprovado em 31/12/2026.
do $$
declare
  v_ed uuid;
  v_n int;
begin
  select e.id into strict v_ed from edicao e join tenants t on t.id = e.tenant_id
    where t.slug = 'aracaju' and e.ano = 2026;
  if exists (select 1 from votos where edicao_id = v_ed) then
    raise exception 'edicao 2026 ja tem votos';
  end if;
  if exists (select 1 from candidatos c join subcategorias s on s.id = c.subcategoria_id
    where s.edicao_id = v_ed and s.slug in ('politico-do-ano','cantor-banda','churrascaria','comida-regional',
      'acai','delivery','seguro-residencial','seguro-empresarial','seguro-veiculos')) then
    raise exception 'ja existem candidatos nas categorias novas';
  end if;

  update subcategorias set nome = 'Corretora de seguros', slug = 'corretora-de-seguros'
    where edicao_id = v_ed and slug = 'seguro-residencial';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'seguro: %', v_n; end if;
  delete from subcategorias where edicao_id = v_ed and slug in ('seguro-empresarial', 'seguro-veiculos');
  get diagnostics v_n = row_count;
  if v_n <> 2 then raise exception 'seguros removidos: %', v_n; end if;

  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, origem, status)
  select s.id, v_ed, n.nome,
    translate(lower(n.nome), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc'), 'oficial', 'aprovado'
  from (values
    ('churrascaria', array['Churrascaria O Pirata','Casa da Picanha','Sr. Espetto','Churrascaria Dom Pedro',
      'Ponto da Picanha','Boi Bom','Filé do Boi','Churrascaria Espeto do Sul','Delícia Churrascaria',
      'Sal e Brasa','Fuego Churrascaria','Rei da Picanha','Carro de Bois','Bode Veio']),
    ('comida-regional', array['Carne de Sol do Ramiro','Cariri','Carne de Sol do Picuí','Mistura Nordestina',
      'Tapiocaria La Tapioca','Tempero Nordestino','Carne do Sol da Paraíba','Caranguejo Boteco','Caçarola',
      'Pitu com Pirão da Eliane','Café da Gente','Terra Tupi','Maria Farinha','Confraria do Cajueiro','Arrumadíssimo']),
    ('acai', array['Açaí Aju','Pede Açaí','Best Açailandia','Açaí Blindado','Açaí Paulista','Açaí e Cia',
      'Serv Açaí','Açaí Danado de Bom','Açaí Dez','Planet Açaí','Açaí Mais','Trevo Açaí','Ip Açaí','Kayana Açaí Gourmet']),
    ('delivery', array['Cactus','Locus','A Paulistinha','Galego Lanches','Forneria','Ligue Lanche',
      'Korea Food & Delivery','Petisco Delivery Aju','D. Pereira Delivery','The Smashed','Black Beef',
      'Pizzaria Du Porto','Carro de Bois','Arrumadíssimo','Pescatore']),
    ('cantor-banda', array['Calcinha Preta','Mestrinho','Natanzinho Lima','Unha Pintada','Erivaldo de Carira',
      'Mimi do Acordeon','Sergival','Héloa','The Baggios','Antônio Carlos du Aracaju','Lula Ribeiro',
      'Alex Sant''Anna','Caçula do Forró','Ararão do Forró','Forró 10']),
    ('corretora-de-seguros', array['Elusa Guimarães Seguros','Lucas Prime - Corretor de Seguros','Tranquila Seguros',
      'Dalbosco','M Cavalcante','Guardian','Quallity','HFL','VSX Seguros','Vivere Seguros','Transeguro','Vallia',
      'Soledade','Almarje','Alcantara & Madureira']),
    ('politico-do-ano', array['Fábio Mitidieri','Emília Corrêa','Rogério Carvalho','Alessandro Vieira','Yandra Moura',
      'Cláudio Mitidieri','João Daniel','Fábio Reis','Delegada Katarina','Ícaro de Valmir','Capitão Samuel',
      'Gustinho Ribeiro','Cristiano Cavalcante','Jorginho Araújo','Zezinho Sobral'])
  ) l(slug, nomes)
  cross join lateral unnest(l.nomes) n(nome)
  join subcategorias s on s.edicao_id = v_ed and s.slug = l.slug;
  get diagnostics v_n = row_count;
  if v_n <> 103 then raise exception 'candidatos inseridos: %', v_n; end if;
end $$;
