/**
 * Busca de lançamentos do Dashboard (Clássica e Nova).
 *
 * O texto digitado é quebrado em palavras; cada palavra precisa aparecer em
 * algum campo do lançamento (descrição, categoria, banco, forma de pagamento,
 * autor) ou no valor. Ignora maiúsculas e acentos.
 *
 * Palavras numéricas ("45", "45,90", "1.234,56", "R$ 32") casam com o valor:
 * "45" acha 45,00, 45,90 e 145,00; "45,9" acha 45,90.
 */

type ContaLike = {
  nome?: string | null;
  tipo?: string | null;
  banco_vinculado?: { banco?: string | null; nome?: string | null } | null;
} | null | undefined;

export type LancamentoBuscavel = {
  descricao?: string | null;
  valor: number | string;
  tipo?: string;
  autor_nome?: string | null;
  categorias?: { nome?: string | null } | null;
  conta_origem?: ContaLike;
  conta_destino?: ContaLike;
};

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Palavras da busca, já normalizadas. "R$" solto é descartado. */
export function termosDaBusca(busca: string): string[] {
  return normalizar(busca)
    .replace(/r\$/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

const NUMERICO = /^[\d.,]+$/;

function textosDaConta(c: ContaLike): string[] {
  if (!c) return [];
  const out = [c.nome, c.banco_vinculado?.banco, c.banco_vinculado?.nome];
  if (c.tipo === "dinheiro") out.push("dinheiro");
  if (c.tipo === "credito") out.push("cartao credito fatura");
  return out.filter((x): x is string => !!x);
}

/** Formas do valor que a busca numérica compara: "1234.5" vira "1234,50", "1.234,50" e "1234.50". */
export function formasDoValor(valor: number | string): string[] {
  const n = Number(valor);
  if (!Number.isFinite(n)) return [];
  const fixo = Math.abs(n).toFixed(2);
  const [inteiro, centavos] = fixo.split(".");
  const milhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return [`${inteiro},${centavos}`, `${milhar},${centavos}`, fixo];
}

function casaNumero(termo: string, formas: string[]): boolean {
  // "45." ou "45," no meio da digitação: ignora o separador solto.
  const t = termo.replace(/[.,]$/, "");
  if (!t) return true;
  return formas.some((f) => f.includes(t));
}

export function textoDoLancamento(t: LancamentoBuscavel): string {
  const partes = [
    t.descricao,
    t.categorias?.nome,
    t.autor_nome,
    t.tipo === "transferencia" ? "transferencia" : t.tipo,
    ...textosDaConta(t.conta_origem),
    ...textosDaConta(t.conta_destino),
  ];
  return normalizar(partes.filter(Boolean).join(" "));
}

export function casaBusca(t: LancamentoBuscavel, termos: string[]): boolean {
  if (termos.length === 0) return true;
  const texto = textoDoLancamento(t);
  const formas = formasDoValor(t.valor);
  return termos.every((termo) => texto.includes(termo) || (NUMERICO.test(termo) && casaNumero(termo, formas)));
}

export function filtrarPorBusca<T extends LancamentoBuscavel>(transacoes: T[], busca: string): T[] {
  const termos = termosDaBusca(busca);
  if (termos.length === 0) return transacoes;
  return transacoes.filter((t) => casaBusca(t, termos));
}

/**
 * Para parcelamentos: casa se o grupo (descrição base, categoria, conta, banco,
 * valor total) ou qualquer uma das parcelas casar.
 */
export function casaBuscaGrupo(
  g: { descricaoBase: string; categoriaNome: string; contaNome: string; bancoNome?: string; autor_nome?: string; valorTotal: number; itens: LancamentoBuscavel[] },
  busca: string
): boolean {
  const termos = termosDaBusca(busca);
  if (termos.length === 0) return true;
  const texto = normalizar([g.descricaoBase, g.categoriaNome, g.contaNome, g.bancoNome, g.autor_nome].filter(Boolean).join(" "));
  const formasTotal = formasDoValor(g.valorTotal);
  const grupoCasa = termos.every((termo) => texto.includes(termo) || (NUMERICO.test(termo) && casaNumero(termo, formasTotal)));
  return grupoCasa || g.itens.some((t) => casaBusca(t, termos));
}
