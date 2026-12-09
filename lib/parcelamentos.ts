/**
 * Parcelamentos do Dashboard (Clássica e Nova).
 *
 * `agruparParcelamentos` é a mesma regra do Dashboard Clássico: agrupa os
 * lançamentos com descrição "... (i/N)" pelo criado_em do lote de insert
 * (todas as parcelas de um parcelamento são gravadas numa única chamada e
 * compartilham o criado_em) e ignora o filtro de período.
 *
 * "Em aberto" = ainda tem parcela com data a partir do 1º dia do mês atual,
 * ou seja, alguma parcela ainda vai cair numa fatura deste mês em diante.
 */

type Linha = {
  id?: string;
  descricao?: string | null;
  tipo?: string;
  data: string;
  valor: number | string;
  criado_em?: string | null;
  autor_nome?: string | null;
  categorias?: { nome?: string | null } | null;
  conta_origem?: { nome?: string | null; banco_vinculado?: { banco?: string | null; nome?: string | null } | null } | null;
};

export type GrupoParcelamento<T extends Linha = Linha> = {
  id: string;
  descricaoBase: string;
  totalParcelas: number;
  categoriaNome: string;
  contaNome: string;
  bancoNome: string;
  autor_nome: string;
  itens: T[];
  valorTotal: number;
  primeiraData: string;
  /** Parcelas com data a partir do início do mês de referência. */
  parcelasRestantes: number;
  valorRestante: number;
  /** Data da próxima parcela (a partir do início do mês de referência), se houver. */
  proximaData: string | null;
  emAberto: boolean;
};

const REGEX_PARCELA = /^(.*) \((\d+)\/(\d+)\)$/;

/** "YYYY-MM-01" do mês da data informada (data local). */
export function inicioDoMes(hoje: Date): string {
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-01`;
}

export function numeroDaParcela(descricao: string | null | undefined): string | undefined {
  return descricao?.match(/\((\d+\/\d+)\)$/)?.[1];
}

export function agruparParcelamentos<T extends Linha>(
  transacoes: T[],
  opcoes: { usuarios?: string[]; hoje?: Date } = {}
): GrupoParcelamento<T>[] {
  const referencia = inicioDoMes(opcoes.hoje ?? new Date());
  const grupos: Record<string, { id: string; descricaoBase: string; totalParcelas: number; categoriaNome: string; contaNome: string; bancoNome: string; autor_nome: string; itens: T[] }> = {};
  transacoes.forEach((t) => {
    if (t.tipo === "transferencia") return;
    const m = t.descricao?.match(REGEX_PARCELA);
    if (!m) return;
    const chave = String(t.criado_em);
    if (!grupos[chave]) {
      grupos[chave] = {
        id: chave,
        descricaoBase: m[1],
        totalParcelas: Number(m[3]),
        categoriaNome: t.categorias?.nome || "Sem categoria",
        contaNome: t.conta_origem?.nome || "—",
        bancoNome: t.conta_origem?.banco_vinculado?.banco || t.conta_origem?.banco_vinculado?.nome || "",
        autor_nome: t.autor_nome || "Usuário",
        itens: [],
      };
    }
    grupos[chave].itens.push(t);
  });

  return Object.values(grupos)
    .map((g) => {
      const itens = [...g.itens].sort((a, b) => a.data.localeCompare(b.data));
      const restantes = itens.filter((t) => t.data >= referencia);
      return {
        ...g,
        itens,
        valorTotal: itens.reduce((acc, t) => acc + Number(t.valor), 0),
        primeiraData: itens[0]?.data || "",
        parcelasRestantes: restantes.length,
        valorRestante: restantes.reduce((acc, t) => acc + Number(t.valor), 0),
        proximaData: restantes[0]?.data ?? null,
        emAberto: restantes.length > 0,
      };
    })
    .filter((g) => !opcoes.usuarios || g.autor_nome === "Família" || opcoes.usuarios.includes(g.autor_nome))
    .sort((a, b) => b.primeiraData.localeCompare(a.primeiraData));
}

/** Aplica o parâmetro "parcelamentos_apenas_abertos". */
export function filtrarAbertos<G extends { emAberto: boolean }>(grupos: G[], apenasAbertos: boolean): G[] {
  return apenasAbertos ? grupos.filter((g) => g.emAberto) : grupos;
}

/** Lê o valor salvo em `parametros` (boolean ou string). Padrão: desligado. */
export function lerApenasAbertos(valor: unknown): boolean {
  return valor === true || valor === "true";
}

/* ---------- Ordenação (escolha vale só na sessão do navegador) ---------- */

export type CriterioOrdem = "recentes" | "valorTotal" | "valorParcela" | "totalParcelas" | "restantes" | "proxima";
export type DirecaoOrdem = "asc" | "desc";
export type OrdemParcelamentos = { criterio: CriterioOrdem; direcao: DirecaoOrdem };

export const ORDEM_PADRAO: OrdemParcelamentos = { criterio: "recentes", direcao: "desc" };

export const CRITERIOS_ORDEM: { valor: CriterioOrdem; rotulo: string; direcaoInicial: DirecaoOrdem }[] = [
  { valor: "recentes", rotulo: "Mais recentes", direcaoInicial: "desc" },
  { valor: "valorTotal", rotulo: "Valor total", direcaoInicial: "desc" },
  { valor: "valorParcela", rotulo: "Valor da parcela", direcaoInicial: "desc" },
  { valor: "totalParcelas", rotulo: "Quantidade de parcelas", direcaoInicial: "desc" },
  { valor: "restantes", rotulo: "Parcelas restantes", direcaoInicial: "desc" },
  { valor: "proxima", rotulo: "Próxima parcela", direcaoInicial: "asc" },
];

type Ordenavel = { id: string; valorTotal: number; totalParcelas: number; primeiraData: string; itens: { data: string; valor: number | string }[] };

/** Completa um grupo (ex.: o do Clássico) com parcelas restantes, valor restante, próxima data e "em aberto". */
export function resumirGrupo<G extends { itens: { data: string; valor: number | string }[] }>(g: G, hoje: Date = new Date()) {
  const referencia = inicioDoMes(hoje);
  const restantes = g.itens.filter((t) => t.data >= referencia);
  return {
    ...g,
    parcelasRestantes: restantes.length,
    valorRestante: restantes.reduce((acc, t) => acc + Number(t.valor), 0),
    proximaData: restantes[0]?.data ?? null,
    emAberto: restantes.length > 0,
  };
}

/** Valor de uma parcela: a próxima a vencer, ou a última se já estiver quitado. */
export function valorDaParcela(g: { itens: { data: string; valor: number | string }[]; proximaData?: string | null }): number {
  const alvo = (g.proximaData && g.itens.find((t) => t.data === g.proximaData)) || g.itens[g.itens.length - 1];
  return alvo ? Number(alvo.valor) : 0;
}

export function ordenarParcelamentos<G extends Ordenavel & { parcelasRestantes: number; proximaData: string | null }>(grupos: G[], ordem: OrdemParcelamentos): G[] {
  const sinal = ordem.direcao === "asc" ? 1 : -1;
  const chave = (g: G): number | string => {
    switch (ordem.criterio) {
      case "valorTotal": return g.valorTotal;
      case "valorParcela": return valorDaParcela(g);
      case "totalParcelas": return g.totalParcelas;
      case "restantes": return g.parcelasRestantes;
      // Quitados (sem próxima parcela) vão sempre para o fim.
      case "proxima": return g.proximaData ?? "";
      default: return g.primeiraData;
    }
  };
  return [...grupos].sort((a, b) => {
    if (ordem.criterio === "proxima" && !a.proximaData !== !b.proximaData) return a.proximaData ? -1 : 1;
    const ka = chave(a), kb = chave(b);
    const cmp = typeof ka === "number" && typeof kb === "number" ? ka - kb : String(ka).localeCompare(String(kb));
    // Empate: mais recente primeiro, depois id (ordem estável).
    return cmp * sinal || b.primeiraData.localeCompare(a.primeiraData) || a.id.localeCompare(b.id);
  });
}

const CHAVE_SESSAO = "financeirovh:ordem-parcelamentos";

/** Lê a ordem guardada só nesta sessão do navegador (sessionStorage). */
export function lerOrdemDaSessao(): OrdemParcelamentos {
  try {
    const bruto = typeof window !== "undefined" ? window.sessionStorage.getItem(CHAVE_SESSAO) : null;
    if (!bruto) return ORDEM_PADRAO;
    const o = JSON.parse(bruto);
    if (CRITERIOS_ORDEM.some((c) => c.valor === o?.criterio) && (o?.direcao === "asc" || o?.direcao === "desc")) return o;
  } catch {
    // sessionStorage indisponível ou valor inválido
  }
  return ORDEM_PADRAO;
}

export function salvarOrdemNaSessao(ordem: OrdemParcelamentos) {
  try {
    window.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(ordem));
  } catch {
    // ignora
  }
}

/** Ao entrar de novo no app, a ordem volta ao padrão. */
export function limparOrdemDaSessao() {
  try {
    window.sessionStorage.removeItem(CHAVE_SESSAO);
  } catch {
    // ignora
  }
}

/** Clicar no critério já escolhido inverte a direção; um critério novo começa na direção dele. */
export function proximaOrdem(atual: OrdemParcelamentos, criterio: CriterioOrdem): OrdemParcelamentos {
  if (atual.criterio === criterio) return { criterio, direcao: atual.direcao === "asc" ? "desc" : "asc" };
  return { criterio, direcao: CRITERIOS_ORDEM.find((c) => c.valor === criterio)?.direcaoInicial ?? "desc" };
}
