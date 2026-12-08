import { supabase } from "./supabase";
import type { Banco, Caixinha, MovimentoCaixinha } from "./tipos";

/**
 * Regras da Gestão de patrimônio (caixinhas), na mesma lógica da tela Clássica
 * (app/investimentos), num lugar só para a UI Nova e telas futuras.
 * A Clássica ainda tem a própria cópia e não foi alterada; o teste
 * tests/investimentos.test.cjs compara as duas.
 *
 * Como o saldo funciona (igual à Clássica):
 * - aporte: gera uma DESPESA no extrato ("Guardou: <caixinha>") e soma ao saldo;
 * - resgate: gera uma RECEITA no extrato ("Resgate: <caixinha>") e subtrai do saldo;
 * - rendimento: a pessoa digita o SALDO FINAL; o histórico grava só a diferença
 *   e não há lançamento no extrato;
 * - liquidar: zera o saldo com um "rendimento" negativo, sem lançamento no extrato.
 */

export type TipoAcao = "aporte" | "resgate" | "rendimento";

export const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Saldo abaixo disso é tratado como zero (mesma tolerância da Clássica). */
export const CENTAVO = 0.005;

export const autorDe = (c: { autor_nome?: string | null }) => c.autor_nome || "Usuário";

/** Pessoas que aparecem no filtro "Visão de": donos de caixinhas e bancos, mais quem está logado. */
export function usuariosDisponiveis(caixinhas: Caixinha[], bancos: Banco[], euMesmo: string): string[] {
  const autoresCaixinhas = caixinhas.map((c) => c.autor_nome || "Usuário");
  const autoresBancos = bancos.map((b) => b.autor_nome || "Usuário");
  return Array.from(new Set([...autoresCaixinhas, ...autoresBancos, euMesmo || "Usuário"].filter((n) => n && n !== "Família")));
}

export function resumoCaixinhas(caixinhasVisiveis: Caixinha[]) {
  const ativas = caixinhasVisiveis.filter((c) => c.ativo !== false);
  const arquivadas = caixinhasVisiveis.filter((c) => c.ativo === false);
  return {
    totalInvestido: ativas.reduce((acc, c) => acc + Number(c.saldo), 0),
    qtdArquivadas: arquivadas.length,
    saldoArquivadas: arquivadas.reduce((acc, c) => acc + Number(c.saldo), 0),
  };
}

const delta = (h: MovimentoCaixinha) => (h.tipo === "resgate" ? -Number(h.valor) : Number(h.valor));

/**
 * Evolução do patrimônio reconstruída a partir do histórico:
 * aporte entra, resgate sai, rendimento é variação (pode ser negativa).
 * Patrimônio = aportes líquidos + rendimentos acumulados.
 */
export function calcularEvolucao(caixinhasVisiveis: Caixinha[], historico: MovimentoCaixinha[], cores: string[], hoje: Date = new Date()) {
  const idsVisiveis = new Set(caixinhasVisiveis.map((c) => c.id));
  const historicoVisivel = historico.filter((h) => idsVisiveis.has(h.caixinha_id));

  const meses: { ano: number; mes: number }[] = [];
  if (historicoVisivel.length > 0) {
    const tempos = historicoVisivel.map((h) => new Date(h.data + "T00:00:00").getTime());
    const inicio = new Date(Math.min(...tempos));
    let cur = new Date(inicio.getFullYear(), inicio.getMonth(), 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    while (cur <= fim && meses.length < 60) {
      meses.push({ ano: cur.getFullYear(), mes: cur.getMonth() });
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    }
  }

  const labels = meses.map((m) => `${MESES_CURTOS[m.mes]}/${String(m.ano).slice(-2)}`);

  // Acumulado até o fim de cada mês, com um filtro opcional (por caixinha/tipo).
  const acumuladoPorMes = (filtro?: (h: MovimentoCaixinha) => boolean) =>
    meses.map((m) => {
      const limite = new Date(m.ano, m.mes + 1, 0, 23, 59, 59).getTime();
      return historicoVisivel.reduce((acc, h) => {
        if (filtro && !filtro(h)) return acc;
        return new Date(h.data + "T00:00:00").getTime() <= limite ? acc + delta(h) : acc;
      }, 0);
    });

  const seriePatrimonio = acumuladoPorMes();
  const serieAportes = acumuladoPorMes((h) => h.tipo !== "rendimento");
  const serieRendimentos = acumuladoPorMes((h) => h.tipo === "rendimento");

  const totalAportado = serieAportes[serieAportes.length - 1] || 0;
  const totalRendido = serieRendimentos[serieRendimentos.length - 1] || 0;
  const patrimonioAtual = seriePatrimonio[seriePatrimonio.length - 1] || 0;
  const rentabilidade = totalAportado > 0 ? (totalRendido / totalAportado) * 100 : 0;
  const variacaoMes = seriePatrimonio.length >= 2 ? patrimonioAtual - seriePatrimonio[seriePatrimonio.length - 2] : patrimonioAtual;

  // Aportado x rendido de cada caixinha ativa.
  const porCaixinhaAtiva = caixinhasVisiveis
    .filter((c) => c.ativo !== false)
    .map((c) => {
      const doCard = historicoVisivel.filter((h) => h.caixinha_id === c.id);
      const aportado = doCard.filter((h) => h.tipo !== "rendimento").reduce((a, h) => a + delta(h), 0);
      const rendido = doCard.filter((h) => h.tipo === "rendimento").reduce((a, h) => a + delta(h), 0);
      return { id: c.id as string, nome: c.nome as string, aportado, rendido, total: aportado + rendido };
    })
    .filter((c) => Math.abs(c.total) > CENTAVO || Math.abs(c.rendido) > CENTAVO)
    .sort((a, b) => b.total - a.total);

  // Uma linha por caixinha (as 6 maiores, para a legenda não explodir).
  const seriesPorCaixinha = [...caixinhasVisiveis]
    .sort((a, b) => Number(b.saldo) - Number(a.saldo))
    .slice(0, 6)
    .map((c, i) => ({ nome: c.nome as string, cor: cores[i % cores.length], valores: acumuladoPorMes((h) => h.caixinha_id === c.id) }));

  return { meses, labels, seriePatrimonio, serieAportes, serieRendimentos, totalAportado, totalRendido, patrimonioAtual, rentabilidade, variacaoMes, porCaixinhaAtiva, seriesPorCaixinha };
}

/** Converte o texto digitado ("10,50" ou "10.50") em número, como o resto da UI Nova. */
export function lerValor(texto: string): number {
  return parseFloat(texto.trim().replace(",", "."));
}

/** Mesmas regras da Clássica. Devolve a mensagem de erro, ou null se está tudo certo. */
export function validarAcao(tipo: TipoAcao, valor: number, saldo: number, contaPonteId: string): string | null {
  if (Number.isNaN(valor)) return "Informe o valor.";
  if (valor < 0) return "O valor não pode ser negativo.";
  // Rendimento é o saldo final e pode ser zero (perdeu tudo); aporte e resgate precisam ser > 0.
  if (tipo !== "rendimento" && valor <= 0) return "O valor deve ser maior que zero.";
  if (tipo === "resgate" && valor > saldo) return "Saldo insuficiente.";
  if (tipo !== "rendimento" && !contaPonteId) return "Escolha a conta da movimentação.";
  return null;
}

/** Tudo o que uma movimentação grava, no mesmo formato da Clássica. */
export function montarAcao(
  tipo: TipoAcao,
  valor: number,
  caixinha: { id: string; nome: string; saldo: number | string },
  data: string,
  contaPonteId: string,
  userId: string,
  username: string
) {
  const saldo = Number(caixinha.saldo);
  const transacao =
    tipo === "aporte" || tipo === "resgate"
      ? {
          user_id: userId,
          autor_nome: username,
          tipo: tipo === "aporte" ? "despesa" : "receita",
          valor,
          data,
          descricao: tipo === "aporte" ? `Guardou: ${caixinha.nome}` : `Resgate: ${caixinha.nome}`,
          conta_id: contaPonteId,
        }
      : null;
  const valorParaHistorico = tipo === "rendimento" ? valor - saldo : valor;
  const novoSaldo = tipo === "rendimento" ? valor : tipo === "resgate" ? saldo - valor : saldo + valor;
  const historico = {
    caixinha_id: caixinha.id,
    user_id: userId,
    tipo,
    valor: valorParaHistorico,
    data,
    descricao: tipo === "rendimento" ? "Atualização de saldo" : tipo === "aporte" ? "Aporte realizado" : "Resgate realizado",
  };
  return { transacao, historico, novoSaldo };
}

export function montarCaixinha(nome: string, bancoId: string, userId: string, username: string) {
  return { user_id: userId, autor_nome: username, nome, banco_id: bancoId === "dinheiro" || !bancoId ? null : bancoId };
}

export function montarLiquidacao(caixinha: { id: string; saldo: number | string }, userId: string, data: string) {
  return { caixinha_id: caixinha.id, user_id: userId, tipo: "rendimento", valor: -Number(caixinha.saldo), data, descricao: "Liquidação de saldo residual", transacao_id: null };
}

// --------------------------------------------------------------------------
// Banco de dados (mesma sequência de gravações da Clássica)
// --------------------------------------------------------------------------

const falha = (prefixo: string, error: { message?: string } | null) => new Error(prefixo + (error?.message || "erro desconhecido"));

export async function salvarCaixinha(id: string | null, nome: string, bancoId: string, userId: string, username: string) {
  const payload = montarCaixinha(nome.trim(), bancoId, userId, username);
  // Ao editar, a caixinha continua de quem a criou (a Clássica passava para quem editou).
  const { error } = id
    ? await supabase.from("caixinhas").update({ nome: payload.nome, banco_id: payload.banco_id }).eq("id", id)
    : await supabase.from("caixinhas").insert([payload]);
  if (error) throw error;
}

/** 1) lançamento no extrato (só aporte/resgate) · 2) histórico da caixinha · 3) novo saldo. */
export async function registrarAcao(
  tipo: TipoAcao,
  valor: number,
  caixinha: { id: string; nome: string; saldo: number | string },
  data: string,
  contaPonteId: string,
  userId: string,
  username: string
) {
  const { transacao, historico, novoSaldo } = montarAcao(tipo, valor, caixinha, data, contaPonteId, userId, username);
  let transacaoId: string | null = null;
  if (transacao) {
    const { data: salva, error } = await supabase.from("transacoes").insert([transacao]).select().single();
    if (error) throw falha("Erro ao lançar no extrato: ", error);
    transacaoId = salva.id;
  }
  const { error: errH } = await supabase.from("caixinhas_historico").insert([{ ...historico, transacao_id: transacaoId }]);
  if (errH) throw falha("Erro no histórico: ", errH);
  const { error: errC } = await supabase.from("caixinhas").update({ saldo: novoSaldo }).eq("id", caixinha.id);
  if (errC) throw falha("Erro ao atualizar o saldo: ", errC);
}

/** Zera o saldo sem lançamento no extrato (resíduo de IR/taxas). */
export async function liquidarCaixinha(caixinha: { id: string; saldo: number | string }, userId: string, data: string) {
  const { error: errH } = await supabase.from("caixinhas_historico").insert([montarLiquidacao(caixinha, userId, data)]);
  if (errH) throw falha("Erro ao liquidar: ", errH);
  const { error: errC } = await supabase.from("caixinhas").update({ saldo: 0 }).eq("id", caixinha.id);
  if (errC) throw falha("Erro ao zerar o saldo: ", errC);
}

export async function definirArquivada(id: string, arquivar: boolean) {
  const { error } = await supabase.from("caixinhas").update({ ativo: !arquivar }).eq("id", id);
  if (error) throw error;
}

/** Apaga a caixinha e o histórico dela. Os lançamentos de Guardou/Resgate continuam no extrato. */
export async function excluirCaixinha(id: string) {
  const { error: errH } = await supabase.from("caixinhas_historico").delete().eq("caixinha_id", id);
  if (errH) throw falha("Erro ao excluir o histórico: ", errH);
  const { error: errC } = await supabase.from("caixinhas").delete().eq("id", id);
  if (errC) throw falha("Erro ao excluir: ", errC);
}

// --------------------------------------------------------------------------
// Transferência entre caixinhas
// --------------------------------------------------------------------------

/**
 * Move dinheiro de uma caixinha para outra sem passar pelo extrato: grava um
 * "resgate" na origem e um "aporte" no destino, ambos sem transacao_id.
 * Assim o patrimônio total, o total guardado e o rendimento não mudam; só a
 * divisão entre as caixinhas.
 */
export function validarTransferencia(valor: number, saldoOrigem: number, origemId: string, destinoId: string): string | null {
  if (!destinoId) return "Escolha a caixinha de destino.";
  if (destinoId === origemId) return "Escolha uma caixinha diferente da de origem.";
  if (Number.isNaN(valor)) return "Informe o valor.";
  if (valor <= 0) return "O valor deve ser maior que zero.";
  if (valor > saldoOrigem + CENTAVO) return "Saldo insuficiente.";
  return null;
}

export function montarTransferencia(
  origem: { id: string; nome: string; saldo: number | string },
  destino: { id: string; nome: string; saldo: number | string },
  valor: number,
  data: string,
  userId: string
) {
  return {
    historico: [
      { caixinha_id: origem.id, user_id: userId, tipo: "resgate", valor, data, descricao: `Transferência para ${destino.nome}`, transacao_id: null },
      { caixinha_id: destino.id, user_id: userId, tipo: "aporte", valor, data, descricao: `Transferência de ${origem.nome}`, transacao_id: null },
    ],
    // Arredonda para centavos: evita sobrar 0,0000001 na origem depois de "transferir tudo".
    novoSaldoOrigem: Math.round((Number(origem.saldo) - valor) * 100) / 100,
    novoSaldoDestino: Math.round((Number(destino.saldo) + valor) * 100) / 100,
  };
}

export async function transferirEntreCaixinhas(
  origem: { id: string; nome: string; saldo: number | string },
  destino: { id: string; nome: string; saldo: number | string },
  valor: number,
  data: string,
  userId: string
) {
  const { historico, novoSaldoOrigem, novoSaldoDestino } = montarTransferencia(origem, destino, valor, data, userId);
  // As duas linhas do histórico vão num insert só: ou entram as duas, ou nenhuma.
  const { error: errH } = await supabase.from("caixinhas_historico").insert(historico);
  if (errH) throw falha("Erro no histórico: ", errH);
  const { error: errO } = await supabase.from("caixinhas").update({ saldo: novoSaldoOrigem }).eq("id", origem.id);
  if (errO) throw falha("Erro ao atualizar a origem: ", errO);
  const { error: errD } = await supabase.from("caixinhas").update({ saldo: novoSaldoDestino }).eq("id", destino.id);
  if (errD) throw falha("Erro ao atualizar o destino: ", errD);
}

/** Movimentações de uma caixinha, da mais recente para a mais antiga. */
export function movimentacoesDa(caixinhaId: string, historico: MovimentoCaixinha[]) {
  return historico
    .filter((h) => h.caixinha_id === caixinhaId)
    .map((h) => ({ ...h, efeito: h.tipo === "resgate" ? -Number(h.valor) : Number(h.valor), noExtrato: !!h.transacao_id }))
    .reverse();
}

/** Cria a caixinha de destino e já transfere para ela (opção "Caixinha nova" da transferência). */
export async function transferirParaNovaCaixinha(
  origem: { id: string; nome: string; saldo: number | string },
  nome: string,
  bancoId: string,
  valor: number,
  data: string,
  userId: string,
  username: string
) {
  const { data: criada, error } = await supabase.from("caixinhas").insert([montarCaixinha(nome.trim(), bancoId, userId, username)]).select().single();
  if (error) throw falha("Erro ao criar a caixinha: ", error);
  try {
    await transferirEntreCaixinhas(origem, { id: criada.id, nome: criada.nome, saldo: Number(criada.saldo) || 0 }, valor, data, userId);
  } catch (e) {
    throw new Error(`A caixinha "${criada.nome}" foi criada, mas a transferência falhou. ${(e as Error | undefined)?.message || ""}`.trim());
  }
  return criada;
}
