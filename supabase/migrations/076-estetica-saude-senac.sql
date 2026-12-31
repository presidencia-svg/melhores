-- 076: edicao 2026 (CDL Aracaju): Clinicas esteticas vai de Servicos para Saude e
-- recebe os mais votados de 2025 (total 15); "Senac Sergipe" se junta a "Senac".
-- Pedido em 31/12/2026. A edicao 2025 nao e alterada.
do $$
declare
  v_ed uuid;
  v_sau uuid;
  v_est uuid;
  v_n int;
begin
  select e.id into strict v_ed from edicao e join tenants t on t.id = e.tenant_id
    where t.slug = 'aracaju' and e.ano = 2026;
  if exists (select 1 from votos where edicao_id = v_ed) then
    raise exception 'edicao 2026 ja tem votos';
  end if;
  select id into strict v_est from subcategorias where edicao_id = v_ed and slug = 'clinicas-esteticas';
  select categoria_id into strict v_sau from subcategorias where edicao_id = v_ed and slug = 'laboratorio';

  update subcategorias set categoria_id = v_sau, ordem = 6 where id = v_est;

  insert into candidatos (subcategoria_id, edicao_id, nome, nome_normalizado, origem, status)
  select v_est, v_ed, n.nome,
    translate(lower(n.nome), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc'), 'oficial', 'aprovado'
  from unnest(array['Luana D''almeida','Mariana Venite','Laserpil','Vanessa Nobre',
    'Clínica Liziane Barreto','Vita Derm','Rayane Brito','Clínica Dermoestética','Emagrecentro',
    'Capillary Derm','Lívia Magalhães Estética','Espaço M']) n(nome);
  select count(*) into v_n from candidatos where subcategoria_id = v_est and status = 'aprovado';
  if v_n <> 15 then raise exception 'esteticas: %', v_n; end if;

  delete from candidatos c using subcategorias s
    where s.id = c.subcategoria_id and s.edicao_id = v_ed and s.slug = 'cursos-livres'
      and c.nome = 'Senac Sergipe';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'senac: %', v_n; end if;
end $$;
