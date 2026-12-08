"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CRITERIOS_ORDEM, ORDEM_PADRAO, proximaOrdem, type OrdemParcelamentos } from "../../lib/parcelamentos";

/** Ícone discreto ao lado da busca de parcelamentos que abre um menu de ordenação. */
export function OrdemParcelamentosClassico({ ordem, aoMudar }: { ordem: OrdemParcelamentos; aoMudar: (o: OrdemParcelamentos) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // O card do Extrato corta o que vaza (overflow-hidden) e tem will-change: transform,
  // então o menu vai para o body, posicionado pelo botão.
  const [posicao, setPosicao] = useState<{ top: number; right: number } | null>(null);
  const abrirFechar = () => {
    if (aberto) { setAberto(false); return; }
    const r = ref.current?.getBoundingClientRect();
    if (r) setPosicao({ top: r.bottom + 6, right: window.innerWidth - r.right });
    setAberto(true);
  };
  const personalizada = ordem.criterio !== ORDEM_PADRAO.criterio || ordem.direcao !== ORDEM_PADRAO.direcao;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!ref.current?.contains(alvo) && !menuRef.current?.contains(alvo)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    const fechar = () => setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [aberto]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={abrirFechar}
        aria-label="Ordenar parcelamentos"
        aria-haspopup="menu"
        aria-expanded={aberto}
        title="Ordenar"
        className={`relative p-2 rounded-lg transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 ${aberto || personalizada ? "text-gray-700 dark:text-gray-200" : "text-gray-400"}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /></svg>
        {personalizada && <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-blue-500" />}
      </button>
      {posicao && createPortal(
      <div
        ref={menuRef}
        role="menu"
        aria-hidden={!aberto}
        style={{ position: "fixed", top: posicao.top, right: posicao.right }}
        className={`z-50 w-56 p-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-lg origin-top-right transition duration-150 ease-out ${
          aberto ? "opacity-100 scale-100 visible" : "opacity-0 scale-95 invisible"
        }`}
      >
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
              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-sm transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 ${
                ativo ? "font-bold text-blue-600 dark:text-blue-400" : "font-medium text-gray-600 dark:text-gray-300"
              }`}
            >
              <span>{c.rotulo}</span>
              {ativo && <span className="text-xs">{ordem.direcao === "asc" ? "↑" : "↓"}</span>}
            </button>
          );
        })}
        <p className="px-3 pt-1.5 pb-1 mt-1 text-[11px] font-medium text-gray-400 border-t border-gray-100 dark:border-gray-700">Clique de novo para inverter. Volta ao padrão no próximo login.</p>
      </div>,
      document.body
      )}
    </div>
  );
}
