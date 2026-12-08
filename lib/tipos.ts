/**
 * Nomes para as linhas que vêm do Supabase.
 *
 * O cliente do Supabase do app não usa tipos gerados do banco, então toda
 * consulta devolve linhas sem tipo. Em vez de espalhar `any` pelo código,
 * cada tipo de registro tem um nome aqui. Isso deixa claro o que cada
 * variável guarda e concentra o "sem tipo" num lugar só.
 *
 * Para tipar de verdade, troque o alias pela interface com os campos (ou
 * pelos tipos gerados com `supabase gen types typescript`) e corrija o que
 * o `tsc` apontar.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

/** Linha qualquer do banco, quando não há um tipo mais específico. */
export type Linha = any;

/** Tabela `transacoes` (com os joins de categoria e contas). */
export type Transacao = any;
/** Tabela `contas` (formas de pagamento: débito, crédito, PIX, dinheiro). */
export type Conta = any;
/** Tabela `contas_bancarias`. */
export type Banco = any;
/** Tabela `categorias`. */
export type Categoria = any;
/** Tabela `contas_fixas`. */
export type ContaFixa = any;
/** Ocorrência mensal de uma conta fixa. */
export type OcorrenciaContaFixa = any;
/** Tabela `assinaturas`. */
export type Assinatura = any;
/** Tabela `caixinhas` (investimentos). */
export type Caixinha = any;
/** Movimento de uma caixinha (aporte, resgate, rendimento). */
export type MovimentoCaixinha = any;
/** Valor de um parâmetro salvo em `parametros`. */
export type ValorParametro = any;
