/** Os cinco tipos que têm coluna na grade. */
export type Tipo = 'entrada' | 'saida' | 'diario' | 'economia' | 'cartao';
/** Tipo de uma movimentação: os da grade mais a transferência entre contas (que não muda o total). */
export type TipoMov = Tipo | 'transferencia';
export type Frequencia = 'diaria' | 'semanal' | 'mensal' | 'anual';

/** Data no formato AAAA-MM-DD, sempre no fuso local do usuário. */
export type Dia = string;

export interface Lancamento {
  id: string;
  data: Dia;
  tipo: TipoMov;
  valor: number;
  descricao: string;
  cartao_id: string | null;
  /** Categoria do gasto (uma só). null = sem categoria. */
  categoria_id: string | null;
  /** Conta de onde sai (ou para onde entra). null = conta principal. */
  conta_id: string | null;
  /** Só na transferência: conta que recebe. */
  conta_destino_id: string | null;
  /** Preenchido quando este lançamento substitui uma ocorrência de recorrência. */
  recorrencia_id: string | null;
  /** Data original da ocorrência substituída (pode diferir de `data` se ela foi movida). */
  ocorrencia: Dia | null;
  /** Ocorrência apagada: some do cálculo, mas fica registrada para não voltar. */
  pulado: boolean;
  tag_ids: string[];
}

export interface Recorrencia {
  id: string;
  tipo: TipoMov;
  descricao: string;
  valor: number;
  frequencia: Frequencia;
  inicio: Dia;
  /** null = sem fim. */
  ocorrencias: number | null;
  /** Último dia em que ainda vale (usado ao encerrar "desta em diante"). */
  fim: Dia | null;
  cartao_id: string | null;
  categoria_id: string | null;
  conta_id: string | null;
  conta_destino_id: string | null;
  tag_ids: string[];
}

export type CorTag = 'cinza' | 'amarelo' | 'vermelho' | 'rosa' | 'azul' | 'roxo' | 'verde' | 'marrom';

/** Em quais cálculos as movimentações com a tag entram (false = fica de fora). */
export interface ContasTag {
  conta_saldo: boolean;
  conta_performance: boolean;
  conta_economizado: boolean;
  conta_custo_vida: boolean;
  conta_diario_medio: boolean;
}

export interface Tag extends ContasTag {
  id: string;
  nome: string;
  cor: CorTag;
}

export interface ItemPrevisao {
  id: string;
  descricao: string;
  valor: number;
}

export interface Cartao {
  id: string;
  nome: string;
  dia_fechamento: number;
  dia_vencimento: number;
  /** Conta que paga a fatura: as compras no cartão saem dela. null = conta principal. */
  conta_id: string | null;
  /** Limite de crédito. null = não cadastrado. */
  limite: number | null;
}

/** Onde o dinheiro está: conta corrente, carteira digital, vale. A primeira da ordem é a principal. */
export interface Conta {
  id: string;
  nome: string;
  ordem: number;
}

export interface Perfil {
  nome: string;
  divisor_dias: number;
  /** Meta de economia em % do que entra (ex.: 10). null = sem meta. */
  meta_economia?: number | null;
  /** Meta de quanto juntar na reserva (soma das economias). null = sem meta. */
  meta_reserva?: number | null;
}

/** Para onde vai o gasto (mercado, casa...). Cada gasto tem no máximo uma. */
export interface Categoria {
  id: string;
  nome: string;
  /** Cor em hexadecimal, só para o gráfico. */
  cor: string;
  /** Meta de gasto por mês. null = sem meta. */
  meta: number | null;
  /** Categoria de dívidas: fica fora do gráfico de gastos e alimenta a lista de dívidas. */
  divida: boolean;
  ordem: number;
}

/** Uma ocorrência concreta num dia, seja avulsa ou vinda de uma recorrência. */
export interface Movimento {
  chave: string;
  data: Dia;
  tipo: TipoMov;
  valor: number;
  descricao: string;
  cartao_id: string | null;
  categoria_id: string | null;
  conta_id: string | null;
  conta_destino_id: string | null;
  lancamento_id: string | null;
  /** Compra no cartão: o dia em que foi feita (`data` é o vencimento da fatura). null nos outros. */
  compra: Dia | null;
  recorrencia_id: string | null;
  ocorrencia: Dia | null;
  /** Posição na série (1 = primeira), quando vem de recorrência. */
  posicao: number | null;
  total: number | null;
  tag_ids: string[];
}

export interface ResumoDia {
  dia: Dia;
  entradas: number;
  saidas: number;
  diarios: number;
  economias: number;
  cartao: number;
  /** true quando o valor de `diarios` é a previsão, não um gasto lançado. */
  diarioPrevisto: boolean;
  saldo: number;
  /** Saldo de cada conta no fim do dia (id da conta → valor). Vazio quando não há contas cadastradas. */
  porConta: Record<string, number>;
}

export interface Dados {
  perfil: Perfil;
  lancamentos: Lancamento[];
  recorrencias: Recorrencia[];
  previsao: ItemPrevisao[];
  cartoes: Cartao[];
  contas: Conta[];
  categorias: Categoria[];
  checkins: Dia[];
  tags: Tag[];
}
