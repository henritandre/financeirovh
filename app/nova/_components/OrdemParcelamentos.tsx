"use client";

import { useEffect, useRef, useState } from "react";
import { CRITERIOS_ORDEM, ORDEM_PADRAO, proximaOrdem, type OrdemParcelamentos } from "../../../lib/parcelamentos";

/** Botão discreto (ícone) que abre um menu pequeno para ordenar os parcelamentos. */
export function BotaoOrdemParcelamentos({ ordem, aoMudar }: { ordem: OrdemParcelamentos; aoMudar: (o: OrdemParcelamentos) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const personalizada = ordem.criterio !== ORDEM_PADRAO.criterio || ordem.direcao !== ORDEM_PADRAO.direcao;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-label="Ordenar parcelamentos"
        aria-haspopup="menu"
        aria-expanded={aberto}
        title="Ordenar"
        className={`relative h-8 w-8 rounded-full flex items-center justify-center transition-colors duration-150 hover:bg-[var(--nova-ink-hairline)] ${
          aberto || personalizada ? "text-[var(--nova-ink)]" : "text-[var(--nova-ink-faint)]"
        }`}
        style={{ touchAction: "manipulation" }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />
        </svg>
        {personalizada && <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--nova-accent)]" />}
      </button>
      <div role="menu" aria-hidden={!aberto} className={`nova-menu-ordem ${aberto ? "nova-menu-ordem-aberto" : ""}`}>
        {CRITERIOS_ORDEM.map((c) => {
          const ativo = ordem.criterio === c.valor;
          return (
            <button
              key={c.valor}
              type="button"
              role="menuitemradio"
              aria-checked={ativo}
              tabIndex={aberto ? 0 : -1}
              onClick={() => aoMudar(proximaOrdem(ordem, c.valor))}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-[13px] transition-colors hover:bg-[var(--nova-ink-hairline)] ${
                ativo ? "text-[var(--nova-ink)] font-semibold" : "text-[var(--nova-ink-soft)]"
              }`}
            >
              <span>{c.rotulo}</span>
              {ativo && (
                <svg className={`text-[var(--nova-accent)] transition-transform duration-200 ${ordem.direcao === "asc" ? "rotate-180" : ""}`} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-label={ordem.direcao === "asc" ? "crescente" : "decrescente"}>
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              )}
            </button>
          );
        })}
        <p className="px-3 pt-1.5 pb-1 text-[11px] text-[var(--nova-ink-faint)] border-t border-[var(--nova-ink-hairline)] mt-1">Toque de novo para inverter. Volta ao padrão no próximo login.</p>
      </div>
    </div>
  );
}
