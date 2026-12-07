import type { SupabaseClient } from '@supabase/supabase-js';
import type { Cartao, Categoria, Conta, Dados, Dia, ItemPrevisao, Lancamento, Perfil, Recorrencia, Tag } from './tipos';

export interface Linhas {
  lancamentos: Lancamento;
  recorrencias: Recorrencia;
  previsao_itens: ItemPrevisao;
  cartoes: Cartao;
  contas: Conta;
  categorias: Categoria;
  tags: Tag;
}
export type Tabela = keyof Linhas;

const CHAVE_DADOS: Record<Tabela, keyof Dados> = {
  lancamentos: 'lancamentos',
  recorrencias: 'recorrencias',
  previsao_itens: 'previsao',
  cartoes: 'cartoes',
  contas: 'contas',
  categorias: 'categorias',
  tags: 'tags',
};

/** Onde os dados moram. Toda tela fala com esta interface, nunca direto com o Supabase. */
export interface Armazem {
  modo: 'local' | 'nuvem';
  carregar(): Promise<Dados>;
  salvar<T extends Tabela>(tabela: T, linhas: Linhas[T][]): Promise<void>;
  apagar(tabela: Tabela, ids: string[]): Promise<void>;
  salvarPerfil(perfil: Perfil): Promise<void>;
  marcarCheckin(dia: Dia, marcado: boolean): Promise<void>;
  /** Apaga tudo e grava `dados` no lugar (importação). */
  substituirTudo(dados: Dados): Promise<void>;
}

export function vazio(): Dados {
  return { perfil: { nome: '', divisor_dias: 30 }, lancamentos: [], recorrencias: [], previsao: [], cartoes: [], contas: [], categorias: [], checkins: [], tags: [] };
}

/** Completa dados salvos por versões antigas (sem tags, sem contas). */
function normalizar(d: Dados): Dados {
  const conta = <T extends { conta_id?: string | null; conta_destino_id?: string | null; categoria_id?: string | null }>(x: T) => ({
    ...x,
    conta_id: x.conta_id ?? null,
    conta_destino_id: x.conta_destino_id ?? null,
    categoria_id: x.categoria_id ?? null,
  });
  return {
    ...vazio(),
    ...d,
    tags: d.tags ?? [],
    contas: d.contas ?? [],
    categorias: d.categorias ?? [],
    cartoes: (d.cartoes ?? []).map((c) => ({ ...c, conta_id: c.conta_id ?? null, limite: c.limite ?? null })),
    lancamentos: (d.lancamentos ?? []).map((l) => conta({ ...l, tag_ids: l.tag_ids ?? [] })),
    recorrencias: (d.recorrencias ?? []).map((r) => conta({ ...r, tag_ids: r.tag_ids ?? [] })),
  };
}

/* ---------- local: navegador, sem login ---------- */

const CHAVE_LOCAL = 'grana:dados:v1';

export function armazemLocal(): Armazem {
  let dados: Dados = vazio();
  try {
    const salvo = localStorage.getItem(CHAVE_LOCAL);
    if (salvo) dados = normalizar(JSON.parse(salvo));
  } catch {
    /* sem armazenamento disponível: segue só em memória */
  }
  const persistir = () => {
    try {
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify(dados));
    } catch {
      /* idem */
    }
  };
  return {
    modo: 'local',
    async carregar() {
      return structuredClone(dados);
    },
    async salvar(tabela, linhas) {
      const k = CHAVE_DADOS[tabela];
      const atual = dados[k] as { id: string }[];
      const porId = new Map(atual.map((l) => [l.id, l]));
      for (const l of linhas) porId.set(l.id, l);
      (dados[k] as unknown) = [...porId.values()];
      persistir();
    },
    async apagar(tabela, ids) {
      const k = CHAVE_DADOS[tabela];
      const fora = new Set(ids);
      (dados[k] as unknown) = (dados[k] as { id: string }[]).filter((l) => !fora.has(l.id));
      if (tabela === 'recorrencias') dados.lancamentos = dados.lancamentos.filter((l) => !l.recorrencia_id || !fora.has(l.recorrencia_id));
      if (tabela === 'categorias') {
        const sem = <T extends { categoria_id: string | null }>(x: T) => (x.categoria_id && fora.has(x.categoria_id) ? { ...x, categoria_id: null } : x);
        dados.lancamentos = dados.lancamentos.map(sem);
        dados.recorrencias = dados.recorrencias.map(sem);
      }
      if (tabela === 'tags') {
        const tira = (ids: string[]) => ids.filter((x) => !fora.has(x));
        dados.lancamentos = dados.lancamentos.map((l) => ({ ...l, tag_ids: tira(l.tag_ids) }));
        dados.recorrencias = dados.recorrencias.map((r) => ({ ...r, tag_ids: tira(r.tag_ids) }));
      }
      persistir();
    },
    async salvarPerfil(perfil) {
      dados.perfil = perfil;
      persistir();
    },
    async marcarCheckin(dia, marcado) {
      dados.checkins = marcado ? [...new Set([...dados.checkins, dia])] : dados.checkins.filter((d) => d !== dia);
      persistir();
    },
    async substituirTudo(novos) {
      dados = normalizar(structuredClone(novos));
      persistir();
    },
  };
}

/* ---------- nuvem: Supabase com login ---------- */

const CAMPOS: Record<Tabela, string> = {
  lancamentos: 'id,data,tipo,valor,descricao,cartao_id,conta_id,conta_destino_id,recorrencia_id,ocorrencia,pulado,tag_ids',
  recorrencias: 'id,tipo,descricao,valor,frequencia,inicio,ocorrencias,fim,cartao_id,conta_id,conta_destino_id,tag_ids',
  previsao_itens: 'id,descricao,valor',
  cartoes: 'id,nome,dia_fechamento,dia_vencimento,conta_id',
  contas: 'id,nome,ordem',
  categorias: 'id,nome,cor,meta,divida,ordem',
  tags: 'id,nome,cor,conta_saldo,conta_performance,conta_economizado,conta_custo_vida,conta_diario_medio',
};

/** Só os campos conhecidos (mais os opcionais que existirem), para o '*' não trazer user_id e afins. */
function escolher(linha: Record<string, unknown>, campos: string, opcionais: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of campos.split(',')) out[k] = linha[k];
  for (const k of opcionais) out[k] = linha[k] ?? null;
  return out;
}

function lerPerfil(p: Record<string, unknown> | null): Perfil {
  if (!p) return { nome: '', divisor_dias: 30 };
  const num = (v: unknown) => (v == null ? null : Number(v));
  return { nome: String(p.nome ?? ''), divisor_dias: Number(p.divisor_dias ?? 30), meta_economia: num(p.meta_economia), meta_reserva: num(p.meta_reserva) };
}

/** Ordem de gravação respeitando as chaves estrangeiras. */
export const ORDEM_GRAVACAO: Tabela[] = ['tags', 'contas', 'categorias', 'cartoes', 'previsao_itens', 'recorrencias', 'lancamentos'];

export function armazemNuvem(sb: SupabaseClient, userId: string): Armazem {
  const falhou = (erro: { message: string } | null) => {
    if (erro) throw new Error(erro.message);
  };
  const numero = <T extends { valor: number }>(l: T): T => ({ ...l, valor: Number(l.valor) });

  return {
    modo: 'nuvem',
    async carregar() {
      // Perfil, lançamentos e repetições com '*': o app segue abrindo antes de as colunas novas existirem.
      const [perfil, lanc, rec, prev, cart, chk, tags, contas, cats] = await Promise.all([
        sb.from('perfis').select('*').eq('user_id', userId).maybeSingle(),
        sb.from('lancamentos').select('*').order('data').limit(20000),
        sb.from('recorrencias').select('*').order('inicio'),
        sb.from('previsao_itens').select(CAMPOS.previsao_itens).order('criado_em'),
        sb.from('cartoes').select('*').order('nome'),
        sb.from('checkins').select('dia'),
        sb.from('tags').select(CAMPOS.tags).order('nome'),
        sb.from('contas').select(CAMPOS.contas).order('ordem'),
        sb.from('categorias').select(CAMPOS.categorias).order('ordem'),
      ]);
      for (const r of [perfil, lanc, rec, prev, cart, chk, tags, contas]) falhou(r.error);
      // Sem a tabela de categorias (migração ainda não rodada) o app abre sem elas.
      return {
        perfil: lerPerfil(perfil.data as Record<string, unknown> | null),
        lancamentos: ((lanc.data ?? []) as Record<string, unknown>[]).map((l) => numero(escolher(l, CAMPOS.lancamentos, ['categoria_id']) as unknown as Lancamento)),
        recorrencias: ((rec.data ?? []) as Record<string, unknown>[]).map((r) => numero(escolher(r, CAMPOS.recorrencias, ['categoria_id']) as unknown as Recorrencia)),
        previsao: ((prev.data ?? []) as unknown as ItemPrevisao[]).map(numero),
        // '*' para o app seguir abrindo antes de a coluna `limite` existir no banco.
        cartoes: ((cart.data ?? []) as unknown as Cartao[]).map(({ id, nome, dia_fechamento, dia_vencimento, conta_id, limite }) => ({
          id,
          nome,
          dia_fechamento,
          dia_vencimento,
          conta_id: conta_id ?? null,
          limite: limite == null ? null : Number(limite),
        })),
        checkins: ((chk.data ?? []) as { dia: string }[]).map((c) => c.dia),
        tags: (tags.data ?? []) as unknown as Tag[],
        contas: (contas.data ?? []) as unknown as Conta[],
        categorias: cats.error ? [] : ((cats.data ?? []) as unknown as Categoria[]).map((c) => ({ ...c, meta: c.meta == null ? null : Number(c.meta) })),
      };
    },
    async salvar(tabela, linhas) {
      if (linhas.length === 0) return;
      // Colunas novas vazias não são enviadas: grava igual antes e depois das migrações que as criam.
      const tirar = (l: object) => {
        const o = { ...l } as Record<string, unknown>;
        if (tabela === 'cartoes' && o.limite == null) delete o.limite;
        if ((tabela === 'lancamentos' || tabela === 'recorrencias') && o.categoria_id == null) delete o.categoria_id;
        return o;
      };
      const { error } = await sb.from(tabela).upsert(linhas.map((l) => ({ ...tirar(l), user_id: userId })));
      falhou(error);
    },
    async apagar(tabela, ids) {
      if (ids.length === 0) return;
      const { error } = await sb.from(tabela).delete().in('id', ids);
      falhou(error);
    },
    async salvarPerfil(perfil) {
      const p: Record<string, unknown> = { user_id: userId, ...perfil };
      for (const k of ['meta_economia', 'meta_reserva']) if (p[k] == null) delete p[k];
      const { error } = await sb.from('perfis').upsert(p);
      falhou(error);
    },
    async marcarCheckin(dia, marcado) {
      const { error } = marcado
        ? await sb.from('checkins').upsert({ user_id: userId, dia })
        : await sb.from('checkins').delete().eq('dia', dia);
      falhou(error);
    },
    async substituirTudo(novos) {
      for (const t of [...ORDEM_GRAVACAO].reverse()) {
        const { error } = await sb.from(t).delete().eq('user_id', userId);
        falhou(error);
      }
      falhou((await sb.from('checkins').delete().eq('user_id', userId)).error);
      for (const t of ORDEM_GRAVACAO) await this.salvar(t, novos[CHAVE_DADOS[t]] as Linhas[typeof t][]);
      if (novos.checkins.length) falhou((await sb.from('checkins').insert(novos.checkins.map((dia) => ({ user_id: userId, dia })))).error);
      await this.salvarPerfil(novos.perfil);
    },
  };
}
