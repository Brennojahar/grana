-- grana.com — categorias de gasto e metas (aba "resumo").
-- Cada gasto tem no máximo uma categoria (as tags continuam livres). A categoria pode ter uma meta mensal
-- e pode ser marcada como dívida: aí ela sai do gráfico de gastos e aparece na lista de dívidas.
-- O perfil ganha a meta de economia (% do que entra) e a meta da reserva.
-- Tudo aqui só acrescenta: a versão anterior do app continua funcionando.

create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 40),
  cor text not null default '#91949a',
  meta numeric(12, 2) check (meta is null or meta >= 0),
  divida boolean not null default false,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

alter table public.lancamentos add column if not exists categoria_id uuid references public.categorias (id) on delete set null;
alter table public.recorrencias add column if not exists categoria_id uuid references public.categorias (id) on delete set null;
alter table public.perfis add column if not exists meta_economia numeric(5, 2) check (meta_economia is null or meta_economia between 0 and 100);
alter table public.perfis add column if not exists meta_reserva numeric(12, 2) check (meta_reserva is null or meta_reserva >= 0);

alter table public.categorias enable row level security;
create policy "dono le" on public.categorias for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.categorias for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.categorias for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.categorias for delete to authenticated using (user_id = (select auth.uid()));
