"use client";

import { useMemo, useState } from "react";
import { useTheme } from "../../ThemeContext";
import { useSessao } from "../../../lib/hooks/useSessao";
import { usePerfis } from "../../../lib/hooks/usePerfis";
import { useInvestimentos } from "../../../lib/hooks/useInvestimentos";
import {
  autorDe, calcularEvolucao, definirArquivada, excluirCaixinha, liquidarCaixinha, registrarAcao, resumoCaixinhas, salvarCaixinha, transferirEntreCaixinhas, transferirParaNovaCaixinha, usuariosDisponiveis,
  type TipoAcao,
} from "../../../lib/investimentos";
import { PALETA } from "../../../lib/insights";
import { Cabecalho } from "../_components/Cabecalho";
import { Avatar } from "../_components/GestaoBancaria";
import { CartaoCaixinha, EvolucaoPatrimonio, FormularioAcao, FormularioCaixinha, FormularioTransferencia, ListaMovimentacoes, PainelOpcoes } from "../_components/Patrimonio";
import { Surface } from "../_ui/Surface";
import { Button } from "../_ui/Button";
import { SegmentedControl } from "../_ui/SegmentedControl";
import { GraficoLinha } from "../_ui/GraficoLinha";
import { Sheet } from "../_ui/Sheet";
import { Toast, useNovaToast } from "../_ui/Toast";
import { brl, dataLocal } from "../_lib/formatar";
import type { Caixinha } from "../../../lib/tipos";

type Aba = "ativas" | "arquivadas" | "evolucao";
type Overlay =
  | { tipo: "caixinha"; caixinha: Caixinha | null }
  | { tipo: "acao"; caixinha: Caixinha; acao: TipoAcao }
  | { tipo: "opcoes"; caixinha: Caixinha }
  | { tipo: "transferir"; caixinha: Caixinha }
  | { tipo: "movimentacoes"; caixinha: Caixinha }
  | null;

/** Gestão de patrimônio (caixinhas) na UI Nova: mesmas regras da Clássica (lib/investimentos.ts). */
export default function NovaInvestimentosPage() {
  const { isDarkMode, toggleTheme } = useTheme();
  const { island, mostrar } = useNovaToast();
  const sessao = useSessao();
  const mapPerfis = usePerfis();
  const { caixinhas, historico, bancos, contasCorrentes, carregando: carregandoDados, erro: erroCarga, recarregar } = useInvestimentos();

  const [aba, setAba] = useState<Aba>("ativas");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroSheet, setErroSheet] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<string[] | null>(null);

  const carregando = sessao.carregando || carregandoDados;
  const pessoas = useMemo(() => usuariosDisponiveis(caixinhas, bancos, sessao.username), [caixinhas, bancos, sessao.username]);

  // null = todo mundo (inclusive quem aparecer depois); ao tocar num chip vira uma lista fixa.
  const ativosNoFiltro = selecionados ?? pessoas;
  const alternarPessoa = (p: string) => setSelecionados((s) => {
    const atual = s ?? pessoas;
    return atual.includes(p) ? atual.filter((x) => x !== p) : [...atual, p];
  });

  const visiveis = useMemo(() => caixinhas.filter((c) => ativosNoFiltro.includes(autorDe(c))), [caixinhas, ativosNoFiltro]);
  const resumo = useMemo(() => resumoCaixinhas(visiveis), [visiveis]);
  const ev = useMemo(() => calcularEvolucao(visiveis, historico, PALETA.categorias), [visiveis, historico]);
  const lista = visiveis.filter((c) => (aba === "arquivadas" ? c.ativo === false : c.ativo !== false));

  const fechar = () => { setOverlay(null); setErroSheet(null); };
  const abrir = (o: Overlay) => { setErroSheet(null); setOverlay(o); };

  const executar = async (acao: () => Promise<void>, sucesso: string) => {
    setSalvando(true);
    setErroSheet(null);
    try {
      await acao();
      mostrar(sucesso, "success");
      fechar();
    } catch (e) {
      setErroSheet("Não foi possível salvar. " + ((e as Error | undefined)?.message || "Erro desconhecido."));
    } finally {
      setSalvando(false);
      // Mesmo numa falha no meio (ex.: lançou no extrato e falhou o histórico), mostra o estado real.
      recarregar();
    }
  };

  const hoje = () => dataLocal(new Date());
  const reativar = (c: Caixinha) => executar(() => definirArquivada(c.id, false), "Caixinha reativada.");

  return (
    <div className="min-h-screen">
      <Toast island={island} />
      <Cabecalho isDarkMode={isDarkMode} toggleTheme={toggleTheme} />

      <main className="relative px-4 lg:px-8 pb-16 max-w-2xl lg:max-w-6xl mx-auto pt-5 lg:pt-7">
        <div className="nova-page-intro">
          <h1>Gestão de patrimônio</h1>
          <Button tamanho="sm" className="whitespace-nowrap shrink-0" onClick={() => abrir({ tipo: "caixinha", caixinha: null })}>Nova caixinha</Button>
        </div>

        {carregando ? (
          <div className="space-y-4"><div className="nova-skeleton h-40" /><div className="nova-skeleton h-12" /><div className="nova-skeleton h-44" /></div>
        ) : (
          <div className="space-y-5">
            {erroCarga && (
              <Surface className="p-4">
                <p className="text-[14px] text-[var(--nova-danger)]">Não consegui carregar tudo ({erroCarga}). Os valores abaixo podem estar incompletos.</p>
                <Button variante="secondary" tamanho="sm" className="mt-2" onClick={recarregar}>Tentar de novo</Button>
              </Surface>
            )}

            <Surface className="nova-balance">
              <div className="flex flex-col lg:flex-row lg:items-end gap-4">
                <div className="lg:w-[40%]">
                  <p className="text-[13px] font-medium text-[var(--nova-ink-soft)]">Patrimônio total</p>
                  <p className="mt-1 text-[clamp(34px,6vw,48px)] font-semibold tracking-tight tabular-nums text-[var(--nova-ink)] leading-none">{brl(resumo.totalInvestido)}</p>
                  {ev.meses.length >= 2 && (
                    <p className={`mt-2 text-[13px] font-medium ${ev.variacaoMes >= 0 ? "text-[var(--nova-success)]" : "text-[var(--nova-danger)]"}`}>
                      {ev.variacaoMes >= 0 ? "+" : "−"}{brl(Math.abs(ev.variacaoMes))} no último mês
                    </p>
                  )}
                </div>
                {ev.meses.length >= 2 && <div className="flex-1 min-w-0"><GraficoLinha pontos={ev.seriePatrimonio.slice(-12)} /></div>}
              </div>
            </Surface>

            {pessoas.length > 1 && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ver caixinhas de">
                <span className="text-[13px] text-[var(--nova-ink-faint)] mr-1">Ver de</span>
                {pessoas.map((p) => {
                  const ativo = ativosNoFiltro.includes(p);
                  return (
                    <button key={p} type="button" onClick={() => alternarPessoa(p)} aria-pressed={ativo}
                      className={`min-h-[36px] pl-1.5 pr-3 rounded-full border text-[13px] font-medium flex items-center gap-1.5 transition-colors ${ativo ? "bg-[var(--nova-ink)] text-[var(--nova-bg-elevated)] border-transparent" : "bg-[var(--nova-glass-1)] text-[var(--nova-ink-soft)] border-[var(--nova-glass-border)]"}`}>
                      <Avatar nome={p} foto={mapPerfis[p]} tamanho={24} />
                      {p}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="max-w-md">
              <SegmentedControl
                opcoes={[
                  { valor: "ativas", rotulo: "Ativas" },
                  { valor: "arquivadas", rotulo: resumo.qtdArquivadas > 0 ? `Arquivadas (${resumo.qtdArquivadas})` : "Arquivadas" },
                  { valor: "evolucao", rotulo: "Evolução" },
                ]}
                valor={aba}
                aoMudar={(v) => setAba(v as Aba)}
              />
            </div>

            {aba === "evolucao" ? (
              ev.meses.length === 0 ? (
                <Surface className="p-6 text-center">
                  <p className="text-[16px] font-semibold text-[var(--nova-ink)]">Ainda não há movimentações</p>
                  <p className="text-[14px] text-[var(--nova-ink-soft)] mt-1">Guarde dinheiro ou atualize o saldo de uma caixinha para a evolução começar.</p>
                </Surface>
              ) : (
                <EvolucaoPatrimonio ev={ev} saldoArquivadas={resumo.saldoArquivadas} />
              )
            ) : lista.length === 0 ? (
              <Surface className="p-6 text-center">
                {aba === "arquivadas" ? (
                  <p className="text-[14px] text-[var(--nova-ink-soft)]">Nenhuma caixinha arquivada.</p>
                ) : caixinhas.length === 0 ? (
                  <>
                    <p className="text-[16px] font-semibold text-[var(--nova-ink)]">Crie a primeira caixinha</p>
                    <p className="text-[14px] text-[var(--nova-ink-soft)] mt-1">Uma para cada objetivo: reserva de emergência, viagem, carro…</p>
                    <Button className="mt-4" onClick={() => abrir({ tipo: "caixinha", caixinha: null })}>Nova caixinha</Button>
                  </>
                ) : (
                  <p className="text-[14px] text-[var(--nova-ink-soft)]">Nenhuma caixinha ativa para as pessoas selecionadas.</p>
                )}
              </Surface>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {lista.map((c) => (
                  <CartaoCaixinha
                    key={c.id}
                    caixinha={c}
                    foto={mapPerfis[c.autor_nome]}
                    aoAcao={(acao) => abrir({ tipo: "acao", caixinha: c, acao })}
                    aoGerenciar={() => abrir({ tipo: "opcoes", caixinha: c })}
                    aoReativar={() => reativar(c)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <Sheet aberto={overlay !== null} aoFechar={fechar} tituloAcessivel="Gestão de patrimônio">
        {overlay?.tipo === "caixinha" && (
          <FormularioCaixinha
            key={overlay.caixinha?.id || "nova"}
            caixinha={overlay.caixinha}
            bancos={bancos}
            mapPerfis={mapPerfis}
            userId={sessao.userId}
            salvando={salvando}
            erro={erroSheet}
            aoCancelar={fechar}
            aoSalvar={(nome, bancoId) => executar(() => salvarCaixinha(overlay.caixinha?.id || null, nome, bancoId, sessao.userId, sessao.username), overlay.caixinha ? "Caixinha atualizada." : "Caixinha criada.")}
          />
        )}
        {overlay?.tipo === "acao" && (
          <FormularioAcao
            key={`${overlay.caixinha.id}-${overlay.acao}`}
            caixinha={overlay.caixinha}
            tipoInicial={overlay.acao}
            contas={contasCorrentes}
            bancos={bancos}
            mapPerfis={mapPerfis}
            userId={sessao.userId}
            salvando={salvando}
            erro={erroSheet}
            aoCancelar={fechar}
            aoSalvar={(tipo, valor, data, contaId) => executar(
              () => registrarAcao(tipo, valor, overlay.caixinha, data, contaId, sessao.userId, sessao.username),
              tipo === "aporte" ? "Dinheiro guardado." : tipo === "resgate" ? "Resgate feito." : "Saldo atualizado."
            )}
          />
        )}
        {overlay?.tipo === "opcoes" && (
          <PainelOpcoes
            key={overlay.caixinha.id}
            caixinha={overlay.caixinha}
            processando={salvando}
            erro={erroSheet}
            aoTransferir={() => abrir({ tipo: "transferir", caixinha: overlay.caixinha })}
            aoVerMovimentacoes={() => abrir({ tipo: "movimentacoes", caixinha: overlay.caixinha })}
            aoEditar={() => abrir({ tipo: "caixinha", caixinha: overlay.caixinha })}
            aoLiquidar={() => executar(() => liquidarCaixinha(overlay.caixinha, sessao.userId, hoje()), "Saldo zerado.")}
            aoArquivar={(liquidarAntes) => executar(async () => {
              if (liquidarAntes) await liquidarCaixinha(overlay.caixinha, sessao.userId, hoje());
              await definirArquivada(overlay.caixinha.id, true);
            }, liquidarAntes ? "Saldo zerado e caixinha arquivada." : "Caixinha arquivada.")}
            aoReativar={() => reativar(overlay.caixinha)}
            aoExcluir={() => executar(() => excluirCaixinha(overlay.caixinha.id), "Caixinha excluída.")}
          />
        )}
        {overlay?.tipo === "transferir" && (
          <FormularioTransferencia
            key={`transf-${overlay.caixinha.id}`}
            origem={overlay.caixinha}
            destinos={caixinhas.filter((c) => c.ativo !== false && c.id !== overlay.caixinha.id)}
            bancos={bancos}
            mapPerfis={mapPerfis}
            userId={sessao.userId}
            salvando={salvando}
            erro={erroSheet}
            aoCancelar={fechar}
            aoSalvar={(destino, valor, data) => "nova" in destino
              ? executar(() => transferirParaNovaCaixinha(overlay.caixinha, destino.nova.nome, destino.nova.bancoId, valor, data, sessao.userId, sessao.username).then(() => {}), `Caixinha ${destino.nova.nome} criada com ${brl(valor)}.`)
              : executar(() => transferirEntreCaixinhas(overlay.caixinha, destino.existente, valor, data, sessao.userId), `Transferido para ${destino.existente.nome}.`)}
          />
        )}
        {overlay?.tipo === "movimentacoes" && <ListaMovimentacoes key={`mov-${overlay.caixinha.id}`} caixinha={overlay.caixinha} historico={historico} />}
      </Sheet>
    </div>
  );
}
