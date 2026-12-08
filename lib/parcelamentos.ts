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
