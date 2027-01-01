-- A 068 trouxe para 2026 so o podio de 2025: 40 disputas ficaram com 3 nomes.
-- Completa cada subcategoria ate 12 nomes com os mais votados de 2025
-- (12 primeiros da disputa, minimo de 10 votos), sem respostas em branco,
-- repeticoes e nomes fora do ramo. Idempotente (nao repete nome existente).
with ns as (
  select s.id, s.slug ss, c.edicao_id from subcategorias s
  join categorias c on c.id = s.categoria_id
  where c.edicao_id = '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8'
), os as (
  select id, slug ss from subcategorias
  where edicao_id = '602eea78-25ea-4f4f-8e0a-e900d4a32990'
), cv as (
  select coalesce(k.candidato_canonico_id, k.id) id, count(*) v
  from votos v join candidatos k on k.id = v.candidato_id
  where v.edicao_id = '602eea78-25ea-4f4f-8e0a-e900d4a32990' group by 1
), r as (
  select ns.id nid, ns.ss, ns.edicao_id, k.nome, k.descricao, k.foto_url, cv.v,
    coalesce(k.nome_normalizado, lower(k.nome)) nn,
    row_number() over (partition by ns.id order by cv.v desc, k.nome) rk
  from ns join os on os.ss = ns.ss
  join candidatos k on k.subcategoria_id = os.id and k.status = 'aprovado'
    and k.candidato_canonico_id is null
  join cv on cv.id = k.id
), fora(ss, nome) as (values
  ('sushi','Yokan'), ('artesanato-local','Lojinha do Ferreira Costa'),
  ('eletrodomesticos','Amazon'), ('eletrodomesticos','Shoppe'), ('tecidos','Shoppe'),
  ('eletrodomesticos','Aju Celulares'), ('papelaria-corporativa','Aju Celulares'),
  ('papelaria-corporativa','Armarinho'), ('livraria','Carlos'),
  ('moda-intima-praia','Eu Gosto Sexshop'), ('supermercado','Supermercado Bombom'),
  ('cursos-livres','Universidade Tiradentes (Unit)'), ('cursos-livres','Ufs'),
  ('cursos-livres','Ifs - Instituto Federal de Sergipe'), ('cursos-livres','Senac Sergipe'),
  ('cursos-livres','G8 Cursos'), ('cursos-livres','Carcará Carreiras Policiais'),
  ('correspondentes-bancarios','Ajufest'), ('correspondentes-bancarios','Feira do Turista'),
  ('correspondentes-bancarios','Fontes C'), ('credito-financiamento','Ponto Banese'),
  ('credito-financiamento','Automania'), ('equipamentos-industriais','No Ferreira Costa'),
  ('equipamentos-industriais','Sorveteria Retrô Aracaju'),
  ('suprimentos-empresariais','Na Shopee'), ('suprimentos-empresariais','Ótica Diniz'),
  ('construtora','Santa Maria'), ('hoteis','Holte Sesc'), ('turismo','Viral'),
  ('dentista','Liane'), ('hospital','São Lucas'), ('clinica-medica','Complexo de Saúde Unimed'),
  ('plano-saude','Unimed'), ('plano-saude','Sus'),
  ('escritorios-coworking','Assis Mendonça Advogados'), ('escritorios-coworking','Prime'),
  ('construtora','Stanza'), ('padaria','União'), ('laboratorio','Solim'), ('laboratorio','Unimed'),
  ('seguranca-monitoramento','Dea Servicos e Segurança'), ('pet-shop','Atalaia Rações Pet'),
  ('psicologo','Cleberson Franclin Tavares Costa')
), a as (
  select r.*, row_number() over (partition by nid order by rk) pos,
    (select count(*) from candidatos z where z.subcategoria_id = r.nid and z.status = 'aprovado') ja
  from r
  where rk <= 12 and v >= 10
    and r.nome !~* '^(nenhum|n[aã]o conhe[cç]o)'
    and not exists (select 1 from fora f where f.ss = r.ss and lower(f.nome) = lower(trim(r.nome)))
    and not exists (select 1 from candidatos z where z.subcategoria_id = r.nid
      and (coalesce(z.nome_normalizado, lower(z.nome)) = r.nn or lower(trim(z.nome)) = lower(trim(r.nome))))
), n as (
  select nid, edicao_id, descricao, foto_url, ss, ja,
    case nome when 'Aracaje da Nete' then 'Acarajé da Nete'
      when 'Dr: Joanderson' then 'Dr. Joanderson'
      when 'De. Gilson Ramos' then 'Dr. Gilson Ramos'
      when 'Mix Matheus' then 'Mix Mateus' else nome end nome,
    case nome when 'Aracaje da Nete' then 'acaraje da nete'
      when 'Dr: Joanderson' then 'dr. joanderson'
      when 'De. Gilson Ramos' then 'dr. gilson ramos'
      when 'Mix Matheus' then 'mix mateus' else nn end nn
  from a where ja + pos <= 12
)
insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, descricao, foto_url, origem, status)
select nid, edicao_id, nome, nn, descricao, foto_url, 'oficial', 'aprovado' from n;

-- "Nenhum" veio do podio de 2025 como se fosse candidato.
update candidatos c set status = 'rejeitado'
where c.edicao_id = '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8' and c.status = 'aprovado'
  and lower(trim(c.nome)) = 'nenhum'
  and not exists (select 1 from votos v where v.candidato_id = c.id);
