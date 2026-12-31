-- 072: autorizacao opcional para a CDL chamar no WhatsApp (campanhas futuras).
-- Vale so com whatsapp_validado = true. Nulo = nao autorizou.
-- Quem votou antes desta coluna existir NAO autorizou: nao preencher retroativo.
alter table votantes add column if not exists contato_autorizado_em timestamptz;
alter table votantes add column if not exists contato_autorizado_texto text;
