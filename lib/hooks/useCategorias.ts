"use client";

import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import type { Categoria } from "../tipos";

export function useCategorias() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("categorias").select("*").order("nome");
      if (data) setCategorias(data);
    })();
  }, []);

  return { categorias };
}
