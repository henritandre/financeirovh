"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";
import { buscarTodas } from "../buscarTodas";
import type { Transacao } from "../tipos";

export function useTransacoes() {
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    const { data } = await buscarTodas(() =>
      supabase
        .from("transacoes")
        .select(
          "*, categorias(nome), conta_origem:contas!conta_id(*, banco_vinculado:contas_bancarias(*)), conta_destino:contas!conta_destino_id(*, banco_vinculado:contas_bancarias(*))"
        )
        .order("data", { ascending: false })
        .order("criado_em", { ascending: false })
        .order("id")
    );
    if (data) setTransacoes(data);
    setCarregando(false);
  }, []);

  useEffect(() => {
    // Carga inicial dos dados: o setState acontece depois do await da consulta.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recarregar();
  }, [recarregar]);

  return { transacoes, carregando, recarregar };
}
