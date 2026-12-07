-- grana.com — limite de crédito do cartão.
-- Com o limite, o app mostra quanto já foi usado (compras cuja fatura ainda não venceu) e quanto sobra.
-- Só acrescenta uma coluna: a versão anterior do app continua funcionando.

alter table public.cartoes add column if not exists limite numeric(12, 2) check (limite is null or limite >= 0);
