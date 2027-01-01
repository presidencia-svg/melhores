-- Nas disputas de medicos todos sao doutores: fica so o nome da pessoa.
update candidatos c
set nome = regexp_replace(c.nome, '^\s*(dra?|doutora?)(\.\s*|\s+)', '', 'i'),
    nome_normalizado = regexp_replace(c.nome_normalizado, '^\s*(dra?|doutora?)(\.\s*|\s+)', '', 'i')
from subcategorias s
where s.id = c.subcategoria_id
  and s.slug in ('ginecologista', 'medico-cardiologista', 'medico-clinico', 'pediatra')
  and c.edicao_id = '99bf7722-78f0-4b5a-b0a8-29f0e881b1a8'
  and c.nome ~* '^\s*(dra?|doutora?)(\.\s*|\s+)';
