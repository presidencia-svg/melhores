-- Quem votou na edicao anterior e trocou de numero refaz a selfie e so vota
-- depois de confirmar o novo WhatsApp.
alter table public.votantes
  add column if not exists exige_whatsapp boolean not null default false;

comment on column public.votantes.exige_whatsapp is
  'Votou na edicao anterior mas trocou de numero: refaz a selfie e so vota depois de confirmar o novo WhatsApp.';
