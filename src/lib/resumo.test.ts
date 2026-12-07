import { describe, expect, it } from 'vitest';
import { dividas, gastosPorCategoria, numerosPeriodo, reservaAte } from './resumo';
import type { Dados, Lancamento, Recorrencia } from './tipos';

let n = 0;
const id = () => `r${++n}`;
const l = (data: string, tipo: Lancamento['tipo'], valor: number, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: id(), data, tipo, valor, descricao: '', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [], ...extra,
});
const rec = (inicio: string, tipo: Recorrencia['tipo'], valor: number, ocorrencias: number | null, extra: Partial<Recorrencia> = {}): Recorrencia => ({
  id: id(), tipo, descricao: 'x', valor, frequencia: 'mensal', inicio, ocorrencias, fim: null, cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, tag_ids: [], ...extra,
});

function base(): Dados {
  return {
    perfil: { nome: '', divisor_dias: 30 },
    lancamentos: [],
    recorrencias: [],
    previsao: [{ id: 'p', descricao: 'comida', valor: 300 }],
    cartoes: [],
    contas: [],
    categorias: [
      { id: 'mer', nome: 'mercado', cor: '#0f0', meta: 400, divida: false, ordem: 0 },
      { id: 'div', nome: 'dívidas', cor: '#f00', meta: null, divida: true, ordem: 1 },
      { id: 'lazer', nome: 'lazer', cor: '#00f', meta: 100, divida: false, ordem: 2 },
    ],
    checkins: [],
    tags: [],
  };
}

describe('resumo', () => {
  const d = base();
  d.recorrencias = [rec('2026-12-05', 'entrada', 1000, null), rec('2026-12-07', 'saida', 200, 3, { categoria_id: 'div', descricao: 'consignado' })];
  d.lancamentos = [
    l('2026-11-10', 'diario', 50, { categoria_id: 'mer' }),
    l('2026-12-02', 'diario', 80, { categoria_id: 'mer' }),
    l('2026-12-20', 'saida', 120, { categoria_id: 'mer' }),
    l('2026-12-03', 'saida', 30),
    l('2026-12-18', 'economia', 100),
  ];
  const hoje = '2026-12-10';

  it('até hoje × previsto', () => {
    const r = numerosPeriodo(d, '2026-12-01', '2026-12-31', hoje, 'real');
    expect(r).toMatchObject({ entradas: 1000, gastos: 310, economias: 0, sobra: 690 });
    const p = numerosPeriodo(d, '2026-12-01', '2026-12-31', hoje, 'previsto');
    // 21 dias futuros (11 a 31) com previsão de 10/dia, menos nenhum diário lançado depois de hoje
    expect(p.previsaoDiario).toBe(210);
    expect(p.gastos).toBe(310 + 120 + 210);
    expect(p.economias).toBe(100);
    expect(p.parcelasDaRenda).toBeCloseTo(0.2);
  });

  it('gastos por categoria sem a de dívida, com meta e mês anterior', () => {
    const g = gastosPorCategoria(d, '2026-12-01', '2026-12-31', hoje, 1, '2026-11-01', '2026-11-30');
    expect(g.map((x) => [x.categoria?.nome ?? null, x.ate_hoje, x.previsto, x.meta, x.anterior])).toEqual([
      ['mercado', 80, 200, 400, 50],
      [null, 30, 30, null, 0],
      ['lazer', 0, 0, 100, 0],
    ]);
  });

  it('dívidas: parcelas que faltam depois de hoje', () => {
    const dv = dividas(d, hoje);
    expect(dv).toHaveLength(1);
    expect(dv[0]).toMatchObject({ descricao: 'consignado', parcela: 200, faltam: 2, totalFalta: 400, proxima: '2027-01-07', ultima: '2027-02-07', unica: false });
  });

  it('categoria conta a compra no cartão no mês da compra, não no da fatura', () => {
    const c = base();
    c.cartoes = [{ id: 'k', nome: 'k', dia_fechamento: 4, dia_vencimento: 11, conta_id: null, limite: null }];
    c.lancamentos = [l('2026-12-06', 'cartao', 70, { cartao_id: 'k', categoria_id: 'mer' })]; // vence 11/01
    const dez = gastosPorCategoria(c, '2026-12-01', '2026-12-31', '2026-12-10', 1, '2026-11-01', '2026-11-30');
    expect(dez.find((x) => x.categoria?.id === 'mer')).toMatchObject({ ate_hoje: 70, previsto: 70 });
    const jan = gastosPorCategoria(c, '2027-01-01', '2027-01-31', '2026-12-10', 1, '2026-12-01', '2026-12-31');
    expect(jan.find((x) => x.categoria?.id === 'mer')).toMatchObject({ previsto: 0, anterior: 70 });
    // O saldo continua pela fatura: em dezembro o gasto não sai da conta.
    expect(numerosPeriodo(c, '2026-12-01', '2026-12-31', '2026-12-10', 'real').gastos).toBe(0);
  });

  it('reserva soma as economias até o dia', () => {
    expect(reservaAte(d, hoje)).toBe(0);
    expect(reservaAte(d, '2026-12-31')).toBe(100);
  });
});
