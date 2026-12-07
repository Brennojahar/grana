import { fimDoMes, inicioDoMes, somarDias, somarMeses } from './datas';
import { contaEm, movimentos, previsaoDiaria, resumoDiario } from './motor';
import type { Categoria, Dados, Dia, Movimento } from './tipos';

/** "até hoje" conta só o que já aconteceu; "previsto" conta o período inteiro mais a previsão de diário. */
export type Modo = 'real' | 'previsto';

const cent = (v: number) => Math.round(v * 100);
const real = (c: number) => c / 100;
const GASTOS = new Set(['saida', 'diario', 'cartao']);

export interface NumerosPeriodo {
  entradas: number;
  /** Saídas + diários + cartão (+ previsão de diário no modo previsto). */
  gastos: number;
  economias: number;
  /** Entradas − gastos − economias. */
  sobra: number;
  /** Economias ÷ entradas, de 0 a 1 (0 sem entradas). */
  economizado: number;
  /** Gastos ÷ entradas, de 0 a 1. */
  gastosDaRenda: number;
  /** Parcelas fixas de dívida no período (repetições em categoria de dívida). */
  parcelas: number;
  /** Entradas fixas no período (repetições de entrada: salário, vales). */
  rendaFixa: number;
  /** Parcelas ÷ renda fixa, de 0 a 1. */
  parcelasDaRenda: number;
  /** Quanto da previsão de diário entrou em `gastos`. */
  previsaoDiario: number;
}

const categoriasPorId = (dados: Pick<Dados, 'categorias'>) => new Map(dados.categorias.map((c) => [c.id, c]));

/** Movimentos do período; no modo "até hoje", só os de até `hoje`. */
function movsDoPeriodo(dados: Dados, de: Dia, ate: Dia, hoje: Dia, modo: Modo): Movimento[] {
  const todos = movimentos(dados, de, ate);
  return modo === 'real' ? todos.filter((m) => m.data <= hoje) : todos;
}

/** Previsão de diário dos dias futuros sem diário, dentro do período. */
function previsaoNoPeriodo(dados: Dados, de: Dia, ate: Dia, hoje: Dia): number {
  if (ate <= hoje) return 0;
  const dias = resumoDiario(dados, de, ate, hoje).filter((r) => r.diarioPrevisto).length;
  return real(dias * cent(previsaoDiaria(dados)));
}

export function numerosPeriodo(dados: Dados, de: Dia, ate: Dia, hoje: Dia, modo: Modo): NumerosPeriodo {
  const tags = new Map(dados.tags.map((t) => [t.id, t]));
  const cats = categoriasPorId(dados);
  const movs = movsDoPeriodo(dados, de, ate, hoje, modo);
  let entradas = 0;
  let gastos = 0;
  let economias = 0;
  for (const m of movs) {
    const v = cent(m.valor);
    if (m.tipo === 'entrada') entradas += v;
    else if (m.tipo === 'economia') economias += v;
    else if (GASTOS.has(m.tipo) && contaEm(m, 'conta_custo_vida', tags)) gastos += v;
  }
  const prev = modo === 'previsto' ? cent(previsaoNoPeriodo(dados, de, ate, hoje)) : 0;
  gastos += prev;

  // Comprometimento olha o período inteiro: é sobre o que está combinado, não sobre o que já saiu.
  let parcelas = 0;
  let rendaFixa = 0;
  for (const m of movimentos(dados, de, ate)) {
    if (!m.recorrencia_id) continue;
    if (m.tipo === 'entrada') rendaFixa += cent(m.valor);
    else if (GASTOS.has(m.tipo) && m.categoria_id && cats.get(m.categoria_id)?.divida) parcelas += cent(m.valor);
  }

  return {
    entradas: real(entradas),
    gastos: real(gastos),
    economias: real(economias),
    sobra: real(entradas - gastos - economias),
    economizado: entradas > 0 ? economias / entradas : 0,
    gastosDaRenda: entradas > 0 ? gastos / entradas : 0,
    parcelas: real(parcelas),
    rendaFixa: real(rendaFixa),
    parcelasDaRenda: rendaFixa > 0 ? parcelas / rendaFixa : 0,
    previsaoDiario: real(prev),
  };
}

export interface GastoCategoria {
  /** null = sem categoria. */
  categoria: Categoria | null;
  /** O que já aconteceu até hoje. */
  ate_hoje: number;
  /** O período inteiro (sem a previsão de diário, que fica numa linha própria). */
  previsto: number;
  /** Meta do período (meta mensal × meses). null = sem meta. */
  meta: number | null;
  /** Mesmo período anterior (mês ou ano), para a seta. */
  anterior: number;
  itens: Movimento[];
}

/** Dia em que o gasto foi feito: a compra no cartão conta no dia da compra, não no vencimento da fatura. */
const diaDoGasto = (m: Movimento): Dia => m.compra ?? m.data;

/** Gastos feitos em [de, ate], pelo dia da compra (a fatura pode vencer até ~2 meses depois). */
function gastosFeitosEm(dados: Dados, de: Dia, ate: Dia): Movimento[] {
  return movimentos(dados, de, somarDias(ate, 75)).filter((m) => {
    const d = diaDoGasto(m);
    return d >= de && d <= ate;
  });
}

/**
 * Gastos (saída, diário, cartão) por categoria no período, do maior para o menor, pelo mês da compra.
 * Categorias de dívida ficam de fora: elas aparecem na lista de dívidas.
 */
export function gastosPorCategoria(dados: Dados, de: Dia, ate: Dia, hoje: Dia, meses: number, deAnterior: Dia, ateAnterior: Dia): GastoCategoria[] {
  const cats = categoriasPorId(dados);
  const grupos = new Map<string, GastoCategoria>();
  const grupo = (id: string | null) => {
    const k = id && cats.has(id) ? id : '';
    let g = grupos.get(k);
    if (!g) {
      const c = k ? cats.get(k)! : null;
      g = { categoria: c, ate_hoje: 0, previsto: 0, meta: c?.meta != null ? c.meta * meses : null, anterior: 0, itens: [] };
      grupos.set(k, g);
    }
    return g;
  };
  const entra = (m: Movimento) => GASTOS.has(m.tipo) && !(m.categoria_id && cats.get(m.categoria_id)?.divida);
  for (const m of gastosFeitosEm(dados, de, ate)) {
    if (!entra(m)) continue;
    const g = grupo(m.categoria_id);
    g.previsto = real(cent(g.previsto) + cent(m.valor));
    if (diaDoGasto(m) <= hoje) g.ate_hoje = real(cent(g.ate_hoje) + cent(m.valor));
    g.itens.push(m);
  }
  // Categoria com meta aparece mesmo sem gasto, para mostrar a meta.
  for (const c of dados.categorias) if (!c.divida && c.meta != null) grupo(c.id);
  for (const m of gastosFeitosEm(dados, deAnterior, ateAnterior)) {
    if (!entra(m)) continue;
    const k = m.categoria_id && cats.has(m.categoria_id) ? m.categoria_id : '';
    const g = grupos.get(k);
    if (g) g.anterior = real(cent(g.anterior) + cent(m.valor));
  }
  return [...grupos.values()].sort((a, b) => b.previsto - a.previsto || (a.categoria?.ordem ?? 999) - (b.categoria?.ordem ?? 999));
}

export interface Divida {
  chave: string;
  descricao: string;
  /** Valor da próxima parcela. */
  parcela: number;
  /** Parcelas que ainda vão sair depois de hoje. null = sem fim. */
  faltam: number | null;
  /** Soma do que falta (null quando não tem fim). */
  totalFalta: number | null;
  proxima: Dia;
  ultima: Dia | null;
  /** Pagamento único (lançamento avulso), não parcela. */
  unica: boolean;
}

const HORIZONTE_DIVIDAS_MESES = 120;

/** O que ainda vai sair em categorias de dívida depois de hoje, agrupado por série (ou avulso). */
export function dividas(dados: Dados, hoje: Dia): Divida[] {
  const cats = categoriasPorId(dados);
  const ate = somarMeses(hoje, HORIZONTE_DIVIDAS_MESES);
  const semFim = new Set(dados.recorrencias.filter((r) => r.ocorrencias == null && !r.fim).map((r) => r.id));
  const grupos = new Map<string, Movimento[]>();
  for (const m of movimentos(dados, somarDias(hoje, 1), ate)) {
    if (!GASTOS.has(m.tipo) || !m.categoria_id || !cats.get(m.categoria_id)?.divida) continue;
    const k = m.recorrencia_id ?? m.chave;
    grupos.set(k, [...(grupos.get(k) ?? []), m]);
  }
  const out: Divida[] = [];
  for (const [k, lista] of grupos) {
    const ord = lista.sort((a, b) => (a.data < b.data ? -1 : 1));
    const infinita = semFim.has(k);
    out.push({
      chave: k,
      descricao: ord[0].descricao,
      parcela: ord[0].valor,
      faltam: infinita ? null : ord.length,
      totalFalta: infinita ? null : real(ord.reduce((s, m) => s + cent(m.valor), 0)),
      proxima: ord[0].data,
      ultima: infinita ? null : ord[ord.length - 1].data,
      unica: !ord[0].recorrencia_id,
    });
  }
  return out.sort((a, b) => (b.totalFalta ?? Infinity) - (a.totalFalta ?? Infinity));
}

/** Total guardado em economias até `dia` (a reserva). */
export function reservaAte(dados: Dados, dia: Dia): number {
  let primeiro: Dia = dia;
  for (const l of dados.lancamentos) if (l.data < primeiro) primeiro = l.data;
  for (const r of dados.recorrencias) if (r.inicio < primeiro) primeiro = r.inicio;
  return real(movimentos(dados, primeiro, dia).reduce((s, m) => (m.tipo === 'economia' ? s + cent(m.valor) : s), 0));
}

export interface MesDoAno {
  mes: Dia;
  entradas: number;
  gastos: number;
  economias: number;
  /** passado = já acabou; atual = contém hoje; futuro = tudo previsto. */
  quando: 'passado' | 'atual' | 'futuro';
  vazio: boolean;
}

export function mesesDoAno(dados: Dados, ano: number, hoje: Dia, modo: Modo): MesDoAno[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}-01`;
    const fim = fimDoMes(mes);
    const quando = fim < hoje ? 'passado' : mes > hoje ? 'futuro' : 'atual';
    const n = numerosPeriodo(dados, mes, fim, hoje, quando === 'futuro' ? 'previsto' : modo);
    return { mes, entradas: n.entradas, gastos: n.gastos, economias: n.economias, quando, vazio: n.entradas === 0 && n.gastos === 0 && n.economias === 0 };
  });
}

export const inicioDoAno = (ano: number): Dia => `${ano}-01-01`;
export const fimDoAno = (ano: number): Dia => `${ano}-12-31`;
export { inicioDoMes, fimDoMes };
