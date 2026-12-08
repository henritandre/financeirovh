"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Surface } from "../_ui/Surface";
import { LinhaExtrato } from "./Extrato";
import { brl } from "../_lib/formatar";
import { prefereMenosMovimento } from "../../ui/spring";
import { agruparParcelamentos, filtrarAbertos, lerOrdemDaSessao, numeroDaParcela, ordenarParcelamentos, ORDEM_PADRAO, salvarOrdemNaSessao, type GrupoParcelamento, type OrdemParcelamentos } from "../../../lib/parcelamentos";
import { BotaoOrdemParcelamentos } from "./OrdemParcelamentos";
import { casaBuscaGrupo, filtrarPorBusca, type LancamentoBuscavel } from "../../../lib/buscaLancamentos";

type Lanc = LancamentoBuscavel & { id: string; data: string; descricao: string; tipo: string; criado_em?: string | null; autor_nome?: string | null };
type Face = "lancamentos" | "parcelamentos";

const PASSO_RESULTADOS = 30;
const PASSO_PARCELAMENTOS = 6;

/**
 * Card de "Últimos lançamentos" que vira (flip no eixo vertical, da direita
 * para a esquerda) para mostrar os parcelamentos. A lupa busca na face que
 * estiver visível: lançamentos de todos os meses ou parcelamentos.
 */
export function PainelLancamentos<T extends Lanc>({
  ultimos,
  todas,
  apenasAbertos,
  onAbrir,
  mapPerfis,
}: {
  /** Lançamentos do mês (sem busca). */
  ultimos: T[];
  /** Todas as transações, para a busca e os parcelamentos. */
  todas: T[];
  apenasAbertos: boolean;
  onAbrir: (t: T) => void;
  mapPerfis: Record<string, string>;
}) {
  const [face, setFace] = useState<Face>("lancamentos");
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(PASSO_RESULTADOS);
  const [limiteParcelamentos, setLimiteParcelamentos] = useState(PASSO_PARCELAMENTOS);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [destino, setDestino] = useState<Face | null>(null);
  const caixaRef = useRef<HTMLDivElement>(null);
  const rotorRef = useRef<HTMLDivElement>(null);
  const versoRef = useRef<HTMLDivElement>(null);
  const rastroRef = useRef<HTMLDivElement>(null);
  const virando = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const buscando = busca.trim() !== "";

  const resultados = useMemo(() => (buscando ? filtrarPorBusca(todas, busca) : []), [todas, busca, buscando]);
  const [ordem, setOrdem] = useState<OrdemParcelamentos>(ORDEM_PADRAO);
  // A ordem vem do sessionStorage depois de montar (no servidor não existe).
  useEffect(() => {
    const salva = lerOrdemDaSessao();
    if (salva !== ORDEM_PADRAO) queueMicrotask(() => setOrdem(salva));
  }, []);
  const mudarOrdem = (o: OrdemParcelamentos) => {
    setOrdem(o);
    salvarOrdemNaSessao(o);
  };
  const grupos = useMemo(() => ordenarParcelamentos(filtrarAbertos(agruparParcelamentos(todas), apenasAbertos), ordem), [todas, apenasAbertos, ordem]);
  const gruposVisiveis = useMemo(() => (buscando ? grupos.filter((g) => casaBuscaGrupo(g, busca)) : grupos), [grupos, busca, buscando]);

  useEffect(() => {
    if (buscaAberta) inputRef.current?.focus();
  }, [buscaAberta]);

  const virarPara = async (para: Face) => {
    if (para === face || virando.current) return;
    setLimite(PASSO_RESULTADOS);
    const caixa = caixaRef.current;
    if (!caixa || prefereMenosMovimento() || typeof caixa.animate !== "function") {
      setFace(para);
      return;
    }
    virando.current = true;
    const alturaAntes = caixa.getBoundingClientRect().height;
    // Monta as duas faces: a atual na frente e o destino no verso (girado 180°).
    flushSync(() => setDestino(para));
    const rotor = rotorRef.current;
    const verso = versoRef.current;
    if (!rotor || !verso) {
      flushSync(() => { setFace(para); setDestino(null); });
      virando.current = false;
      return;
    }
    const alturaDepois = verso.getBoundingClientRect().height;
    // Perspectiva proporcional ao tamanho do card, para um card alto não distorcer.
    caixa.style.perspective = `${Math.max(1800, Math.max(alturaAntes, alturaDepois) * 3)}px`;
    // Ida para Parcelamentos: a borda direita vem para frente e cruza para a esquerda. Volta: o contrário.
    const fim = para === "parcelamentos" ? -180 : 180;
    const tempo = { duration: 620, easing: "cubic-bezier(0.45, 0, 0.2, 1)" };
    // Rastro de cor: um brilho desfocado por trás que acende no meio do giro e fica
    // para trás do lado de onde a borda veio, girando as cores.
    const lado = para === "parcelamentos" ? 1 : -1;
    rastroRef.current?.animate(
      [
        { opacity: 0, transform: "translateX(0) scale(0.9)", filter: "blur(26px) hue-rotate(0deg)" },
        { opacity: 0.85, transform: `translateX(${lado * 18}px) scale(1.04)`, filter: "blur(30px) hue-rotate(120deg)", offset: 0.5 },
        { opacity: 0, transform: `translateX(${lado * 36}px) scale(0.96)`, filter: "blur(36px) hue-rotate(240deg)" },
      ],
      { duration: 760, easing: "ease-out" }
    );
    try {
      await Promise.all([
        rotor.animate([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${fim}deg)` }], { ...tempo, fill: "forwards" }).finished,
        caixa.animate([{ height: `${alturaAntes}px` }, { height: `${alturaDepois}px` }], tempo).finished,
      ]);
    } catch {
      // animação interrompida: só termina a troca
    }
    flushSync(() => {
      setFace(para);
      setDestino(null);
    });
    rotor.getAnimations().forEach((a) => a.cancel());
    caixa.style.perspective = "";
    virando.current = false;
  };

  const fecharBusca = () => {
    setBusca("");
    setBuscaAberta(false);
    setLimite(PASSO_RESULTADOS);
  };

  const conteudoDa = (f: Face) =>
    f === "lancamentos" ? (
      <ListaLancamentos itens={buscando ? resultados : ultimos} limite={buscando ? limite : undefined} onMais={() => setLimite((l) => l + PASSO_RESULTADOS)} vazio={buscando ? "Nenhum lançamento encontrado." : "Nada lançado neste mês."} onAbrir={onAbrir} mapPerfis={mapPerfis} />
    ) : (
      <ListaParcelamentos
        grupos={gruposVisiveis}
        limite={buscando ? undefined : limiteParcelamentos}
        onMais={() => setLimiteParcelamentos((l) => l + PASSO_PARCELAMENTOS)}
        vazio={buscando ? "Nenhum parcelamento encontrado." : apenasAbertos ? "Nenhum parcelamento em aberto." : "Nenhum parcelamento ainda."}
        expandidoId={expandidoId}
        onExpandir={(id) => setExpandidoId((atual) => (atual === id ? null : id))}
        onAbrir={onAbrir}
      />
    );

  // Durante o giro o cabeçalho já mostra a face de destino.
  const faceAlvo = destino ?? face;
  const titulo = faceAlvo === "parcelamentos" ? "Parcelamentos" : buscando ? "Lançamentos encontrados" : "Últimos lançamentos";

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
        <h2 className="text-[15px] font-semibold tracking-tight text-[var(--nova-ink)]">{titulo}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => (buscaAberta ? fecharBusca() : setBuscaAberta(true))}
            aria-label={buscaAberta ? "Fechar busca" : "Buscar"}
            aria-expanded={buscaAberta}
            title={buscaAberta ? "Fechar busca" : "Buscar"}
            className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors duration-150 hover:bg-[var(--nova-ink-hairline)] ${
              buscaAberta ? "text-[var(--nova-ink)]" : "text-[var(--nova-ink-faint)]"
            }`}
            style={{ touchAction: "manipulation" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          {faceAlvo === "parcelamentos" && <BotaoOrdemParcelamentos ordem={ordem} aoMudar={mudarOrdem} />}
          <button
            type="button"
            onClick={() => virarPara(face === "lancamentos" ? "parcelamentos" : "lancamentos")}
            className="nova-text-link text-[var(--nova-accent)] px-1"
          >
            {faceAlvo === "lancamentos" ? "Parcelamentos" : "Lançamentos"}
          </button>
        </div>
      </div>

      <div className={`nova-busca ${buscaAberta ? "nova-busca-aberta" : ""}`} aria-hidden={!buscaAberta}>
        <div className="nova-busca-conteudo">
          <div className="relative mb-2.5">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--nova-ink-faint)] pointer-events-none" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              value={busca}
              tabIndex={buscaAberta ? 0 : -1}
              onChange={(e) => {
                setBusca(e.target.value);
                setLimite(PASSO_RESULTADOS);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") fecharBusca();
              }}
              placeholder={faceAlvo === "parcelamentos" ? "Buscar parcelamento" : "Descrição, valor, banco ou categoria"}
              aria-label={faceAlvo === "parcelamentos" ? "Buscar parcelamento" : "Buscar lançamentos"}
              className="nova-busca-campo w-full h-10 rounded-xl pl-10 pr-3 text-[14px] text-[var(--nova-ink)] placeholder:text-[var(--nova-ink-faint)] [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
          {buscando && (
            <p className="px-1 -mt-1 mb-2.5 text-[12px] text-[var(--nova-ink-faint)]">
              {face === "parcelamentos"
                ? `${gruposVisiveis.length} ${gruposVisiveis.length === 1 ? "parcelamento" : "parcelamentos"}`
                : `${resultados.length} ${resultados.length === 1 ? "lançamento" : "lançamentos"} em todos os meses`}
            </p>
          )}
        </div>
      </div>

      <div ref={caixaRef} className={`relative isolate ${destino ? `nova-flip-ativo ${destino === "lancamentos" ? "nova-flip-volta" : ""}` : ""}`}>
        <div ref={rastroRef} className="nova-flip-rastro" aria-hidden="true" />
        <div ref={rotorRef} className="nova-flip-rotor">
          <div className="nova-flip-face">
            <Surface className="overflow-hidden">{conteudoDa(face)}</Surface>
          </div>
          {destino && (
            <div ref={versoRef} className="nova-flip-face nova-flip-verso">
              <Surface className="overflow-hidden">{conteudoDa(destino)}</Surface>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ListaLancamentos<T extends Lanc>({
  itens,
  limite,
  onMais,
  vazio,
  onAbrir,
  mapPerfis,
}: {
  itens: T[];
  limite?: number;
  onMais: () => void;
  vazio: string;
  onAbrir: (t: T) => void;
  mapPerfis: Record<string, string>;
}) {
  const visiveis = limite ? itens.slice(0, limite) : itens;
  return (
    <>
      {itens.length === 0 && <p className="text-center py-8 text-sm text-[var(--nova-ink-faint)]">{vazio}</p>}
      {visiveis.map((t, i) => (
        <LinhaExtrato key={t.id} t={t} primeira={i === 0} onAbrir={(x) => onAbrir(x as T)} foto={mapPerfis[t.autor_nome || ""]} />
      ))}
      {limite !== undefined && itens.length > limite && (
        <button type="button" onClick={onMais} className="w-full py-3 text-[13px] font-semibold text-[var(--nova-accent)] border-t border-[var(--nova-ink-hairline)] hover:bg-[var(--nova-ink-hairline)] transition-colors">
          Mostrar mais ({itens.length - limite})
        </button>
      )}
    </>
  );
}

function ListaParcelamentos<T extends Lanc>({
  grupos,
  limite,
  onMais,
  vazio,
  expandidoId,
  onExpandir,
  onAbrir,
}: {
  grupos: GrupoParcelamento<T>[];
  limite?: number;
  onMais: () => void;
  vazio: string;
  expandidoId: string | null;
  onExpandir: (id: string) => void;
  onAbrir: (t: T) => void;
}) {
  if (grupos.length === 0) return <p className="text-center py-8 text-sm text-[var(--nova-ink-faint)]">{vazio}</p>;
  return (
    <>
      {(limite ? grupos.slice(0, limite) : grupos).map((g, i) => {
        const aberto = expandidoId === g.id;
        const pagas = g.itens.length - g.parcelasRestantes;
        const progresso = g.totalParcelas > 0 ? Math.min(1, pagas / g.totalParcelas) : 1;
        return (
          <div key={g.id} className={i === 0 ? "" : "border-t border-[var(--nova-ink-hairline)]"}>
            <button
              type="button"
              onClick={() => onExpandir(g.id)}
              aria-expanded={aberto}
              className="w-full text-left px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--nova-ink-hairline)]"
              style={{ touchAction: "manipulation" }}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium text-[var(--nova-ink)] truncate" style={{ letterSpacing: "-0.01em" }}>
                    {g.descricaoBase}
                  </p>
                  <p className="text-[13px] text-[var(--nova-ink-faint)] truncate">
                    {g.categoriaNome} · {g.contaNome}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[15px] font-semibold text-[var(--nova-ink)]">{brl(g.valorTotal)}</p>
                  <p className="text-[12px] text-[var(--nova-ink-faint)]">
                    {g.emAberto ? `faltam ${brl(g.valorRestante)}` : "quitado"}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="h-1 flex-1 rounded-full bg-[var(--nova-ink-hairline)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${g.emAberto ? "bg-[var(--nova-accent)]" : "bg-[var(--nova-success)]"}`}
                    style={{ width: `${progresso * 100}%` }}
                  />
                </div>
                <span className="text-[12px] tabular-nums text-[var(--nova-ink-faint)] shrink-0">
                  {pagas} de {g.totalParcelas}
                  {g.itens.length < g.totalParcelas ? " · incompleto" : ""}
                </span>
              </div>
            </button>
            <div className={`nova-expansivel ${aberto ? "nova-expansivel-aberto" : ""}`}>
              <div className="nova-expansivel-conteudo">
                <div className="px-3 pb-3 space-y-1">
                  {g.itens.map((t) => {
                    const futura = !!g.proximaData && t.data >= g.proximaData;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        tabIndex={aberto ? 0 : -1}
                        onClick={() => onAbrir(t)}
                        className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--nova-ink-hairline)] transition-colors"
                      >
                        <span className="flex items-center gap-3 text-[13px]">
                          <span className="w-12 tabular-nums text-[var(--nova-ink-faint)]">{numeroDaParcela(t.descricao)}</span>
                          <span className={futura ? "text-[var(--nova-ink)]" : "text-[var(--nova-ink-faint)]"}>
                            {new Date(t.data + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "2-digit" })}
                          </span>
                        </span>
                        <span className={`text-[14px] font-semibold tabular-nums ${futura ? "text-[var(--nova-ink)]" : "text-[var(--nova-ink-faint)]"}`}>{brl(Number(t.valor))}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {limite !== undefined && grupos.length > limite && (
        <button type="button" onClick={onMais} className="w-full py-3 text-[13px] font-semibold text-[var(--nova-accent)] border-t border-[var(--nova-ink-hairline)] hover:bg-[var(--nova-ink-hairline)] transition-colors">
          Mostrar mais ({grupos.length - limite})
        </button>
      )}
    </>
  );
}
