"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Surface } from "../_ui/Surface";
import { LinhaExtrato } from "./Extrato";
import { brl } from "../_lib/formatar";
import { prefereMenosMovimento } from "../../ui/spring";
import { agruparParcelamentos, filtrarAbertos, numeroDaParcela, type GrupoParcelamento } from "../../../lib/parcelamentos";
import { casaBuscaGrupo, filtrarPorBusca, type LancamentoBuscavel } from "../../../lib/buscaLancamentos";

type Lanc = LancamentoBuscavel & { id: string; data: string; descricao: string; tipo: string; criado_em?: string | null; autor_nome?: string | null };
type Face = "lancamentos" | "parcelamentos";

const PASSO_RESULTADOS = 30;
const PERSPECTIVA = "perspective(1400px)";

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
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const cartaoRef = useRef<HTMLDivElement>(null);
  const virando = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const buscando = busca.trim() !== "";

  const resultados = useMemo(() => (buscando ? filtrarPorBusca(todas, busca) : []), [todas, busca, buscando]);
  const grupos = useMemo(() => filtrarAbertos(agruparParcelamentos(todas), apenasAbertos), [todas, apenasAbertos]);
  const gruposVisiveis = useMemo(() => (buscando ? grupos.filter((g) => casaBuscaGrupo(g, busca)) : grupos), [grupos, busca, buscando]);

  useEffect(() => {
    if (buscaAberta) inputRef.current?.focus();
  }, [buscaAberta]);

  const virarPara = async (para: Face) => {
    if (para === face || virando.current) return;
    const el = cartaoRef.current;
    setLimite(PASSO_RESULTADOS);
    if (!el || prefereMenosMovimento() || typeof el.animate !== "function") {
      setFace(para);
      return;
    }
    virando.current = true;
    // Ida para Parcelamentos: a borda direita vem para frente e cruza para a esquerda (rotateY negativo).
    // Volta: o mesmo movimento ao contrário.
    const sentido = para === "parcelamentos" ? -1 : 1;
    try {
      const saida = el.animate(
        [
          { transform: `${PERSPECTIVA} rotateY(0deg)`, filter: "brightness(1)" },
          { transform: `${PERSPECTIVA} rotateY(${90 * sentido}deg)`, filter: "brightness(0.92)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.55, 0, 0.8, 0.35)", fill: "forwards" }
      );
      await saida.finished;
      flushSync(() => setFace(para));
      const entrada = el.animate(
        [
          { transform: `${PERSPECTIVA} rotateY(${-90 * sentido}deg)`, filter: "brightness(0.92)" },
          { transform: `${PERSPECTIVA} rotateY(${4 * sentido}deg)`, filter: "brightness(1)", offset: 0.75 },
          { transform: `${PERSPECTIVA} rotateY(0deg)`, filter: "brightness(1)" },
        ],
        { duration: 420, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" }
      );
      saida.cancel();
      await entrada.finished;
    } catch {
      setFace(para);
    } finally {
      virando.current = false;
    }
  };

  const fecharBusca = () => {
    setBusca("");
    setBuscaAberta(false);
    setLimite(PASSO_RESULTADOS);
  };

  const titulo = face === "parcelamentos" ? "Parcelamentos" : buscando ? "Lançamentos encontrados" : "Últimos lançamentos";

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
          <button
            type="button"
            onClick={() => virarPara(face === "lancamentos" ? "parcelamentos" : "lancamentos")}
            className="nova-text-link text-[var(--nova-accent)] px-1"
          >
            {face === "lancamentos" ? "Parcelamentos" : "Lançamentos"}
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
              placeholder={face === "parcelamentos" ? "Buscar parcelamento" : "Descrição, valor, banco ou categoria"}
              aria-label={face === "parcelamentos" ? "Buscar parcelamento" : "Buscar lançamentos"}
              className="w-full h-10 rounded-xl pl-10 pr-3 text-[14px] bg-[var(--nova-ink-hairline)] text-[var(--nova-ink)] placeholder:text-[var(--nova-ink-faint)] outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--nova-accent)_35%,transparent)] [&::-webkit-search-cancel-button]:hidden"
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

      <div ref={cartaoRef} className="nova-flip" style={{ transformOrigin: "50% 50%", backfaceVisibility: "hidden" }}>
        <Surface className="overflow-hidden">
          {face === "lancamentos" ? (
            <ListaLancamentos itens={buscando ? resultados : ultimos} limite={buscando ? limite : undefined} onMais={() => setLimite((l) => l + PASSO_RESULTADOS)} vazio={buscando ? "Nenhum lançamento encontrado." : "Nada lançado neste mês."} onAbrir={onAbrir} mapPerfis={mapPerfis} />
          ) : (
            <ListaParcelamentos
              grupos={gruposVisiveis}
              vazio={buscando ? "Nenhum parcelamento encontrado." : apenasAbertos ? "Nenhum parcelamento em aberto." : "Nenhum parcelamento ainda."}
              expandidoId={expandidoId}
              onExpandir={(id) => setExpandidoId((atual) => (atual === id ? null : id))}
              onAbrir={onAbrir}
            />
          )}
        </Surface>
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
  vazio,
  expandidoId,
  onExpandir,
  onAbrir,
}: {
  grupos: GrupoParcelamento<T>[];
  vazio: string;
  expandidoId: string | null;
  onExpandir: (id: string) => void;
  onAbrir: (t: T) => void;
}) {
  if (grupos.length === 0) return <p className="text-center py-8 text-sm text-[var(--nova-ink-faint)]">{vazio}</p>;
  return (
    <>
      {grupos.map((g, i) => {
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
    </>
  );
}
