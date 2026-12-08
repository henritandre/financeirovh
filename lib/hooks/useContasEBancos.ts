"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";
import type { Banco, Conta } from "../tipos";

export function useContasEBancos() {
  const [contas, setContas] = useState<Conta[]>([]);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    const { data: c } = await supabase.from("contas").select("*, banco_vinculado:contas_bancarias(*)").order("nome");
    const { data: b } = await supabase.from("contas_bancarias").select("*").order("nome");
    if (c) setContas(c);
    if (b) setBancos(b);
    setCarregando(false);
  }, []);

  useEffect(() => {
    // Carga inicial dos dados: o setState acontece depois do await da consulta.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recarregar();
  }, [recarregar]);

  return { contas, bancos, carregando, recarregar };
}
