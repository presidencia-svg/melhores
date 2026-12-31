-- 078: edicao 2026 (CDL Aracaju): Cursos livres passa a se chamar Cursos profissionalizantes.
update subcategorias s
set nome = 'Cursos profissionalizantes'
from edicao e join tenants t on t.id = e.tenant_id
where s.edicao_id = e.id and t.slug = 'aracaju' and e.ano = 2026 and s.slug = 'cursos-livres';
