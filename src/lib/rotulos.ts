import type { ContasTag, CorTag, Tipo, TipoMov } from './tipos';

export interface RotuloTipo {
  tipo: Tipo;
  /** Singular: "saída". */
  nome: string;
  /** Coluna da grade: "saídas". */
  plural: string;
  /** Item do menu adicionar: "gastos com cartão". */
  menu: string;
  dica: string;
}

export const TIPOS: RotuloTipo[] = [
  { tipo: 'entrada', nome: 'entrada', plural: 'entradas', menu: 'entrada', dica: 'salário, vales, outras rendas' },
  { tipo: 'saida', nome: 'saída', plural: 'saídas', menu: 'saída', dica: 'contas fixas, boletos, aluguel' },
  { tipo: 'diario', nome: 'diário', plural: 'diários', menu: 'diário', dica: 'gastos do dia a dia, compras' },
  { tipo: 'economia', nome: 'economia', plural: 'economias', menu: 'economia', dica: 'reserva, investimentos' },
  { tipo: 'cartao', nome: 'cartão', plural: 'cartão', menu: 'gastos com cartão', dica: 'compras ou a fatura do cartão' },
];

/** A transferência não tem coluna na grade: aparece na lista do dia e no menu adicionar quando há 2 contas. */
export const TRANSFERENCIA = {
  tipo: 'transferencia' as const,
  nome: 'transferência',
  plural: 'transferências',
  menu: 'transferência',
  dica: 'de uma conta para outra',
};

export function rotulo(t: Tipo): RotuloTipo;
export function rotulo(t: TipoMov): Omit<RotuloTipo, 'tipo'> & { tipo: TipoMov };
export function rotulo(t: TipoMov) {
  return t === 'transferencia' ? TRANSFERENCIA : TIPOS.find((x) => x.tipo === t)!;
}

export const COR_TIPO: Record<TipoMov, string> = {
  entrada: 'var(--entrada)',
  saida: 'var(--saida)',
  diario: 'var(--diario)',
  economia: 'var(--economia)',
  cartao: 'var(--cartao)',
  transferencia: 'var(--transferencia)',
};


export const CORES_TAG: { cor: CorTag; nome: string }[] = [
  { cor: 'cinza', nome: 'cinza' },
  { cor: 'amarelo', nome: 'amarelo' },
  { cor: 'vermelho', nome: 'vermelho' },
  { cor: 'rosa', nome: 'rosa' },
  { cor: 'azul', nome: 'azul' },
  { cor: 'roxo', nome: 'roxo' },
  { cor: 'verde', nome: 'verde' },
  { cor: 'marrom', nome: 'marrom' },
];

/** Os cálculos que uma tag pode deixar de fora, na ordem em que aparecem. */
export const CONTAS_TAG: { conta: keyof ContasTag; nome: string }[] = [
  { conta: 'conta_saldo', nome: 'saldos' },
  { conta: 'conta_performance', nome: 'performance' },
  { conta: 'conta_economizado', nome: 'economizado' },
  { conta: 'conta_custo_vida', nome: 'custo de vida' },
  { conta: 'conta_diario_medio', nome: 'diário médio' },
];
