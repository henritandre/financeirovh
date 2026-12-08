"use client";

import { useId, useState, type ReactNode } from "react";
import { Surface } from "../_ui/Surface";
import { Button } from "../_ui/Button";
import { SegmentedControl } from "../_ui/SegmentedControl";
import { SeletorBanco, SeletorContaPagamento } from "../_ui/SeletorConta";
import { LogoBanco } from "../_ui/LogoBanco";
import { Avatar } from "./GestaoBancaria";
import { CartaoGrafico, Legenda } from "./InsightsSecoes";
import { Linhas, Barras } from "../../insights/charts";
import { PALETA } from "../../../lib/insights";
import { brl, dataBR, dataLocal } from "../_lib/formatar";
import { CENTAVO, lerValor, validarAcao, validarTransferencia, movimentacoesDa, type TipoAcao, calcularEvolucao } from "../../../lib/investimentos";
import type { Banco, Caixinha, Conta, MovimentoCaixinha } from "../../../lib/tipos";

const campo = "w-full rounded-[var(--nova-radius-md)] border bg-[var(--nova-bg-elevated)] px-4 py-2.5 text-[15px] text-[var(--nova-ink)] outline-none focus:border-[var(--nova-accent)]";
const rotulo = "block text-[13px] font-semibold text-[var(--nova-ink)] mb-1.5";
const borda = (erro?: string | null) => (erro ? "border-[var(--nova-danger)]" : "border-[var(--nova-ink-hairline)]");

const ROTULO_ACAO: Record<TipoAcao, string> = { aporte: "Guardar", resgate: "Resgatar", rendimento: "Salvar saldo" };

const nomeLocal = (c: Caixinha) => c.banco?.banco || "Cofre físico";

function Erro({ texto }: { texto?: string | null }) {
  return texto ? <p className="mt-1 text-[12px] font-medium text-[var(--nova-danger)]" role="alert">{texto}</p> : null;
}

function FiltroMinhas({ rotulo: texto, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="nova-account-filter">
      <span>{texto}</span>
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      <span className="nova-account-switch" aria-hidden="true" />
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Listagem                                                            */
/* ------------------------------------------------------------------ */

export function CartaoCaixinha({ caixinha, foto, aoAcao, aoGerenciar, aoReativar }: {
  caixinha: Caixinha; foto?: string; aoAcao: (tipo: TipoAcao) => void; aoGerenciar: () => void; aoReativar: () => void;
}) {
  const arquivada = caixinha.ativo === false;
  const local = nomeLocal(caixinha);
  return (
    <Surface as="article" className={`p-4 ${arquivada ? "opacity-80" : ""}`}>
      <div className="flex items-start gap-3">
        <LogoBanco nome={caixinha.banco?.banco || "Carteira"} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold text-[var(--nova-ink)] truncate">{caixinha.nome}</h3>
          <p className="text-[12px] text-[var(--nova-ink-faint)] truncate flex items-center gap-1.5">
            {local}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1"><Avatar nome={caixinha.autor_nome || "?"} foto={foto} tamanho={16} />@{caixinha.autor_nome}</span>
          </p>
        </div>
        <button type="button" onClick={aoGerenciar} aria-label={`Mais opções de ${caixinha.nome}`} className="shrink-0 h-9 w-9 -mr-1 -mt-1 rounded-full flex items-center justify-center text-[var(--nova-ink-soft)] hover:bg-[var(--nova-ink-hairline)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
        </button>
      </div>
      <p className="mt-4 text-[28px] font-semibold tracking-tight tabular-nums text-[var(--nova-ink)]">{brl(Number(caixinha.saldo))}</p>
      {arquivada ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--nova-ink-faint)]">Arquivada</span>
          <Button type="button" variante="secondary" tamanho="sm" onClick={aoReativar}>Reativar</Button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button type="button" variante="secondary" tamanho="sm" className="px-2" onClick={() => aoAcao("aporte")}>Guardar</Button>
          <Button type="button" variante="secondary" tamanho="sm" className="px-2" onClick={() => aoAcao("resgate")} disabled={Number(caixinha.saldo) <= CENTAVO}>Resgatar</Button>
          <Button type="button" tamanho="sm" className="px-2 whitespace-nowrap" onClick={() => aoAcao("rendimento")}>Rendeu</Button>
        </div>
      )}
    </Surface>
  );
}

/* ------------------------------------------------------------------ */
/* Nova caixinha / editar                                              */
/* ------------------------------------------------------------------ */

export function FormularioCaixinha({ caixinha, bancos, mapPerfis, userId, salvando, erro, aoSalvar, aoCancelar }: {
  caixinha: Caixinha | null; bancos: Banco[]; mapPerfis: Record<string, string>; userId: string; salvando: boolean; erro: string | null;
  aoSalvar: (nome: string, bancoId: string) => void; aoCancelar: () => void;
}) {
  const uid = useId();
  const [nome, setNome] = useState(caixinha?.nome || "");
  const [bancoId, setBancoId] = useState(caixinha ? caixinha.banco_id || "dinheiro" : "");
  // Ao editar, mostra todos: o banco atual pode ser da outra pessoa.
  const [somenteMeus, setSomenteMeus] = useState(!caixinha);
  const [tentou, setTentou] = useState(false);
  const bancosVisiveis = bancos.filter((b) => !somenteMeus || b.user_id === userId);
  const erros = { nome: !nome.trim() ? "Dê um nome para a caixinha." : null, banco: !bancoId ? "Escolha onde o dinheiro fica." : null };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (erros.nome || erros.banco) return;
    aoSalvar(nome.trim(), bancoId);
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <h3 className="text-[22px] font-semibold text-[var(--nova-ink)] pr-10">{caixinha ? "Editar caixinha" : "Nova caixinha"}</h3>
      <div>
        <label htmlFor={`${uid}-nome`} className={rotulo}>Nome</label>
        <input id={`${uid}-nome`} className={`${campo} ${borda(tentou ? erros.nome : null)}`} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Reserva de emergência, Viagem…" autoComplete="off" />
        <Erro texto={tentou ? erros.nome : null} />
      </div>
      <div className="space-y-2">
        <SeletorBanco rotulo="Onde o dinheiro fica" valor={bancoId} onSelecionar={setBancoId} bancos={bancosVisiveis} mapPerfis={mapPerfis} placeholder="Escolha o banco ou o cofre físico" />
        <Erro texto={tentou ? erros.banco : null} />
        <FiltroMinhas rotulo="Só meus bancos" marcado={somenteMeus} aoMudar={(v) => {
          setSomenteMeus(v);
          if (v && bancoId && bancoId !== "dinheiro" && !bancos.some((b) => b.id === bancoId && b.user_id === userId)) setBancoId("");
        }} />
      </div>
      <Erro texto={erro} />
      <div className="flex gap-3 pt-1">
        <Button type="button" variante="secondary" className="flex-1" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
        <Button type="submit" className="flex-1" disabled={salvando}>{salvando ? "Salvando…" : caixinha ? "Salvar alterações" : "Criar caixinha"}</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Guardar / resgatar / atualizar saldo                                 */
/* ------------------------------------------------------------------ */

const EXPLICACAO: Record<TipoAcao, (nome: string) => string> = {
  aporte: (n) => `O valor sai da conta escolhida e aparece no extrato como a despesa "Guardou: ${n}".`,
  resgate: (n) => `O valor volta para a conta escolhida e aparece no extrato como a receita "Resgate: ${n}".`,
  rendimento: () => "Digite quanto a caixinha tem agora, como aparece no app do banco. A diferença conta como rendimento e o extrato não muda.",
};

export function FormularioAcao({ caixinha, tipoInicial, contas, bancos, mapPerfis, userId, salvando, erro, aoSalvar, aoCancelar }: {
  caixinha: Caixinha; tipoInicial: TipoAcao; contas: Conta[]; bancos: Banco[]; mapPerfis: Record<string, string>; userId: string; salvando: boolean; erro: string | null;
  aoSalvar: (tipo: TipoAcao, valor: number, data: string, contaId: string) => void; aoCancelar: () => void;
}) {
  const uid = useId();
  const saldo = Number(caixinha.saldo);
  const [tipo, setTipo] = useState<TipoAcao>(tipoInicial);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataLocal(new Date()));
  const [contaId, setContaId] = useState("");
  const [somenteMinhas, setSomenteMinhas] = useState(true);
  const [tentou, setTentou] = useState(false);

  const minha = (c: Conta) => c.tipo === "dinheiro" || c.user_id === userId;
  const contasVisiveis = contas.filter((c) => !somenteMinhas || minha(c));
  const numero = lerValor(valor);
  const problema = validarAcao(tipo, numero, saldo, contaId);
  const erroValor = tentou && problema && problema !== "Escolha a conta da movimentação." ? problema : null;
  const erroConta = tentou && problema === "Escolha a conta da movimentação." ? problema : null;
  const diferenca = tipo === "rendimento" && !Number.isNaN(numero) ? numero - saldo : null;

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (problema || !data) return;
    aoSalvar(tipo, numero, data, tipo === "rendimento" ? "" : contaId);
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <div className="pr-10">
        <h3 className="text-[22px] font-semibold text-[var(--nova-ink)] truncate">{caixinha.nome}</h3>
        <p className="text-[13px] text-[var(--nova-ink-soft)]">Saldo de {brl(saldo)}</p>
      </div>
      <SegmentedControl
        opcoes={[
          { valor: "aporte", rotulo: "Guardar", tom: "sucesso" },
          { valor: "resgate", rotulo: "Resgatar", tom: "perigo" },
          { valor: "rendimento", rotulo: "Rendeu", tom: "info" },
        ]}
        valor={tipo}
        aoMudar={(v) => { setTipo(v as TipoAcao); setTentou(false); }}
      />
      <p className="text-[13px] leading-relaxed text-[var(--nova-ink-soft)]">{EXPLICACAO[tipo](caixinha.nome)}</p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-valor`} className={rotulo}>{tipo === "rendimento" ? "Saldo atual" : "Valor"}</label>
          <input id={`${uid}-valor`} className={`${campo} ${borda(erroValor)} tabular-nums`} value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder={tipo === "rendimento" ? String(saldo.toFixed(2)).replace(".", ",") : "0,00"} autoComplete="off" />
        </div>
        <div>
          <label htmlFor={`${uid}-data`} className={rotulo}>Data</label>
          <input id={`${uid}-data`} type="date" className={`${campo} ${borda(tentou && !data ? "x" : null)} px-3`} value={data} onChange={(e) => setData(e.target.value)} />
        </div>
      </div>
      <div className="-mt-2">
        <Erro texto={erroValor} />
        {tipo === "resgate" && saldo > CENTAVO && (
          <button type="button" onClick={() => setValor(saldo.toFixed(2).replace(".", ","))} className="mt-1 min-h-[32px] text-[13px] font-semibold text-[var(--nova-accent)]">Resgatar tudo ({brl(saldo)})</button>
        )}
        {diferenca !== null && valor.trim() !== "" && !erroValor && (
          <p className={`mt-1 text-[13px] font-medium ${diferenca >= 0 ? "text-[var(--nova-success)]" : "text-[var(--nova-danger)]"}`}>
            {Math.abs(diferenca) < CENTAVO ? "Sem rendimento desde a última atualização." : `${diferenca > 0 ? "Rendeu" : "Perdeu"} ${brl(Math.abs(diferenca))}`}
          </p>
        )}
      </div>

      {tipo !== "rendimento" && (
        <div className="space-y-2">
          <SeletorContaPagamento rotulo={tipo === "aporte" ? "Sai de qual conta" : "Cai em qual conta"} valor={contaId} onSelecionar={setContaId} contas={contasVisiveis} bancos={bancos} mapPerfis={mapPerfis} />
          <Erro texto={erroConta} />
          <FiltroMinhas rotulo="Só minhas contas" marcado={somenteMinhas} aoMudar={(v) => {
            setSomenteMinhas(v);
            if (v && contaId && !contas.some((c) => c.id === contaId && minha(c))) setContaId("");
          }} />
        </div>
      )}

      <Erro texto={erro} />
      <div className="flex gap-3 pt-1">
        <Button type="button" variante="secondary" className="flex-1" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
        <Button type="submit" className="flex-1" disabled={salvando}>{salvando ? "Salvando…" : ROTULO_ACAO[tipo]}</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Transferir entre caixinhas                                           */
/* ------------------------------------------------------------------ */

export type DestinoTransferencia = { existente: Caixinha } | { nova: { nome: string; bancoId: string } };

export function FormularioTransferencia({ origem, destinos, bancos, mapPerfis, userId, salvando, erro, aoSalvar, aoCancelar }: {
  origem: Caixinha; destinos: Caixinha[]; bancos: Banco[]; mapPerfis: Record<string, string>; userId: string; salvando: boolean; erro: string | null;
  aoSalvar: (destino: DestinoTransferencia, valor: number, data: string) => void; aoCancelar: () => void;
}) {
  const uid = useId();
  const saldo = Number(origem.saldo);
  const [modo, setModo] = useState<"existente" | "nova">(destinos.length > 0 ? "existente" : "nova");
  const [destinoId, setDestinoId] = useState("");
  const [nomeNova, setNomeNova] = useState("");
  // A nova caixinha começa no mesmo banco da origem (o caso comum: trocar de investimento no mesmo banco).
  const [bancoNova, setBancoNova] = useState(origem.banco_id || "dinheiro");
  const [somenteMeus, setSomenteMeus] = useState(false);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataLocal(new Date()));
  const [tentou, setTentou] = useState(false);
  const numero = lerValor(valor);
  const problema = validarTransferencia(numero, saldo, origem.id, modo === "nova" ? "nova" : destinoId);
  const erroDestino = tentou && problema?.includes("caixinha") ? problema : null;
  const erroValor = tentou && problema && !erroDestino ? problema : null;
  const erroNome = tentou && modo === "nova" && !nomeNova.trim() ? "Dê um nome para a nova caixinha." : null;
  const erroBanco = tentou && modo === "nova" && !bancoNova ? "Escolha onde o dinheiro fica." : null;
  const destino = destinos.find((d) => d.id === destinoId);
  const bancosVisiveis = bancos.filter((b) => !somenteMeus || b.user_id === userId);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (problema || !data) return;
    if (modo === "nova") {
      if (!nomeNova.trim() || !bancoNova) return;
      aoSalvar({ nova: { nome: nomeNova.trim(), bancoId: bancoNova } }, numero, data);
    } else if (destino) aoSalvar({ existente: destino }, numero, data);
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <div className="pr-10">
        <h3 className="text-[22px] font-semibold text-[var(--nova-ink)]">Transferir</h3>
        <p className="text-[13px] text-[var(--nova-ink-soft)] truncate">De {origem.nome} · saldo de {brl(saldo)}</p>
      </div>
      <p className="text-[13px] leading-relaxed text-[var(--nova-ink-soft)]">O dinheiro muda de caixinha sem passar pela conta: o extrato e o patrimônio total não mudam. A transferência fica registrada nas movimentações das duas caixinhas.</p>
      <SegmentedControl
        opcoes={[{ valor: "existente", rotulo: "Caixinha existente" }, { valor: "nova", rotulo: "Caixinha nova" }]}
        valor={modo}
        aoMudar={(v) => setModo(v as "existente" | "nova")}
      />
      {modo === "existente" ? (
        <div>
          <label htmlFor={`${uid}-dest`} className={rotulo}>Para qual caixinha</label>
          <select id={`${uid}-dest`} className={`${campo} ${borda(erroDestino)}`} value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
            <option value="">{destinos.length === 0 ? "Nenhuma outra caixinha ativa" : "Escolha a caixinha"}</option>
            {destinos.map((d) => <option key={d.id} value={d.id}>{d.nome} · {nomeLocal(d)} · {brl(Number(d.saldo))}</option>)}
          </select>
          <Erro texto={erroDestino} />
        </div>
      ) : (
        <>
          <div>
            <label htmlFor={`${uid}-nome`} className={rotulo}>Nome da nova caixinha</label>
            <input id={`${uid}-nome`} className={`${campo} ${borda(erroNome)}`} value={nomeNova} onChange={(e) => setNomeNova(e.target.value)} placeholder="CDB 2028, Fundo X…" autoComplete="off" />
            <Erro texto={erroNome} />
          </div>
          <div className="space-y-2">
            <SeletorBanco rotulo="Onde o dinheiro fica" valor={bancoNova} onSelecionar={setBancoNova} bancos={bancosVisiveis} mapPerfis={mapPerfis} placeholder="Escolha o banco ou o cofre físico" />
            <Erro texto={erroBanco} />
            <FiltroMinhas rotulo="Só meus bancos" marcado={somenteMeus} aoMudar={(v) => {
              setSomenteMeus(v);
              if (v && bancoNova !== "dinheiro" && !bancos.some((b) => b.id === bancoNova && b.user_id === userId)) setBancoNova("");
            }} />
          </div>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-valor`} className={rotulo}>Valor</label>
          <input id={`${uid}-valor`} className={`${campo} ${borda(erroValor)} tabular-nums`} value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0,00" autoComplete="off" />
        </div>
        <div>
          <label htmlFor={`${uid}-data`} className={rotulo}>Data</label>
          <input id={`${uid}-data`} type="date" className={`${campo} ${borda(tentou && !data ? "x" : null)} px-3`} value={data} onChange={(e) => setData(e.target.value)} />
        </div>
      </div>
      <div className="-mt-2">
        <Erro texto={erroValor} />
        <button type="button" onClick={() => setValor(saldo.toFixed(2).replace(".", ","))} className="mt-1 min-h-[32px] text-[13px] font-semibold text-[var(--nova-accent)]">Transferir tudo ({brl(saldo)})</button>
      </div>
      <Erro texto={erro} />
      <div className="flex gap-3 pt-1">
        <Button type="button" variante="secondary" className="flex-1" onClick={aoCancelar} disabled={salvando}>Cancelar</Button>
        <Button type="submit" className="flex-1" disabled={salvando}>{salvando ? "Salvando…" : modo === "nova" ? "Criar e transferir" : "Transferir"}</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Movimentações de uma caixinha                                        */
/* ------------------------------------------------------------------ */

export function ListaMovimentacoes({ caixinha, historico }: { caixinha: Caixinha; historico: MovimentoCaixinha[] }) {
  const itens = movimentacoesDa(caixinha.id, historico);
  return (
    <div>
      <div className="pr-10">
        <h3 className="text-[22px] font-semibold text-[var(--nova-ink)] truncate">{caixinha.nome}</h3>
        <p className="text-[13px] text-[var(--nova-ink-soft)]">Movimentações · saldo de {brl(Number(caixinha.saldo))}</p>
      </div>
      {itens.length === 0 ? (
        <p className="mt-4 text-[14px] text-[var(--nova-ink-faint)]">Nenhuma movimentação ainda.</p>
      ) : (
        <ul className="mt-3 max-h-[60vh] overflow-y-auto">
          {itens.map((m, i) => (
            <li key={m.id || i} className="flex items-center justify-between gap-3 py-2.5 border-t border-[var(--nova-ink-hairline)] first:border-t-0">
              <div className="min-w-0">
                <p className="text-[14px] text-[var(--nova-ink)] truncate">{m.descricao || (m.tipo === "rendimento" ? "Rendimento" : m.tipo === "aporte" ? "Aporte" : "Resgate")}</p>
                <p className="text-[12px] text-[var(--nova-ink-faint)]">{dataBR(m.data)}{m.noExtrato ? " · no extrato" : ""}</p>
              </div>
              <span className={`shrink-0 tabular-nums text-[14px] font-medium ${m.efeito >= 0 ? "text-[var(--nova-success)]" : "text-[var(--nova-danger)]"}`}>
                {m.efeito >= 0 ? "+" : "−"}{brl(Math.abs(m.efeito))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mais opções: editar, liquidar, arquivar, excluir                     */
/* ------------------------------------------------------------------ */

type Pergunta = "liquidar" | "arquivar" | "excluir" | null;

function Confirmacao({ texto, perigo, children }: { texto: string; perigo?: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-[var(--nova-radius-md)] p-3 ${perigo ? "bg-[var(--nova-danger-bg)]" : "bg-[var(--nova-ink-hairline)]"}`}>
      <p className={`text-[13px] leading-relaxed ${perigo ? "font-medium text-[var(--nova-danger)]" : "text-[var(--nova-ink-soft)]"}`}>{texto}</p>
      <div className="flex flex-wrap gap-2 mt-2">{children}</div>
    </div>
  );
}

export function PainelOpcoes({ caixinha, processando, erro, aoTransferir, aoVerMovimentacoes, aoEditar, aoLiquidar, aoArquivar, aoReativar, aoExcluir }: {
  caixinha: Caixinha; processando: boolean; erro: string | null;
  aoTransferir: () => void; aoVerMovimentacoes: () => void; aoEditar: () => void; aoLiquidar: () => void; aoArquivar: (liquidarAntes: boolean) => void; aoReativar: () => void; aoExcluir: () => void;
}) {
  const [pergunta, setPergunta] = useState<Pergunta>(null);
  const arquivada = caixinha.ativo === false;
  const saldo = Number(caixinha.saldo);
  const temSaldo = saldo > CENTAVO;
  const item = "w-full min-h-[48px] px-1 flex items-center justify-between text-left text-[15px] font-medium border-t border-[var(--nova-ink-hairline)] first:border-t-0";
  const cancelar = <Button type="button" variante="secondary" tamanho="sm" onClick={() => setPergunta(null)} disabled={processando}>Cancelar</Button>;

  return (
    <div className="space-y-4">
      <div className="pr-10">
        <h3 className="text-[22px] font-semibold text-[var(--nova-ink)] truncate">{caixinha.nome}</h3>
        <p className="text-[13px] text-[var(--nova-ink-soft)]">{brl(saldo)} · {nomeLocal(caixinha)}{arquivada ? " · arquivada" : ""}</p>
      </div>

      <div>
        {!arquivada && temSaldo && <button type="button" className={`${item} text-[var(--nova-ink)]`} onClick={aoTransferir}>Transferir para outra caixinha</button>}
        <button type="button" className={`${item} text-[var(--nova-ink)]`} onClick={aoVerMovimentacoes}>Ver movimentações</button>
        <button type="button" className={`${item} text-[var(--nova-ink)]`} onClick={aoEditar}>Editar nome e banco</button>
        {!arquivada && temSaldo && <button type="button" className={`${item} text-[var(--nova-ink)]`} onClick={() => setPergunta("liquidar")} aria-expanded={pergunta === "liquidar"}>Zerar saldo que sobrou</button>}
        {!arquivada && <button type="button" className={`${item} text-[var(--nova-ink)]`} onClick={() => setPergunta("arquivar")} aria-expanded={pergunta === "arquivar"}>Arquivar</button>}
        {arquivada && <button type="button" className={`${item} text-[var(--nova-accent)]`} onClick={aoReativar} disabled={processando}>Reativar</button>}
        <button type="button" className={`${item} text-[var(--nova-danger)]`} onClick={() => setPergunta("excluir")} aria-expanded={pergunta === "excluir"}>Excluir</button>
      </div>

      {pergunta === "liquidar" && (
        <Confirmacao texto={`Zerar os ${brl(saldo)} desta caixinha? Serve para descartar sobras, como IR retido ou centavos de taxa. O extrato não muda.`}>
          <Button type="button" tamanho="sm" onClick={aoLiquidar} disabled={processando}>Zerar saldo</Button>
          {cancelar}
        </Confirmacao>
      )}
      {pergunta === "arquivar" && (temSaldo ? (
        <Confirmacao texto={`Ainda há ${brl(saldo)} aqui. Se o dinheiro já saiu, zere o saldo antes de arquivar (o extrato não muda). Se ainda está lá, arquive mantendo o saldo.`}>
          <Button type="button" tamanho="sm" onClick={() => aoArquivar(true)} disabled={processando}>Zerar e arquivar</Button>
          <Button type="button" variante="secondary" tamanho="sm" onClick={() => aoArquivar(false)} disabled={processando}>Arquivar com saldo</Button>
          {cancelar}
        </Confirmacao>
      ) : (
        <Confirmacao texto="A caixinha sai do patrimônio total e vai para Arquivadas. O histórico continua guardado.">
          <Button type="button" tamanho="sm" onClick={() => aoArquivar(false)} disabled={processando}>Arquivar</Button>
          {cancelar}
        </Confirmacao>
      ))}
      {pergunta === "excluir" && (
        <Confirmacao perigo texto={`Excluir definitivamente? A caixinha e todo o histórico dela somem${temSaldo ? `, e o saldo de ${brl(saldo)} é descartado` : ""}. Os lançamentos de Guardou e Resgate continuam no extrato. Não dá para desfazer.`}>
          <Button type="button" variante="destructive" tamanho="sm" onClick={aoExcluir} disabled={processando}>Excluir</Button>
          {cancelar}
        </Confirmacao>
      )}
      <Erro texto={erro} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Evolução                                                            */
/* ------------------------------------------------------------------ */

function Indicador({ titulo, valor, nota, tom }: { titulo: string; valor: string; nota?: string; tom?: "sucesso" | "perigo" }) {
  const cor = tom === "sucesso" ? "text-[var(--nova-success)]" : tom === "perigo" ? "text-[var(--nova-danger)]" : "text-[var(--nova-ink)]";
  return (
    <Surface className="p-4">
      <p className="text-[12px] font-medium text-[var(--nova-ink-faint)]">{titulo}</p>
      <p className={`mt-1 text-[20px] font-semibold tracking-tight tabular-nums ${cor}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-[12px] text-[var(--nova-ink-faint)]">{nota}</p>}
    </Surface>
  );
}

const sinal = (v: number) => (v >= 0 ? "+" : "−");

export function EvolucaoPatrimonio({ ev, saldoArquivadas }: { ev: ReturnType<typeof calcularEvolucao>; saldoArquivadas: number }) {
  const aportadoRendido = [{ nome: "Guardado", cor: PALETA.saldo }, { nome: "Rendimento", cor: PALETA.receita }];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Indicador titulo="Patrimônio hoje" valor={brl(ev.patrimonioAtual)} nota={saldoArquivadas > CENTAVO ? `Inclui ${brl(saldoArquivadas)} em arquivadas` : undefined} />
        <Indicador titulo="Vocês guardaram" valor={brl(ev.totalAportado)} nota="Aportes menos resgates" />
        <Indicador titulo="Rendeu" valor={brl(ev.totalRendido)} tom={ev.totalRendido >= 0 ? "sucesso" : "perigo"} nota={`${sinal(ev.rentabilidade)}${Math.abs(ev.rentabilidade).toFixed(1).replace(".", ",")}% sobre o guardado`} />
        <Indicador titulo="No último mês" valor={`${sinal(ev.variacaoMes)}${brl(Math.abs(ev.variacaoMes))}`} tom={ev.variacaoMes >= 0 ? "sucesso" : "perigo"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CartaoGrafico titulo="Evolução do patrimônio" sub="Saldo acumulado no fim de cada mês" largo
          explicacao={<p>Soma de tudo o que foi guardado, menos os resgates, mais os rendimentos, até o fim de cada mês. Inclui as caixinhas arquivadas das pessoas selecionadas.</p>}>
          <Linhas labels={ev.labels} series={[{ nome: "Patrimônio", valores: ev.seriePatrimonio, cor: PALETA.saldo, area: true }]} height={230} />
        </CartaoGrafico>

        <CartaoGrafico titulo="Seu dinheiro e o que ele rendeu" sub="Quanto do patrimônio veio de vocês e quanto veio de rendimento"
          explicacao={<p>A parte de baixo de cada barra é o que vocês guardaram (aportes menos resgates). A de cima é o rendimento acumulado. Somadas, dão o patrimônio do mês.</p>}>
          <Legenda itens={aportadoRendido} />
          <Barras labels={ev.labels} empilhado series={[{ nome: "Guardado", valores: ev.serieAportes, cor: PALETA.saldo }, { nome: "Rendimento", valores: ev.serieRendimentos, cor: PALETA.receita }]} />
        </CartaoGrafico>

        <CartaoGrafico titulo="Evolução por caixinha" sub={ev.seriesPorCaixinha.length >= 6 ? "As 6 maiores" : "Saldo acumulado de cada uma"}
          explicacao={<p>Uma linha por caixinha, com o saldo no fim de cada mês. Para a legenda caber, aparecem no máximo as 6 de maior saldo.</p>}>
          <Legenda itens={ev.seriesPorCaixinha.map((s) => ({ nome: s.nome, cor: s.cor }))} />
          <Linhas labels={ev.labels} series={ev.seriesPorCaixinha} height={230} />
        </CartaoGrafico>

        {ev.porCaixinhaAtiva.length > 0 && (
          <CartaoGrafico titulo="Quanto cada caixinha rendeu" sub="Caixinhas ativas" largo
            explicacao={<p>Para cada caixinha ativa: quanto foi guardado nela (aportes menos resgates) e quanto rendeu. A porcentagem é o rendimento sobre o guardado.</p>}>
            <Legenda itens={aportadoRendido} />
            <Barras
              labels={ev.porCaixinhaAtiva.map((c) => (c.nome.length > 12 ? c.nome.slice(0, 11) + "…" : c.nome))}
              series={[
                { nome: "Guardado", valores: ev.porCaixinhaAtiva.map((c) => c.aportado), cor: PALETA.saldo },
                { nome: "Rendimento", valores: ev.porCaixinhaAtiva.map((c) => c.rendido), cor: PALETA.receita },
              ]}
            />
            <div className="mt-4">
              {ev.porCaixinhaAtiva.map((c) => {
                const pct = c.aportado > 0 ? (c.rendido / c.aportado) * 100 : 0;
                return (
                  <div key={c.id} className="flex items-center justify-between gap-3 py-1.5 border-t border-[var(--nova-ink-hairline)] first:border-t-0 text-[13px]">
                    <span className="text-[var(--nova-ink)] truncate">{c.nome}</span>
                    <span className={`tabular-nums whitespace-nowrap font-medium ${c.rendido >= 0 ? "text-[var(--nova-success)]" : "text-[var(--nova-danger)]"}`}>
                      {sinal(c.rendido)}{brl(Math.abs(c.rendido))} <span className="text-[var(--nova-ink-faint)] font-normal">({sinal(pct)}{Math.abs(pct).toFixed(1).replace(".", ",")}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </CartaoGrafico>
        )}
      </div>
    </div>
  );
}
