-- 073: votantes de 2025 com WhatsApp validado e DDD 79 entram na lista do convite.
-- Os dados foram inseridos direto no banco (origem = 'melhores_2025').
comment on column convite_contatos.autorizou_em is 'Data em que a pessoa autorizou divulgacao. EXCECAO: em origem = melhores_2025 e a data do voto; essas pessoas nao marcaram autorizacao de divulgacao e entraram com base no OK do juridico da CDL, informado em 31/12/2026.';
