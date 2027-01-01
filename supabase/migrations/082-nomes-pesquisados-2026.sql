-- Nomes pesquisados e aprovados em 01/01/2027 para disputas com poucos candidatos.
with novos(ss, nome, nn) as (values
  ('grafica','Gráfica Max','grafica max'), ('grafica','Publicart','publicart'),
  ('grafica','E4 Gráfica','e4 grafica'), ('grafica','Impress','impress'),
  ('grafica','Ponto Digital','ponto digital'),
  ('banco','Bradesco','bradesco'), ('banco','Santander','santander'),
  ('banco','Nubank','nubank'), ('banco','Banco Inter','banco inter'),
  ('medico-cardiologista','Dr. Rafael Vasconcellos Barreto','dr. rafael vasconcellos barreto'),
  ('medico-cardiologista','Dr. Alexandre Duarte Costa','dr. alexandre duarte costa'),
  ('medico-cardiologista','Dra. Hellen Ast','dra. hellen ast'),
  ('medico-cardiologista','Dr. Luiz Flavio Andrade Prado','dr. luiz flavio andrade prado'),
  ('medico-cardiologista','Dr. Reinaldo Figueiredo Neto','dr. reinaldo figueiredo neto'),
  ('medico-cardiologista','Dr. Sérgio Reis','dr. sergio reis'),
  ('cursos-livres','Cebrac','cebrac'), ('cursos-livres','Microlins','microlins'),
  ('cursos-livres','Instituto Embelleze','instituto embelleze'),
  ('cursos-livres','Grau Profissional','grau profissional'),
  ('cursinho','Carcará Carreiras Policiais','carcara carreiras policiais'),
  ('cursinho','Objetivo Polícia','objetivo policia'),
  ('cursinho','Curso Master Aju','curso master aju')
)
insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, origem, status)
select s.id, s.edicao_id, n.nome, n.nn, 'oficial', 'aprovado'
from novos n
join subcategorias s on s.slug = n.ss and s.edicao_id = '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8'
where not exists (select 1 from candidatos z where z.subcategoria_id = s.id
  and (z.nome_normalizado = n.nn or lower(trim(z.nome)) = lower(n.nome)));

update candidatos c set nome = 'Dr. Fabricio Anjos de Andrade',
  nome_normalizado = 'dr. fabricio anjos de andrade'
from subcategorias s
where s.id = c.subcategoria_id and s.slug = 'medico-cardiologista'
  and c.edicao_id = '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8' and c.nome = 'Fabrico dos Anjos';
