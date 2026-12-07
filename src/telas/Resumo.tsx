import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { mesCurto } from '../componentes/BarraTitulo';
import { useFolhas } from '../componentes/Folhas';
import { IconeCartao, IconeCategoria, IconeChevronBaixo, IconeChevronDir, IconeChevronEsq, IconeConta, IconeHoje, PrevisaoIcone } from '../componentes/Icones';
import { diaCurto, fimDoMes, inicioDoMes, partes, rotuloDia, somarMeses } from '../lib/datas';
import { useGrana } from '../lib/estado';
import { moeda } from '../lib/formato';
import { contasOrdenadas, creditoCartoes, primeiroDia, resumoDiario } from '../lib/motor';
import { dividas, fimDoAno, gastosPorCategoria, inicioDoAno, mesesDoAno, numerosPeriodo, reservaAte, type Modo } from '../lib/resumo';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pct1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const pct = (v: number) => `${pct1.format(v * 100)}%`;

type Visao = 'mes' | 'ano';
type Cor = 'ok' | 'alerta' | 'ruim';

/** Aba "resumo": indicadores, contas, cartões, gastos por categoria, dívidas e metas do mês ou do ano. */
export function Resumo() {
  const { dados, hoje } = useGrana();
  const [visao, setVisao] = useState<Visao>('mes');
  const [modo, setModo] = useState<Modo>('previsto');
  const [mes, setMes] = useState(() => inicioDoMes(hoje));
  const [ano, setAno] = useState(() => partes(hoje)[0]);

  const de = visao === 'mes' ? mes : inicioDoAno(ano);
  const ate = visao === 'mes' ? fimDoMes(mes) : fimDoAno(ano);
  const deAnt = visao === 'mes' ? somarMeses(mes, -1) : inicioDoAno(ano - 1);
  const ateAnt = visao === 'mes' ? fimDoMes(somarMeses(mes, -1)) : fimDoAno(ano - 1);
  // No ano, a meta mensal vale só para os meses desde o primeiro lançamento (antes disso não há dados).
  const inicioDados = primeiroDia(dados);
  const meses = visao === 'mes' ? 1 : inicioDados && partes(inicioDados)[0] === ano ? 12 - partes(inicioDados)[1] : inicioDados && partes(inicioDados)[0] > ano ? 0 : 12;
  const n = useMemo(() => numerosPeriodo(dados, de, ate, hoje, modo), [dados, de, ate, hoje, modo]);
  const cats = useMemo(() => gastosPorCategoria(dados, de, ate, hoje, meses, deAnt, ateAnt), [dados, de, ate, hoje, meses, deAnt, ateAnt]);
  const anoMeses = useMemo(() => (visao === 'ano' ? mesesDoAno(dados, ano, hoje, modo) : []), [dados, ano, hoje, modo, visao]);

  const passado = ate < hoje;
  const futuro = de > hoje;
  const sub = passado ? (visao === 'mes' ? 'mês fechado' : 'ano fechado') : futuro ? 'tudo previsto' : modo === 'real' ? `até hoje, ${diaCurto(hoje)}` : visao === 'mes' ? 'previsto até o fim do mês' : 'previsto até dezembro';

  const anterior = () => (visao === 'mes' ? setMes(somarMeses(mes, -1)) : setAno(ano - 1));
  const proximo = () => (visao === 'mes' ? setMes(somarMeses(mes, 1)) : setAno(ano + 1));
  const irHoje = () => {
    setMes(inicioDoMes(hoje));
    setAno(partes(hoje)[0]);
  };

  return (
    <>
      <header className="barra-titulo barra-mes">
        <button className="icone-botao" onClick={irHoje} aria-label="Ir pra hoje">
          <IconeHoje dia={partes(hoje)[2]} />
        </button>
        <div className="seletor">
          <button className="seta" onClick={anterior} aria-label={visao === 'mes' ? 'Mês anterior' : 'Ano anterior'}>
            <IconeChevronEsq />
          </button>
          <span className="mes-atual">{visao === 'mes' ? mesCurto(mes) : ano}</span>
          <button className="seta" onClick={proximo} aria-label={visao === 'mes' ? 'Próximo mês' : 'Próximo ano'}>
            <IconeChevronDir />
          </button>
        </div>
        <span />
      </header>

      <div className="pagina estreita resumo">
        <div className="rs-chaves">
          <Chave
            opcoes={[
              ['mes', 'mês'],
              ['ano', 'ano'],
            ]}
            valor={visao}
            mudar={(v) => setVisao(v as Visao)}
            rotulo="Período"
          />
          <Chave
            opcoes={[
              ['real', 'até hoje'],
              ['previsto', 'previsto'],
            ]}
            valor={modo}
            mudar={(v) => setModo(v as Modo)}
            rotulo="Até hoje ou previsto"
          />
        </div>

        <div className="rotulo rs-rotulo">
          <span>{visao === 'mes' ? 'como o mês está' : 'como o ano está'}</span>
          <small>{sub}</small>
        </div>
        <Indicadores n={n} metaEconomia={dados.perfil.meta_economia ?? 10} />

        {visao === 'ano' && <GraficoAno meses={anoMeses} onAbrir={(m) => (setMes(m), setVisao('mes'))} />}

        {visao === 'mes' && <Contas mes={mes} />}
        {visao === 'mes' && <Cartoes />}

        <div className="rotulo rs-rotulo">
          <span>gastos por categoria</span>
          <small>{dados.categorias.length ? 'toque para ver os itens' : ''}</small>
        </div>
        {dados.categorias.length === 0 ? (
          <p className="meta">
            Ainda não há categorias. <Link to="/menu/categorias">Criar em menu › categorias e metas</Link>.
          </p>
        ) : (
          <Categorias cats={cats} modo={modo} previsaoDiario={n.previsaoDiario} visao={visao} />
        )}

        <Dividas />
        <Metas economizado={n.economizado} cats={cats} modo={modo} />
      </div>
    </>
  );
}

function Chave({ opcoes, valor, mudar, rotulo }: { opcoes: [string, string][]; valor: string; mudar(v: string): void; rotulo: string }) {
  return (
    <div className="rs-chave" role="group" aria-label={rotulo}>
      {opcoes.map(([v, t]) => (
        <button key={v} aria-pressed={v === valor} onClick={() => mudar(v)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/* ---------- indicadores ---------- */

function Indicadores({ n, metaEconomia }: { n: ReturnType<typeof numerosPeriodo>; metaEconomia: number }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const meta = metaEconomia / 100;
  const cards: { id: string; titulo: string; valor: string; sub: string; selo: [Cor, string]; cor: string; largura: number; marca?: number; neg?: boolean; explica: ReactNode }[] = [
    {
      id: 'sobra',
      titulo: 'sobra',
      valor: moeda(n.sobra),
      sub: 'entradas − gastos − economias',
      selo: n.sobra >= 0 ? ['ok', 'sobrou'] : ['ruim', 'faltou'],
      cor: n.sobra >= 0 ? 'var(--entrada)' : 'var(--saida)',
      largura: n.entradas ? Math.min(100, (Math.abs(n.sobra) / n.entradas) * 100) : 0,
      neg: n.sobra < 0,
      explica: (
        <>
          Quanto sobra livre depois de tudo. Entraram <b>{moeda(n.entradas)}</b>, saíram <b>{moeda(n.gastos)}</b> em gastos e <b>{moeda(n.economias)}</b> foram guardados.
        </>
      ),
    },
    {
      id: 'eco',
      titulo: 'economizado',
      valor: pct(n.economizado),
      sub: `${moeda(n.economias)} guardados`,
      selo: n.economizado >= meta ? ['ok', `≥ ${pct1.format(metaEconomia)}% ✓`] : n.economizado >= 0.05 ? ['alerta', `< ${pct1.format(metaEconomia)}%`] : ['ruim', 'abaixo de 5%'],
      cor: 'var(--economia)',
      largura: Math.min(100, n.economizado * 400),
      marca: Math.min(100, meta * 400),
      explica: (
        <>
          Economias ÷ entradas. A referência mais usada: <b>acima de 10%</b> é bom, <b>abaixo de 5%</b> pede revisão. A risca no medidor é a sua meta ({pct1.format(metaEconomia)}%).
        </>
      ),
    },
    {
      id: 'gastos',
      titulo: 'gastos',
      valor: pct(n.gastosDaRenda),
      sub: `${moeda(n.gastos)} de ${moeda(n.entradas)}`,
      selo: n.gastosDaRenda <= 0.8 ? ['ok', '≤ 80%'] : n.gastosDaRenda <= 0.95 ? ['alerta', '> 80%'] : ['ruim', '> 95%'],
      cor: 'var(--saida)',
      largura: Math.min(100, n.gastosDaRenda * 100),
      marca: 80,
      explica: (
        <>
          Gastos ÷ entradas (saídas + diários + cartão{n.previsaoDiario ? <> + {moeda(n.previsaoDiario)} de previsão de diário</> : null}). Mostra quanto da renda o período consome.
        </>
      ),
    },
    {
      id: 'parcelas',
      titulo: 'parcelas',
      valor: pct(n.parcelasDaRenda),
      sub: `${moeda(n.parcelas)} de ${moeda(n.rendaFixa)} fixos`,
      selo: n.parcelasDaRenda <= 0.3 ? ['ok', '≤ 30%'] : ['alerta', '> 30%'],
      cor: 'var(--cartao)',
      largura: Math.min(100, n.parcelasDaRenda * 200),
      marca: 60,
      explica: (
        <>
          Parcelas que se repetem em categorias de dívida ÷ entradas que se repetem (salário, vales). Bancos tratam <b>acima de 30%</b> como alerta. Pagamento único (quitação, acordo) não entra aqui.
        </>
      ),
    },
  ];
  return (
    <div className="rs-kpis">
      {cards.map((c) => (
        <FragmentoKpi key={c.id} c={c} aberto={aberto === c.id} alternar={() => setAberto(aberto === c.id ? null : c.id)} />
      ))}
    </div>
  );
}

function FragmentoKpi({ c, aberto, alternar }: { c: { titulo: string; valor: string; sub: string; selo: [Cor, string]; cor: string; largura: number; marca?: number; neg?: boolean; explica: ReactNode }; aberto: boolean; alternar(): void }) {
  return (
    <>
      <button className="rs-kpi" aria-expanded={aberto} onClick={alternar}>
        <span className="rs-kpi-cab">
          <span className="t">{c.titulo}</span>
          <span className={`rs-selo ${c.selo[0]}`}>{c.selo[1]}</span>
        </span>
        <span className={`v${c.neg ? ' neg' : ''}`}>{c.valor}</span>
        <span className="s">{c.sub}</span>
        <span className="rs-medidor">
          <i style={{ width: `${c.largura}%`, background: c.cor }} />
          {c.marca != null && <b style={{ left: `${c.marca}%` }} />}
        </span>
      </button>
      {aberto && <div className="rs-explica">{c.explica}</div>}
    </>
  );
}

/* ---------- contas e cartões ---------- */

function Contas({ mes }: { mes: string }) {
  const { dados, hoje } = useGrana();
  const contas = contasOrdenadas(dados);
  if (contas.length === 0) return null;
  const fim = fimDoMes(mes);
  const ref = mes <= hoje && hoje <= fim ? hoje : fim < hoje ? fim : mes;
  const agora = resumoDiario(dados, ref, ref, hoje)[0];
  const final = resumoDiario(dados, fim, fim, hoje)[0];
  const rotuloAgora = ref === hoje ? 'hoje' : `em ${diaCurto(ref)}`;
  return (
    <>
      <div className="rotulo rs-rotulo">
        <span>contas</span>
        <small>
          {rotuloAgora} · fim do mês
        </small>
      </div>
      <div className="caixa">
        {contas.map((c, i) => {
          const v = agora?.porConta[c.id] ?? 0;
          const f = final?.porConta[c.id] ?? 0;
          return (
            <div className="linha-caixa" key={c.id}>
              <IconeConta />
              <span className="desc">
                <span className="forte">{c.nome}</span>
                {i === 0 && <small>principal</small>}
              </span>
              <span className="rs-valor">
                <b className={v < -0.004 ? 'neg' : undefined}>{moeda(v)}</b>
                <small className={f < -0.004 ? 'neg' : undefined}>fim do mês {moeda(f)}</small>
              </span>
            </div>
          );
        })}
        <div className="linha-caixa rs-total">
          <span className="desc">
            <span className="forte">total</span>
          </span>
          <span className="rs-valor">
            <b className={(agora?.saldo ?? 0) < -0.004 ? 'neg' : undefined}>{moeda(agora?.saldo ?? 0)}</b>
            <small className={(final?.saldo ?? 0) < -0.004 ? 'neg' : undefined}>fim do mês {moeda(final?.saldo ?? 0)}</small>
          </span>
        </div>
      </div>
    </>
  );
}

function Cartoes() {
  const { dados, hoje } = useGrana();
  const [aberto, setAberto] = useState<string | null>(null);
  if (dados.cartoes.length === 0) return null;
  const credito = creditoCartoes(dados, hoje);
  return (
    <>
      <div className="rotulo rs-rotulo">
        <span>cartões</span>
        <small>limite hoje</small>
      </div>
      <div className="caixa">
        {dados.cartoes.map((c) => {
          const k = credito.get(c.id)!;
          const uso = k.limite ? Math.min(100, (k.usado / k.limite) * 100) : 0;
          const abre = aberto === c.id;
          return (
            <div key={c.id}>
              <button className="linha-caixa" aria-expanded={abre} onClick={() => setAberto(abre ? null : c.id)}>
                <IconeCartao />
                <span className="desc">
                  <span className="forte">{c.nome}</span>
                  <small>
                    fecha dia {c.dia_fechamento} · {k.limite != null ? `limite ${moeda(k.limite)}` : 'sem limite cadastrado'}
                  </small>
                  {k.limite != null && (
                    <span className="rs-barra-fina">
                      <i style={{ width: `${uso}%`, background: uso > 80 ? 'var(--alerta)' : 'var(--cartao)' }} />
                    </span>
                  )}
                </span>
                <span className="rs-valor">
                  <b className={k.disponivel != null && k.disponivel < -0.004 ? 'neg' : undefined}>{moeda(k.disponivel ?? k.usado)}</b>
                  <small>{k.disponivel != null ? 'disponível' : 'usado'}</small>
                </span>
                <span className={`rs-chev${abre ? ' aberto' : ''}`}>
                  <IconeChevronBaixo />
                </span>
              </button>
              {abre && (
                <div className="rs-detalhe">
                  {k.faturas.length === 0 && <div>nenhuma fatura em aberto</div>}
                  {k.faturas.map((f) => (
                    <div key={f.vencimento}>
                      <span>fatura de {rotuloDia(f.vencimento)}</span>
                      <span>{moeda(f.valor)}</span>
                    </div>
                  ))}
                  <div>
                    <span>usado</span>
                    <span>
                      {moeda(k.usado)}
                      {k.limite ? ` (${pct(k.usado / k.limite)})` : ''}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------- categorias ---------- */

function Categorias({ cats, modo, previsaoDiario, visao }: { cats: ReturnType<typeof gastosPorCategoria>; modo: Modo; previsaoDiario: number; visao: Visao }) {
  const { editarMov } = useFolhas();
  const { hoje } = useGrana();
  const [aberta, setAberta] = useState<string | null>(null);
  const prev = modo === 'previsto';
  const valor = (c: (typeof cats)[number]) => (prev ? c.previsto : c.ate_hoje);
  const total = cats.reduce((s, c) => s + valor(c), 0) + (prev ? previsaoDiario : 0);
  const max = Math.max(1, ...cats.map((c) => Math.max(valor(c), c.meta ?? 0)), prev ? previsaoDiario : 0);
  const quando = visao === 'mes' ? 'o mês passado' : 'o ano passado';
  return (
    <div className="rs-cats">
      {cats.map((c) => {
        const k = c.categoria?.id ?? 'sem';
        const cor = c.categoria?.cor ?? 'var(--apagado)';
        const v = valor(c);
        const passou = c.meta != null && v > c.meta + 0.004;
        const diff = c.anterior > 0 ? (c.previsto - c.anterior) / c.anterior : null;
        const abre = aberta === k;
        return (
          <div key={k}>
            <button className="rs-cat" aria-expanded={abre} onClick={() => setAberta(abre ? null : k)}>
              <span className="nome">
                <IconeCategoria cor={c.categoria?.cor} tamanho={16} />
                {c.categoria?.nome ?? 'sem categoria'}
              </span>
              <span className="valor">
                {moeda(v)} <small>{total > 0 ? pct(v / total) : ''}</small>
              </span>
              <span className="barra">
                {prev && <i className="prev" style={{ width: `${(c.previsto / max) * 100}%`, backgroundColor: cor }} />}
                <i style={{ width: `${(c.ate_hoje / max) * 100}%`, background: cor }} />
                {c.meta != null && <b style={{ left: `${(c.meta / max) * 100}%` }} />}
              </span>
              <span className="info">
                <span className={passou ? 'sobe' : undefined}>{c.meta == null ? 'sem meta' : passou ? `passou ${moeda(v - c.meta)} da meta` : `meta ${moeda(c.meta)}`}</span>
                <span>
                  {diff == null ? '' : Math.abs(diff) < 0.005 ? `igual ${quando}` : diff > 0 ? <><span className="sobe">▲ {pct(diff)}</span> vs {quando.replace('o ', '')}</> : <><span className="desce">▼ {pct(-diff)}</span> vs {quando.replace('o ', '')}</>}
                </span>
              </span>
            </button>
            {abre && (
              <div className="rs-detalhe rs-itens">
                {c.itens.length === 0 && <div>nada nesta categoria</div>}
                {c.itens.map((m) => (
                  <button key={m.chave} onClick={() => editarMov(m)}>
                    <span>
                      {m.descricao || 'sem descrição'} <small>· {diaCurto(m.compra ?? m.data)}{(m.compra ?? m.data) > hoje ? ' previsto' : m.compra ? ` · fatura ${diaCurto(m.data)}` : ''}</small>
                    </span>
                    <span>{moeda(m.valor)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {prev && previsaoDiario > 0 && (
        <div className="rs-cat estatico">
          <span className="nome">
            <PrevisaoIcone tamanho={16} />
            previsão de diário
          </span>
          <span className="valor">
            {moeda(previsaoDiario)} <small>{total > 0 ? pct(previsaoDiario / total) : ''}</small>
          </span>
          <span className="barra">
            <i className="prev" style={{ width: `${(previsaoDiario / max) * 100}%`, backgroundColor: 'var(--diario)' }} />
          </span>
          <span className="info">
            <span>dias que ainda não chegaram, sem categoria</span>
          </span>
        </div>
      )}
      <div className="linha-caixa rs-total-cat">
        <span className="desc">
          <span className="forte">total em gastos</span>
          <small>pelo dia da compra; sem dívidas e economias (elas têm seção própria)</small>
        </span>
        <span className="rs-valor">
          <b>{moeda(total)}</b>
        </span>
      </div>
      <div className="rs-legenda">
        <span>
          <i style={{ background: 'var(--laranja)' }} />
          já gasto
        </span>
        {prev && (
          <span>
            <i className="listrado" />
            previsto
          </span>
        )}
        <span>
          <i style={{ background: 'var(--texto)', width: 2 }} />
          meta
        </span>
      </div>
    </div>
  );
}

/* ---------- dívidas ---------- */

function Dividas() {
  const { dados, hoje } = useGrana();
  const [aberta, setAberta] = useState<string | null>(null);
  const lista = useMemo(() => dividas(dados, hoje), [dados, hoje]);
  const temCategoria = dados.categorias.some((c) => c.divida);
  const falta = lista.reduce((s, d) => s + (d.totalFalta ?? 0), 0);
  const maxFaltam = Math.max(1, ...lista.map((d) => (d.unica ? 0 : (d.faltam ?? 0))));
  return (
    <>
      <div className="rotulo rs-rotulo">
        <span>dívidas</span>
        <small>{lista.length ? `faltam ${moeda(falta)}` : ''}</small>
      </div>
      {!temCategoria ? (
        <p className="meta">
          Marque uma categoria como dívida em <Link to="/menu/categorias">menu › categorias e metas</Link> para ver aqui o que falta pagar.
        </p>
      ) : lista.length === 0 ? (
        <p className="meta">Nada de dívida para pagar depois de hoje.</p>
      ) : (
        <div className="caixa">
          {lista.map((d) => {
            const abre = aberta === d.chave;
            return (
              <div key={d.chave}>
                <button className="linha-caixa" aria-expanded={abre} onClick={() => setAberta(abre ? null : d.chave)}>
                  <span className="rs-bola">{d.unica ? '1x' : (d.faltam ?? '∞')}</span>
                  <span className="desc">
                    <span className="forte">{d.descricao}</span>
                    <small>{d.unica ? `pagamento único · ${diaCurto(d.proxima)}` : d.faltam == null ? `${moeda(d.parcela)} por mês, sem fim marcado` : `faltam ${d.faltam} · última em ${mesCurto(d.ultima!)}`}</small>
                    {!d.unica && d.faltam != null && (
                      <span className="rs-barra-fina">
                        <i style={{ width: `${(d.faltam / maxFaltam) * 100}%`, background: 'var(--saida)', opacity: 0.75 }} />
                      </span>
                    )}
                  </span>
                  <span className="rs-valor">
                    <b>{moeda(d.totalFalta ?? d.parcela)}</b>
                    <small>{d.unica ? 'a pagar' : d.totalFalta != null ? 'falta' : 'por mês'}</small>
                  </span>
                  <span className={`rs-chev${abre ? ' aberto' : ''}`}>
                    <IconeChevronBaixo />
                  </span>
                </button>
                {abre && (
                  <div className="rs-detalhe">
                    <div>
                      <span>{d.unica ? 'valor' : 'parcela'}</span>
                      <span>{moeda(d.parcela)}</span>
                    </div>
                    <div>
                      <span>próxima</span>
                      <span>{rotuloDia(d.proxima)}</span>
                    </div>
                    {d.ultima && !d.unica && (
                      <div>
                        <span>última</span>
                        <span>{rotuloDia(d.ultima)} de {partes(d.ultima)[0]}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- metas ---------- */

function Metas({ economizado, cats, modo }: { economizado: number; cats: ReturnType<typeof gastosPorCategoria>; modo: Modo }) {
  const { dados, hoje } = useGrana();
  const metaEco = dados.perfil.meta_economia;
  const metaRes = dados.perfil.meta_reserva;
  const reserva = useMemo(() => reservaAte(dados, hoje), [dados, hoje]);
  const comMeta = cats.filter((c) => c.meta != null && c.categoria);
  const linhas: { titulo: string; sub: string; p: number; cor: string; estado: 'ok' | 'ruim' | 'andando' }[] = [];
  if (metaEco != null) {
    const ok = economizado * 100 >= metaEco;
    linhas.push({ titulo: `guardar ${pct1.format(metaEco)}% do que entra`, sub: `neste período: ${pct(economizado)}`, p: Math.min(100, (economizado * 100 * 100) / (metaEco || 1)), cor: 'var(--economia)', estado: ok ? 'ok' : 'andando' });
  }
  if (metaRes != null && metaRes > 0) {
    linhas.push({ titulo: `reserva de emergência: ${moeda(metaRes)}`, sub: `${moeda(reserva)} guardados até hoje (${pct(reserva / metaRes)})`, p: Math.min(100, (reserva / metaRes) * 100), cor: 'var(--economia)', estado: reserva >= metaRes ? 'ok' : 'andando' });
  }
  for (const c of comMeta) {
    const v = modo === 'previsto' ? c.previsto : c.ate_hoje;
    const passou = v > c.meta! + 0.004;
    linhas.push({ titulo: `${c.categoria!.nome} até ${moeda(c.meta!)}`, sub: passou ? `${modo === 'previsto' ? 'previsto' : 'até hoje'} ${moeda(v)} · passou ${moeda(v - c.meta!)}` : `${modo === 'previsto' ? 'previsto' : 'até hoje'} ${moeda(v)}`, p: Math.min(100, (v / (c.meta || 1)) * 100), cor: passou ? 'var(--saida)' : (c.categoria!.cor), estado: passou ? 'ruim' : 'andando' });
  }
  return (
    <>
      <div className="rotulo rs-rotulo">
        <span>metas</span>
        <small>
          <Link to="/menu/categorias">editar</Link>
        </small>
      </div>
      {linhas.length === 0 ? (
        <p className="meta">
          Sem metas ainda. Defina em <Link to="/menu/categorias">menu › categorias e metas</Link>.
        </p>
      ) : (
        <div className="rs-metas">
          {linhas.map((l) => (
            <div className="rs-meta" key={l.titulo}>
              <div className="cab">
                <b>{l.titulo}</b>
                <small className={l.estado === 'ruim' ? 'sobe' : l.estado === 'ok' ? 'desce' : undefined}>{l.estado === 'ruim' ? 'passou' : l.estado === 'ok' ? 'batida ✓' : pct(l.p / 100)}</small>
              </div>
              <small>{l.sub}</small>
              <span className="rs-medidor">
                <i style={{ width: `${l.p}%`, background: l.cor }} />
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- ano ---------- */

function GraficoAno({ meses, onAbrir }: { meses: ReturnType<typeof mesesDoAno>; onAbrir(mes: string): void }) {
  const [sel, setSel] = useState<string | null>(null);
  const max = Math.max(1, ...meses.map((m) => Math.max(m.entradas, m.gastos)));
  const escolhido = meses.find((m) => m.mes === sel);
  const h = (v: number) => `${Math.max(2, (v / max) * 140)}px`;
  return (
    <>
      <div className="rotulo rs-rotulo">
        <span>entradas × gastos</span>
        <small>toque num mês</small>
      </div>
      <div className="rs-grafico">
        {meses.map((m, i) => (
          <div key={m.mes} className={`rs-mes${m.vazio ? ' vazio' : ''}${m.quando === 'futuro' ? ' futuro' : ''}${m.mes === sel ? ' sel' : ''}`}>
            <button onClick={() => setSel(m.mes)} aria-label={MESES_CURTOS[i]}>
              <i style={{ height: h(m.entradas), background: 'var(--entrada)' }} />
              <i style={{ height: h(m.gastos), background: 'var(--saida)' }} />
              <i style={{ height: h(m.economias), background: 'var(--economia)' }} />
            </button>
            <span>{MESES_CURTOS[i]}</span>
          </div>
        ))}
      </div>
      <div className="rs-legenda">
        <span>
          <i style={{ background: 'var(--entrada)' }} />
          entradas
        </span>
        <span>
          <i style={{ background: 'var(--saida)' }} />
          gastos
        </span>
        <span>
          <i style={{ background: 'var(--economia)' }} />
          economia
        </span>
        <span>
          <i style={{ background: 'var(--apagado)' }} />
          claro = previsto
        </span>
      </div>
      {escolhido && (
        <div className="caixa" style={{ marginTop: 14 }}>
          <div className="linha-caixa">
            <span className="desc">
              <span className="forte">{mesCurto(escolhido.mes)}</span>
              <small>{escolhido.quando === 'futuro' ? 'previsto' : escolhido.quando === 'atual' ? 'mês atual' : 'fechado'}</small>
            </span>
            <button className="botao-texto" onClick={() => onAbrir(escolhido.mes)}>
              abrir o mês ›
            </button>
          </div>
          <LinhaValor t="entradas" v={escolhido.entradas} />
          <LinhaValor t="gastos" v={escolhido.gastos} />
          <LinhaValor t="economia" v={escolhido.economias} extra={escolhido.entradas ? pct(escolhido.economias / escolhido.entradas) : undefined} />
        </div>
      )}
    </>
  );
}

function LinhaValor({ t, v, extra }: { t: string; v: number; extra?: string }) {
  return (
    <div className="linha-caixa">
      <span className="desc">
        <span className="forte">{t}</span>
      </span>
      <span className="rs-valor">
        <b>{moeda(v)}</b>
        {extra && <small>{extra}</small>}
      </span>
    </div>
  );
}
