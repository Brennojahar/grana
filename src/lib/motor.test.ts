import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { somarMeses } from './datas';
import { lerValor } from './formato';
import { paraDados } from './importar';
import { creditoCartoes, horizonte, movimentos, previsaoDiaria, resumoDiario, saldoEm, totaisAno, totaisMes, totaisPorTag } from './motor';
import type { Dados } from './tipos';

let n = 0;
const id = () => `id${++n}`;

function base(): Dados {
  return { perfil: { nome: '', divisor_dias: 30 }, lancamentos: [], recorrencias: [], previsao: [], cartoes: [], contas: [], categorias: [], checkins: [], tags: [] };
}

describe('datas', () => {
  it('mensal no dia 30 cai no último dia de fevereiro', () => {
    expect(somarMeses('2026-06-30', 8, 30)).toBe('2027-02-28');
    expect(somarMeses('2026-06-30', 20, 30)).toBe('2028-02-29');
    expect(somarMeses('2026-06-30', 9, 30)).toBe('2027-03-30');
  });
});

describe('motor', () => {
  it('saldo acumula e a previsão só entra em dias futuros sem diário', () => {
    const d = base();
    d.previsao = [{ id: id(), descricao: 'comida', valor: 300 }];
    d.lancamentos = [
      { id: id(), data: '2026-01-01', tipo: 'entrada', valor: 1000, descricao: 'x', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [] },
      { id: id(), data: '2026-01-03', tipo: 'diario', valor: 25, descricao: 'pão', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [] },
    ];
    const r = resumoDiario(d, '2026-01-01', '2026-01-04', '2026-01-01');
    expect(r.map((x) => x.saldo)).toEqual([1000, 990, 965, 955]);
    expect(r.map((x) => x.diarioPrevisto)).toEqual([false, true, false, true]);
  });

  it('ocorrência substituída e ocorrência pulada', () => {
    const d = base();
    const rec = { id: 'r', tipo: 'saida' as const, descricao: 'aluguel', valor: 100, frequencia: 'mensal' as const, inicio: '2026-01-10', ocorrencias: null, fim: null, cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, tag_ids: [] };
    d.recorrencias = [rec];
    d.lancamentos = [
      { id: 'a', data: '2026-02-12', tipo: 'saida', valor: 150, descricao: 'aluguel', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: 'r', ocorrencia: '2026-02-10', pulado: false, tag_ids: [] },
      { id: 'b', data: '2026-03-10', tipo: 'saida', valor: 100, descricao: 'aluguel', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: 'r', ocorrencia: '2026-03-10', pulado: true, tag_ids: [] },
    ];
    const m = movimentos(d, '2026-01-01', '2026-04-30');
    expect(m.map((x) => [x.data, x.valor, x.posicao])).toEqual([
      ['2026-01-10', 100, 1],
      ['2026-02-12', 150, 2],
      ['2026-04-10', 100, 4],
    ]);
  });

  it('performance desconta economias; sobra não', () => {
    const d = base();
    const l = (data: string, tipo: 'entrada' | 'saida' | 'economia' | 'cartao', valor: number) => ({
      id: id(), data, tipo, valor, descricao: '', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false,
      tag_ids: [],
    });
    d.lancamentos = [l('2026-03-01', 'entrada', 1000), l('2026-03-02', 'saida', 300), l('2026-03-03', 'economia', 200), l('2026-03-04', 'cartao', 100)];
    const t = totaisMes(d, '2026-03-01', '2026-03-31');
    expect(t.custoDeVida).toBe(400);
    expect(t.sobra).toBe(600);
    expect(t.performance).toBe(400);
    expect(t.economizado).toBeCloseTo(0.2);
  });

  it('tag fora do saldo e fora do custo de vida', () => {
    const d = base();
    const viagem = { id: 'viagem', nome: 'viagem', cor: 'azul' as const, conta_saldo: false, conta_performance: true, conta_economizado: true, conta_custo_vida: false, conta_diario_medio: true };
    d.tags = [viagem];
    const l = (data: string, tipo: 'entrada' | 'saida', valor: number, tag_ids: string[] = []) => ({
      id: id(), data, tipo, valor, descricao: '', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids,
    });
    d.lancamentos = [l('2026-05-01', 'entrada', 1000), l('2026-05-02', 'saida', 300, ['viagem']), l('2026-05-03', 'saida', 100)];
    const r = resumoDiario(d, '2026-05-01', '2026-05-03', '2026-05-31');
    expect(r.map((x) => x.saidas)).toEqual([0, 300, 100]); // a coluna mostra tudo
    expect(r.map((x) => x.saldo)).toEqual([1000, 1000, 900]); // o saldo pula a viagem
    const t = totaisMes(d, '2026-05-01', '2026-05-31');
    expect(t.saidas).toBe(400);
    expect(t.custoDeVida).toBe(100);
    expect(t.performance).toBe(600); // performance continua contando a viagem
    const porTag = totaisPorTag(d, '2026-05-01', '2026-05-31').get('viagem')!;
    expect(porTag.gastos).toBe(300);
    expect(porTag.movimentos).toHaveLength(1);
  });

  it('contas: saldo por conta, cartão sai da conta que paga a fatura, transferência não muda o total', () => {
    const d = base();
    d.contas = [
      { id: 'vr', nome: 'VR', ordem: 1 },
      { id: 'nu', nome: 'Nubank', ordem: 0 },
    ];
    d.cartoes = [{ id: 'c', nome: 'cartão', dia_fechamento: 1, dia_vencimento: 2, conta_id: 'vr', limite: null }];
    d.previsao = [{ id: id(), descricao: 'comida', valor: 300 }];
    const l = (data: string, tipo: 'entrada' | 'diario' | 'cartao' | 'transferencia', valor: number, conta_id: string | null, extra: object = {}) => ({
      id: id(), data, tipo, valor, descricao: '', cartao_id: null, categoria_id: null, conta_id, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [], ...extra,
    });
    d.lancamentos = [
      l('2026-01-01', 'entrada', 1000, null), // sem conta: principal (Nubank)
      l('2026-01-01', 'entrada', 500, 'vr'),
      l('2026-01-02', 'diario', 40, 'vr'),
      l('2025-12-20', 'cartao', 100, null, { cartao_id: 'c' }), // cartão pago pelo VR, sai no vencimento (02/01)
      l('2026-01-03', 'transferencia', 200, 'nu', { conta_destino_id: 'vr' }),
      l('2026-01-03', 'diario', 0, 'sumiu'), // conta apagada cai na principal
    ];
    const r = resumoDiario(d, '2026-01-01', '2026-01-04', '2026-01-03');
    expect(r.map((x) => x.saldo)).toEqual([1500, 1360, 1360, 1350]);
    expect(r.map((x) => x.porConta)).toEqual([
      { nu: 1000, vr: 500 },
      { nu: 1000, vr: 360 },
      { nu: 800, vr: 560 },
      { nu: 790, vr: 560 }, // a previsão diária sai da principal
    ]);
    expect(r[2].entradas + r[2].saidas + r[2].diarios + r[2].cartao).toBe(0); // transferência fora das colunas
    const t = totaisMes(d, '2026-01-01', '2026-01-03');
    expect(t.entradas).toBe(1500);
    expect(t.custoDeVida).toBe(140);
  });

  it('compra no cartão sai no vencimento da fatura e toma o limite até lá', () => {
    const d = base();
    d.cartoes = [
      { id: 'nu', nome: 'Nubank', dia_fechamento: 4, dia_vencimento: 11, conta_id: null, limite: 1000 },
      { id: 'vira', nome: 'vira o mês', dia_fechamento: 25, dia_vencimento: 5, conta_id: null, limite: null },
    ];
    const c = (data: string, valor: number, cartao_id: string) => ({
      id: id(), data, tipo: 'cartao' as const, valor, descricao: '', cartao_id, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [],
    });
    d.lancamentos = [
      { ...c('2026-12-01', 1000, 'nu'), tipo: 'entrada' as const, cartao_id: null },
      c('2026-12-03', 50, 'nu'), // antes do fechamento: vence 11/12
      c('2026-12-04', 100, 'nu'), // no dia do fechamento: já vai para 11/01
      c('2026-12-24', 30, 'vira'), // fecha 25/12, vence 05/01
      c('2026-12-25', 20, 'vira'), // fecha 25/01, vence 05/02
    ];
    const datas = (de: string, ate: string) => movimentos(d, de, ate).filter((m) => m.tipo === 'cartao').map((m) => [m.compra, m.data, m.valor]);
    expect(datas('2026-12-01', '2027-02-28')).toEqual([
      ['2026-12-03', '2026-12-11', 50],
      ['2026-12-24', '2027-01-05', 30],
      ['2026-12-04', '2027-01-11', 100],
      ['2026-12-25', '2027-02-05', 20],
    ]);
    expect(datas('2027-01-01', '2027-01-31').length).toBe(2); // compras de dezembro aparecem em janeiro
    expect(saldoEm(d, '2026-12-10', '2026-12-01')).toBe(1000);
    expect(saldoEm(d, '2026-12-11', '2026-12-01')).toBe(950);
    const k = creditoCartoes(d, '2026-12-05').get('nu')!;
    expect(k).toEqual({ limite: 1000, usado: 150, disponivel: 850, faturas: [{ vencimento: '2026-12-11', valor: 50 }, { vencimento: '2027-01-11', valor: 100 }] });
    expect(creditoCartoes(d, '2026-12-11').get('nu')!.disponivel).toBe(900); // a fatura de 11/12 venceu e liberou o limite
    expect(creditoCartoes(d, '2026-12-11').get('vira')!.disponivel).toBeNull();
  });

  it('sem contas cadastradas, porConta fica vazio', () => {
    const d = base();
    d.lancamentos = [{ id: id(), data: '2026-01-01', tipo: 'entrada', valor: 10, descricao: '', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, recorrencia_id: null, ocorrencia: null, pulado: false, tag_ids: [] }];
    expect(resumoDiario(d, '2026-01-01', '2026-01-01', '2026-01-01')[0].porConta).toEqual({});
  });

  it('série com fim para no dia do fim', () => {
    const d = base();
    d.recorrencias = [{ id: 'r', tipo: 'entrada', descricao: 'x', valor: 1, frequencia: 'semanal', inicio: '2026-01-01', ocorrencias: null, fim: '2026-01-20', cartao_id: null, categoria_id: null, conta_id: null, conta_destino_id: null, tag_ids: [] }];
    expect(movimentos(d, '2026-01-01', '2026-12-31').map((x) => x.data)).toEqual(['2026-01-01', '2026-01-08', '2026-01-15']);
  });
});

/**
 * Conferência com os dados reais exportados. O arquivo e os valores esperados ficam em
 * dados-privados/ (fora do git): nenhum número pessoal entra no repositório.
 */
const caminho = new URL('../../dados-privados/meus-dados.json', import.meta.url);
// O corpo do describe roda na coleta mesmo quando é pulado, então a leitura precisa tolerar a ausência (CI).
const arq = fs.existsSync(caminho) ? JSON.parse(fs.readFileSync(caminho, 'utf8')) : null;
describe.skipIf(!arq)('dados exportados', () => {
  const dados = arq ? paraDados(arq, '', id) : base();
  const conf = arq?.conferencia;
  const hoje = conf?.hoje as string;

  it('previsão diária', () => {
    expect(previsaoDiaria(dados)).toBe(conf.previsao_diaria);
  });

  it('saldos batem com o app de origem', () => {
    // O app de origem tira a compra no cartão no dia da compra. Sem cartões cadastrados o grana faz o mesmo,
    // então a conferência roda sem eles; com cartão, a compra passa para o vencimento da fatura (teste acima).
    const comoOrigem = { ...dados, cartoes: [] };
    for (const [d, esperado] of Object.entries(conf.saldos_esperados as Record<string, number>)) {
      expect(resumoDiario(comoOrigem, d, d, hoje)[0].saldo, d).toBeCloseTo(esperado, 2);
    }
  });

  it('totais de um mês', () => {
    const esperado = conf.totais_mes as Record<string, number> & { mes: string };
    const t = totaisMes(dados, esperado.mes, hoje);
    for (const k of ['entradas', 'custoDeVida', 'custoDeVidaPrevisto', 'sobra', 'sobraPrevista', 'diasDecorridos'] as const) {
      expect(t[k], k).toBeCloseTo(esperado[k], 2);
    }
  });

  it('totais do ano', () => {
    const esperado = conf.totais_ano as Record<string, number> & { ano: number };
    const ano = totaisAno(dados, esperado.ano, hoje);
    for (const k of ['entradas', 'custoDeVida', 'custoDeVidaPrevisto', 'sobra'] as const) {
      expect(ano.reduce((s, m) => s + m[k], 0), k).toBeCloseTo(esperado[k], 2);
    }
  });

  it('horizonte de 12 meses', () => {
    const h = horizonte(dados, hoje, 12);
    expect(h.dias[0].dia).toBe(hoje);
    expect(h.final?.dia).toBe(conf.horizonte_final);
    expect(h.primeiroNegativo).toBeNull();
  });
});

describe('lerValor', () => {
  it('aceita formatos comuns e recusa casas demais', () => {
    expect(lerValor('1.234,56')).toBe(1234.56);
    expect(lerValor('R$ 12,3')).toBe(12.3);
    expect(lerValor('1234.5')).toBe(1234.5);
    expect(lerValor('500')).toBe(500);
    expect(lerValor('440,00500')).toBeNaN();
    expect(lerValor('')).toBeNaN();
  });
});
