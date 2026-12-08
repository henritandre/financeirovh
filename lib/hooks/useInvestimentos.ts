"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";
import { buscarTodas } from "../buscarTodas";
import type { Banco, Caixinha, Conta, MovimentoCaixinha } from "../tipos";

/**
 * Dados da Gestão de patrimônio: as mesmas consultas da Clássica.
 * Caixinhas e histórico vêm paginados (o histórico cresce a cada aporte e
 * rendimento e passaria do limite de 1000 linhas do Supabase).
 */
export function useInvestimentos() {
  const [caixinhas, setCaixinhas] = useState<Caixinha[]>([]);
  const [historico, setHistorico] = useState<MovimentoCaixinha[]>([]);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [contasCorrentes, setContasCorrentes] = useState<Conta[]>([]);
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
    // Carga inicial dos dados: o setState acontece depois do await da consulta.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recarregar();
  }, [recarregar]);

  return { caixinhas, historico, bancos, contasCorrentes, carregando, erro, recarregar };
}
