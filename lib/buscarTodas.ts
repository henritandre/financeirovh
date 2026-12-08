import type { Linha } from "./tipos";

/**
 * O Supabase devolve no máximo 1000 linhas por consulta (max_rows da API).
 * Sem paginação, ao passar desse número as linhas do fim da ordenação somem
 * em silêncio, e saldos e faturas passam a ser calculados com dados faltando.
 *
 * `buscarTodas` repete a consulta em páginas com `.range()` até vir uma página
 * incompleta. `montar` precisa criar a consulta do zero a cada chamada e ter
 * uma ordenação estável (termine com `.order("id")`), para nenhuma linha
 * pular ou repetir entre páginas.
 */
export const TAMANHO_PAGINA = 1000;

type Pagina<T> = PromiseLike<{ data: T[] | null; error: { message?: string } | null }>;

export async function buscarTodas<T = Linha>(
  montar: () => { range: (de: number, ate: number) => Pagina<T> },
  tamanho: number = TAMANHO_PAGINA
): Promise<{ data: T[] | null; error: { message?: string } | null }> {
  const todas: T[] = [];
  for (let de = 0; ; de += tamanho) {
    const { data, error } = await montar().range(de, de + tamanho - 1);
    // Dados parciais repetiriam o problema: em erro, nada é devolvido.
    if (error) return { data: null, error };
    const pagina = data ?? [];
    todas.push(...pagina);
    if (pagina.length < tamanho) return { data: todas, error: null };
  }
}
