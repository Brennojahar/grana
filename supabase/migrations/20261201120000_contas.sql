-- grana.com — contas e transferências.
-- Cada pessoa cadastra as próprias contas (Nubank, Mercado Pago, VR, VT...). Cada movimentação diz
-- de qual conta sai ou para qual entra; sem conta, vale a conta principal (a primeira da lista).
-- Transferência = um lançamento do tipo 'transferencia' que tira de conta_id e põe em conta_destino_id.
-- Tudo aqui só acrescenta: a versão anterior do app continua lendo as mesmas tabelas.

create table public.contas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 40),
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

alter table public.lancamentos add column conta_id uuid references public.contas (id) on delete set null;
alter table public.lancamentos add column conta_destino_id uuid references public.contas (id) on delete set null;
alter table public.recorrencias add column conta_id uuid references public.contas (id) on delete set null;
alter table public.recorrencias add column conta_destino_id uuid references public.contas (id) on delete set null;
-- Conta que paga a fatura do cartão: as compras no cartão saem dela.
alter table public.cartoes add column conta_id uuid references public.contas (id) on delete set null;

alter type public.tipo_movimento add value if not exists 'transferencia';

alter table public.contas enable row level security;
create policy "dono le" on public.contas for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.contas for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.contas for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.contas for delete to authenticated using (user_id = (select auth.uid()));
