-- 077: edicao 2026 (CDL Aracaju): Cursinho passa a se chamar Cursinho preparatorio.
update subcategorias s
set nome = 'Cursinho preparatório', descricao = 'Prepara para vestibular, Enem e concurso.'
from edicao e join tenants t on t.id = e.tenant_id
where s.edicao_id = e.id and t.slug = 'aracaju' and e.ano = 2026 and s.slug = 'cursinho';
