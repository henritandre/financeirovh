"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";
import { buscarTodas } from "../buscarTodas";

/**
 * Dados da Gestão de patrimônio: as mesmas consultas da Clássica.
 * Caixinhas e histórico vêm paginados (o histórico cresce a cada aporte e
 * rendimento e passaria do limite de 1000 linhas do Supabase).
 */
export function useInvestimentos() {
  const [caixinhas, setCaixinhas] = useState<any[]>([]);
  const [historico, setHistorico] = useState<any[]>([]);
  const [bancos, setBancos] = useState<any[]>([]);
  const [contasCorrentes, setContasCorrentes] = useState<any[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const [cx, hist, bc, ct] = await Promise.all([
      buscarTodas(() => supabase.from("caixinhas").select("*, banco:contas_bancarias(nome, banco, autor_nome)").order("criado_em", { ascending: false }).order("id")),
      buscarTodas(() => supabase.from("caixinhas_historico").select("id, caixinha_id, tipo, valor, data, descricao, transacao_id").order("data", { ascending: true }).order("id")),
      supabase.from("contas_bancarias").select("*").eq("ativo", true).order("nome"),
      supabase.from("contas").select("*, banco_vinculado:contas_bancarias(banco)").in("tipo", ["corrente", "dinheiro"]).eq("ativo", true).order("nome"),
    ]);
    if (cx.data) setCaixinhas(cx.data);
    if (hist.data) setHistorico(hist.data);
    if (bc.data) setBancos(bc.data);
    if (ct.data) setContasCorrentes(ct.data);
    const primeiroErro = cx.error || hist.error || bc.error || ct.error;
    setErro(primeiroErro ? primeiroErro.message || "erro desconhecido" : null);
    setCarregando(false);
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { caixinhas, historico, bancos, contasCorrentes, carregando, erro, recarregar };
}
