"use client";
import { MenuClassico } from "../_navegacao/MenuClassico";

import { useEffect, useState, useRef } from "react";
import { supabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";
import { useTheme } from "../ThemeContext";
import { Linhas, Barras, PALETA } from "../insights/charts";
import type { Banco, Caixinha, Conta, MovimentoCaixinha } from "../../lib/tipos";
import { transferirEntreCaixinhas, transferirParaNovaCaixinha, validarTransferencia } from "../../lib/investimentos";

const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export default function InvestimentosPage() {
  const router = useRouter();
  
  // ==========================================
  // CÉREBRO DO TEMA E ANIMAÇÃO DA MOLA
  // ==========================================
  const { isDarkMode, toggleTheme, isWaving } = useTheme();
  
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [caixinhas, setCaixinhas] = useState<Caixinha[]>([]);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [contasCorrentes, setContasCorrentes] = useState<Conta[]>([]);
  const [mapPerfis, setMapPerfis] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);

  const [usuariosDisponiveis, setUsuariosDisponiveis] = useState<string[]>([]);
  const [usuariosSelecionados, setUsuariosSelecionados] = useState<string[]>([]);
  const [somenteMinhasContas, setSomenteMinhasContas] = useState(true);

  // ==========================================
  // DYNAMIC ISLAND 2.0 (LIQUID GLASS + BALLOON)
  // ==========================================
  const [island, setIsland] = useState({ show: false, isClosing: false, message: "", type: "info", icon: "✨" });
  const islandTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const islandCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showIsland = (message: string, type: "success" | "error" | "info" = "info", icon: string = "✨") => {
    if (islandTimeoutRef.current) clearTimeout(islandTimeoutRef.current);
    if (islandCloseTimeoutRef.current) clearTimeout(islandCloseTimeoutRef.current);

    setIsland({ show: true, isClosing: false, message, type, icon });

    islandTimeoutRef.current = setTimeout(() => {
      setIsland(prev => ({ ...prev, isClosing: true }));
      islandCloseTimeoutRef.current = setTimeout(() => {
        setIsland(prev => ({ ...prev, show: false, isClosing: false }));
      }, 400);
    }, 3600);
  };

  const getDatLocal = (d: Date) => {
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().split("T")[0];
  };

  const [isModalCaixinhaOpen, setIsModalCaixinhaOpen] = useState(false);
  const [isModalAcaoOpen, setIsModalAcaoOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [caixinhaId, setCaixinhaId] = useState<string | null>(null);
  const [nomeCaixinha, setNomeCaixinha] = useState("");
  const [bancoId, setBancoId] = useState("");
  const [isBancoDropdownOpen, setIsBancoDropdownOpen] = useState(false);

  const [caixinhaAlvo, setCaixinhaAlvo] = useState<Caixinha>(null);
  const [tipoAcao, setTipoAcao] = useState<"aporte" | "resgate" | "rendimento">("aporte");
  const [valorAcao, setValorAcao] = useState("");
  const [dataAcao, setDataAcao] = useState(getDatLocal(new Date()));
  const [contaPonteId, setContaPonteId] = useState("");
  const [isContaPonteDropdownOpen, setIsContaPonteDropdownOpen] = useState(false);

  const [aba, setAba] = useState<"ativas" | "arquivadas" | "evolucao">("ativas");
  const [historico, setHistorico] = useState<MovimentoCaixinha[]>([]);
  const [menuCardId, setMenuCardId] = useState<string | null>(null);
  // Transferência entre caixinhas (sem lançamento no Dashboard)
  const [transfOrigem, setTransfOrigem] = useState<Caixinha>(null);
  const [transfDestinoId, setTransfDestinoId] = useState("");
  const [transfValor, setTransfValor] = useState("");
  const [transfData, setTransfData] = useState(getDatLocal(new Date()));
  const [transfModo, setTransfModo] = useState<"existente" | "nova">("existente");
  const [transfNomeNova, setTransfNomeNova] = useState("");
  const [transfBancoNova, setTransfBancoNova] = useState("");
  const [confirmacao, setConfirmacao] = useState<{
    titulo: string; mensagem: string;
    primarioLabel: string; onPrimario: () => void;
    secundarioLabel?: string; onSecundario?: () => void;
    tom?: "perigo" | "normal";
  } | null>(null);

  const formatarMoeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
  const toggleUsuario = (nome: string) => setUsuariosSelecionados((prev) => (prev.includes(nome) ? prev.filter((u) => u !== nome) : [...prev, nome]));

  // usernameOverride: no primeiro carregamento o estado "username" ainda não foi
  // commitado (mesmo render do setUsername), então usar só o estado faria o
  // "eu mesmo" cair no literal "Usuário" e criar um chip fantasma no filtro.
  const carregarDados = async (isInitialLoad = false, usernameOverride?: string) => {
    setIsLoading(true);
    const { data: perfisData } = await supabase.from("profiles").select("username, avatar_url");
    if (perfisData) {
      const mapa: Record<string, string> = {};
      perfisData.forEach((p) => { if (p.username && p.avatar_url) mapa[p.username] = p.avatar_url; });
      setMapPerfis(mapa);
    }

    const { data: caixinhasData } = await supabase.from("caixinhas").select("*, banco:contas_bancarias(nome, banco, autor_nome)").order("criado_em", { ascending: false });
    if (caixinhasData) setCaixinhas(caixinhasData);

    const { data: histData } = await supabase.from("caixinhas_historico").select("caixinha_id, tipo, valor, data").order("data", { ascending: true });
    if (histData) setHistorico(histData);

    const { data: bancosData } = await supabase.from("contas_bancarias").select("*").eq("ativo", true).order("nome");
    if (bancosData) setBancos(bancosData);

    const { data: contasData } = await supabase.from("contas").select("*, banco_vinculado:contas_bancarias(banco)").in("tipo", ["corrente", "dinheiro"]).eq("ativo", true).order("nome");
    if (contasData) setContasCorrentes(contasData);

    const autoresCaixinhas = caixinhasData ? caixinhasData.map((c) => c.autor_nome || "Usuário") : [];
    const autoresBancos = bancosData ? bancosData.map((b) => b.autor_nome || "Usuário") : [];
    const euMesmo = usernameOverride || username || "Usuário";
    const unicos = Array.from(new Set([...autoresCaixinhas, ...autoresBancos, euMesmo].filter((n) => n && n !== "Família")));

    setUsuariosDisponiveis(unicos);
    if (isInitialLoad) setUsuariosSelecionados(unicos);

    setIsLoading(false);
  };

  useEffect(() => {
    const loadInit = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const usernameResolvido = user.user_metadata?.username || user.user_metadata?.full_name || user.email?.split("@")[0] || "Usuário";
        setUserId(user.id); setEmail(user.email || "");
        setUsername(usernameResolvido);
        setFullName(user.user_metadata?.full_name || ""); setAvatarUrl(user.user_metadata?.avatar_url || "");
        carregarDados(true, usernameResolvido);
      } else { router.push("/login"); }
    };
    loadInit();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const caixinhasVisiveis = caixinhas.filter((c) => usuariosSelecionados.includes(c.autor_nome || "Usuário"));
  const caixinhasFiltradas = caixinhasVisiveis.filter((c) => (aba === "arquivadas" ? c.ativo === false : c.ativo !== false));
  const totalInvestido = caixinhasVisiveis.filter((c) => c.ativo !== false).reduce((acc, c) => acc + Number(c.saldo), 0);
  const qtdArquivadas = caixinhasVisiveis.filter((c) => c.ativo === false).length;
  const saldoArquivadas = caixinhasVisiveis.filter((c) => c.ativo === false).reduce((acc, c) => acc + Number(c.saldo), 0);

  // ==========================================================================
  // EVOLUÇÃO DO PATRIMÔNIO
  // O saldo de cada caixinha é reconstruído a partir do histórico:
  //   aporte = entra · resgate = sai · rendimento = variação (pode ser negativa,
  //   é assim que a liquidação de saldo residual também é registrada).
  // Assim: patrimônio = aportes líquidos + rendimentos acumulados.
  // ==========================================================================
  const idsVisiveis = new Set(caixinhasVisiveis.map((c) => c.id));
  const historicoVisivel = historico.filter((h) => idsVisiveis.has(h.caixinha_id));
  const delta = (h: MovimentoCaixinha) => (h.tipo === "resgate" ? -Number(h.valor) : Number(h.valor));

  const mesesEvolucao = (() => {
    if (historicoVisivel.length === 0) return [] as { ano: number; mes: number }[];
    const tempos = historicoVisivel.map((h) => new Date(h.data + "T00:00:00").getTime());
    const inicio = new Date(Math.min(...tempos));
    const hojeD = new Date();
    const lista: { ano: number; mes: number }[] = [];
    let cur = new Date(inicio.getFullYear(), inicio.getMonth(), 1);
    const fim = new Date(hojeD.getFullYear(), hojeD.getMonth(), 1);
    while (cur <= fim && lista.length < 60) {
      lista.push({ ano: cur.getFullYear(), mes: cur.getMonth() });
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    }
    return lista;
  })();

  const labelsEvolucao = mesesEvolucao.map((m) => `${MESES_CURTOS[m.mes]}/${String(m.ano).slice(-2)}`);

  // Acumulado até o fim de cada mês, com um filtro opcional (por caixinha/tipo).
  const acumuladoPorMes = (filtro?: (h: MovimentoCaixinha) => boolean) =>
    mesesEvolucao.map((m) => {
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
  const variacaoMes = seriePatrimonio.length >= 2
    ? patrimonioAtual - seriePatrimonio[seriePatrimonio.length - 2]
    : patrimonioAtual;

  // Aportado x rendido de cada caixinha ativa (comparação lado a lado).
  const porCaixinhaAtiva = caixinhasVisiveis
    .filter((c) => c.ativo !== false)
    .map((c) => {
      const doCard = historicoVisivel.filter((h) => h.caixinha_id === c.id);
      const aportado = doCard.filter((h) => h.tipo !== "rendimento").reduce((a, h) => a + delta(h), 0);
      const rendido = doCard.filter((h) => h.tipo === "rendimento").reduce((a, h) => a + delta(h), 0);
      return { nome: c.nome, aportado, rendido, total: aportado + rendido };
    })
    .filter((c) => Math.abs(c.total) > 0.005 || Math.abs(c.rendido) > 0.005)
    .sort((a, b) => b.total - a.total);

  // Uma linha por caixinha (as maiores primeiro, para a legenda não explodir).
  const seriesPorCaixinha = [...caixinhasVisiveis]
    .sort((a, b) => Number(b.saldo) - Number(a.saldo))
    .slice(0, 6)
    .map((c, i) => ({
      nome: c.nome,
      cor: PALETA.categorias[i % PALETA.categorias.length],
      valores: acumuladoPorMes((h) => h.caixinha_id === c.id),
    }));

  const abrirModalNovaCaixinha = () => { setCaixinhaId(null); setNomeCaixinha(""); setBancoId(""); setIsBancoDropdownOpen(false); setIsModalCaixinhaOpen(true); };
  const abrirModalEditarCaixinha = (c: Caixinha) => { setMenuCardId(null); setCaixinhaId(c.id); setNomeCaixinha(c.nome); setBancoId(c.banco_id || "dinheiro"); setIsBancoDropdownOpen(false); setIsModalCaixinhaOpen(true); };

  const handleSalvarCaixinha = async (e: React.FormEvent) => {
    e.preventDefault(); setIsSubmitting(true);
    const payload = { user_id: userId, autor_nome: username, nome: nomeCaixinha, banco_id: bancoId === "dinheiro" || !bancoId ? null : bancoId };

    if (caixinhaId) {
      const { error } = await supabase.from("caixinhas").update(payload).eq("id", caixinhaId);
      if (error) showIsland(error.message, "error", "🛑"); else showIsland("Caixinha atualizada.", "success", "✏️");
    } else {
      const { error } = await supabase.from("caixinhas").insert([payload]);
      if (error) showIsland(error.message, "error", "🛑"); else showIsland("Caixinha criada.", "success", "🎉");
    }
    setIsSubmitting(false); setIsModalCaixinhaOpen(false); carregarDados(false);
  };

  const abrirModalAcao = (caixinha: Caixinha, tipo: "aporte" | "resgate" | "rendimento") => {
    setCaixinhaAlvo(caixinha); setTipoAcao(tipo); setValorAcao(""); setDataAcao(getDatLocal(new Date())); setContaPonteId(""); setIsContaPonteDropdownOpen(false); setIsModalAcaoOpen(true);
  };

  const handleSalvarAcao = async (e: React.FormEvent) => {
    e.preventDefault();
    const valNumerico = parseFloat(valorAcao.replace(",", "."));
    
    // Ajuste: Aporte e Resgate tem que ser > 0. Mas o Saldo Atualizado (Rendimento) pode ser zero se você perdeu tudo!
    if (valNumerico < 0) { showIsland("O valor não pode ser negativo.", "error", "🛑"); return; }
    if (tipoAcao !== "rendimento" && valNumerico <= 0) { showIsland("O valor deve ser maior que zero.", "error", "🛑"); return; }
    
    if (tipoAcao === "resgate" && valNumerico > caixinhaAlvo.saldo) { showIsland("Saldo insuficiente.", "error", "🛑"); return; }
    if (tipoAcao !== "rendimento" && !contaPonteId) { showIsland("Selecione a conta da movimentação.", "error", "🛑"); return; }

    setIsSubmitting(true); let idTransacaoGerada = null;

    // 1. Gera a transação no extrato apenas para Aporte e Resgate
    if (tipoAcao === "aporte" || tipoAcao === "resgate") {
      const payloadTransacao = { user_id: userId, autor_nome: username, tipo: tipoAcao === "aporte" ? "despesa" : "receita", valor: valNumerico, data: dataAcao, descricao: tipoAcao === "aporte" ? `Guardou: ${caixinhaAlvo.nome}` : `Resgate: ${caixinhaAlvo.nome}`, conta_id: contaPonteId };
      const { data: transacaoSalva, error: errT } = await supabase.from("transacoes").insert([payloadTransacao]).select().single();
      if (errT) { showIsland("Erro no dashboard: " + errT.message, "error", "🛑"); setIsSubmitting(false); return; }
      idTransacaoGerada = transacaoSalva.id;
    }

    // ==========================================
    // 🧠 NOVO CÉREBRO: LÓGICA DE RENDIMENTO
    // ==========================================
    let valorParaHistorico = valNumerico;
    let novoSaldo = 0;

    if (tipoAcao === "rendimento") {
      // Você digita o SALDO FINAL (ex: 105). 
      // O histórico grava só a diferença (105 - 100 = R$ 5 de rendimento)
      valorParaHistorico = valNumerico - Number(caixinhaAlvo.saldo);
      novoSaldo = valNumerico; // O saldo passa a ser exatamente o que você digitou
    } else {
      // Matemática normal para Aporte/Resgate
      novoSaldo = tipoAcao === "resgate" ? Number(caixinhaAlvo.saldo) - valNumerico : Number(caixinhaAlvo.saldo) + valNumerico;
    }

    // 2. Grava o Histórico da Caixinha
    const payloadHistorico = { 
      caixinha_id: caixinhaAlvo.id, 
      user_id: userId, 
      tipo: tipoAcao, 
      valor: valorParaHistorico, 
      data: dataAcao, 
      descricao: tipoAcao === "rendimento" ? "Atualização de saldo" : (tipoAcao === "aporte" ? "Aporte realizado" : "Resgate realizado"), 
      transacao_id: idTransacaoGerada 
    };
    const { error: errH } = await supabase.from("caixinhas_historico").insert([payloadHistorico]);
    if (errH) { showIsland("Erro no histórico: " + errH.message, "error", "🛑"); setIsSubmitting(false); return; }

    // 3. Atualiza o saldo principal da Caixinha
    const { error: errC } = await supabase.from("caixinhas").update({ saldo: novoSaldo }).eq("id", caixinhaAlvo.id);
    if (errC) { showIsland("Erro atualizar saldo: " + errC.message, "error", "🛑"); setIsSubmitting(false); return; }

    setIsSubmitting(false); setIsModalAcaoOpen(false);
    showIsland(tipoAcao === "rendimento" ? "Saldo atualizado." : "Movimentação concluída.", "success", tipoAcao === "rendimento" ? "📈" : "💰");
    carregarDados(false);
  };

  // Zera o saldo da caixinha SEM gerar lançamento no Dashboard (resíduo de IR/taxas).
  // Reusa o mecanismo de "rendimento" (ajuste de saldo, sem transacao) com valor negativo.
  const liquidarCaixinha = async (c: Caixinha) => {
    const saldo = Number(c.saldo);
    const { error: errH } = await supabase.from("caixinhas_historico").insert([{
      caixinha_id: c.id, user_id: userId, tipo: "rendimento", valor: -saldo,
      data: getDatLocal(new Date()), descricao: "Liquidação de saldo residual", transacao_id: null,
    }]);
    if (errH) { showIsland("Erro ao liquidar: " + errH.message, "error", "🛑"); return false; }
    const { error: errC } = await supabase.from("caixinhas").update({ saldo: 0 }).eq("id", c.id);
    if (errC) { showIsland("Erro ao zerar saldo: " + errC.message, "error", "🛑"); return false; }
    return true;
  };

  const setArquivada = async (c: Caixinha, arquivar: boolean) => {
    const { error } = await supabase.from("caixinhas").update({ ativo: !arquivar }).eq("id", c.id);
    if (error) { showIsland("Erro: " + error.message, "error", "🛑"); return false; }
    return true;
  };

  const confirmarLiquidar = (c: Caixinha) => {
    setMenuCardId(null);
    setConfirmacao({
      titulo: "Liquidar saldo",
      mensagem: `Zerar o saldo de ${formatarMoeda(Number(c.saldo))} de "${c.nome}"? Isso não gera lançamento no Dashboard. Serve pra descartar resíduos (ex.: IR retido).`,
      primarioLabel: "Liquidar",
      onPrimario: async () => { const ok = await liquidarCaixinha(c); setConfirmacao(null); if (ok) { showIsland("Saldo liquidado.", "success", "🧹"); carregarDados(false); } },
    });
  };

  const confirmarArquivar = (c: Caixinha) => {
    setMenuCardId(null);
    const saldo = Number(c.saldo);
    if (saldo > 0.005) {
      setConfirmacao({
        titulo: "Arquivar caixinha",
        mensagem: `"${c.nome}" ainda tem ${formatarMoeda(saldo)}. Deseja liquidar esse saldo (sem lançamento no Dashboard) antes de arquivar?`,
        primarioLabel: "Liquidar e arquivar",
        onPrimario: async () => { const okL = await liquidarCaixinha(c); if (!okL) { setConfirmacao(null); return; } const ok = await setArquivada(c, true); setConfirmacao(null); if (ok) { showIsland("Liquidada e arquivada.", "success", "🗄️"); carregarDados(false); } },
        secundarioLabel: "Arquivar mantendo saldo",
        onSecundario: async () => { const ok = await setArquivada(c, true); setConfirmacao(null); if (ok) { showIsland("Caixinha arquivada.", "success", "🗄️"); carregarDados(false); } },
      });
    } else {
      setConfirmacao({
        titulo: "Arquivar caixinha",
        mensagem: `Arquivar "${c.nome}"? Ela sai do Patrimônio Total e vai para a aba Arquivadas (o histórico é preservado).`,
        primarioLabel: "Arquivar",
        onPrimario: async () => { const ok = await setArquivada(c, true); setConfirmacao(null); if (ok) { showIsland("Caixinha arquivada.", "success", "🗄️"); carregarDados(false); } },
      });
    }
  };

  const reativarCaixinha = async (c: Caixinha) => {
    setMenuCardId(null);
    const ok = await setArquivada(c, false);
    if (ok) { showIsland("Caixinha reativada.", "success", "♻️"); carregarDados(false); }
  };

  const confirmarExcluir = (c: Caixinha) => {
    setMenuCardId(null);
    const saldo = Number(c.saldo);
    setConfirmacao({
      titulo: "Excluir definitivamente",
      tom: "perigo",
      mensagem: `Excluir "${c.nome}"? Apaga a caixinha e o histórico dela.${saldo > 0.005 ? ` O saldo de ${formatarMoeda(saldo)} será descartado (sem lançamento no Dashboard).` : ""} Os lançamentos de Guardou/Resgate antigos continuam no Dashboard.`,
      primarioLabel: "Excluir",
      onPrimario: async () => {
        const { error: errH } = await supabase.from("caixinhas_historico").delete().eq("caixinha_id", c.id);
        if (errH) { showIsland("Erro ao excluir histórico: " + errH.message, "error", "🛑"); setConfirmacao(null); return; }
        const { error: errC } = await supabase.from("caixinhas").delete().eq("id", c.id);
        setConfirmacao(null);
        if (errC) showIsland("Erro ao excluir: " + errC.message, "error", "🛑");
        else { showIsland("Caixinha excluída.", "success", "🗑️"); carregarDados(false); }
      },
    });
  };

  const abrirTransferencia = (c: Caixinha) => {
    setMenuCardId(null); setTransfOrigem(c); setTransfDestinoId(""); setTransfValor(""); setTransfData(getDatLocal(new Date()));
    setTransfModo(caixinhas.some((x) => x.ativo !== false && x.id !== c.id) ? "existente" : "nova");
    setTransfNomeNova(""); setTransfBancoNova(c.banco_id || "dinheiro");
  };

  const handleTransferir = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = parseFloat(transfValor.replace(",", "."));
    const nova = transfModo === "nova";
    const erro = validarTransferencia(valor, Number(transfOrigem.saldo), transfOrigem.id, nova ? "nova" : transfDestinoId);
    if (erro) { showIsland(erro, "error", "🛑"); return; }
    if (nova && !transfNomeNova.trim()) { showIsland("Dê um nome para a nova caixinha.", "error", "🛑"); return; }
    const destino = caixinhas.find((c) => c.id === transfDestinoId);
    setIsSubmitting(true);
    try {
      if (nova) {
        await transferirParaNovaCaixinha(transfOrigem, transfNomeNova, transfBancoNova, valor, transfData, userId, username);
        showIsland(`Caixinha ${transfNomeNova.trim()} criada.`, "success", "🎉");
      } else {
        await transferirEntreCaixinhas(transfOrigem, destino, valor, transfData, userId);
        showIsland(`Transferido para ${destino.nome}.`, "success", "🔁");
      }
      setTransfOrigem(null);
    } catch (err) {
      showIsland((err as Error | undefined)?.message || "Erro ao transferir.", "error", "🛑");
    }
    setIsSubmitting(false);
    carregarDados(false);
  };

  const initialLetterMenu = username ? username.charAt(0).toUpperCase() : email ? email.charAt(0).toUpperCase() : "?";

  return (
    <>
      <style>{`
        /* DYNAMIC ISLAND 2.0 (BALLOON INFLATE/POP) */
        @keyframes balloonInflate {
          0% { transform: translateY(-50px) scale(0.3); opacity: 0; filter: blur(10px); }
          60% { transform: translateY(5px) scale(1.05); opacity: 1; filter: blur(0px); }
          100% { transform: translateY(0) scale(1); opacity: 1; filter: blur(0px); }
        }
        @keyframes balloonPop {
          0% { transform: scale(1); opacity: 1; filter: blur(0px); }
          40% { transform: scale(1.15); opacity: 0.8; filter: blur(2px); }
          100% { transform: scale(0); opacity: 0; filter: blur(10px); }
        }
        .animate-balloon-inflate { animation: balloonInflate 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .animate-balloon-pop { animation: balloonPop 0.4s cubic-bezier(0.36, -0.24, 0.86, 1.3) forwards; }

        @keyframes islandShake {
          0%, 100% { transform: translateX(0); }
          25%, 75% { transform: translateX(-4px); }
          50% { transform: translateX(4px); }
        }
        
        @keyframes islandExplode {
          0% { transform: scale(1); opacity: 1; box-shadow: 0 0 0 0 rgba(255,255,255,0.7); }
          50% { transform: scale(1.5); opacity: 0.8; box-shadow: 0 0 10px 5px rgba(255,255,255,0); }
          100% { transform: scale(1); opacity: 1; box-shadow: 0 0 0 0 rgba(255,255,255,0); }
        }

        /* EFEITO MAC DOCK WAVE */
        @keyframes macDockWave { 
          0% { transform: translateY(0) scale(1); } 
          40% { transform: translateY(-16px) scale(1.03); } 
          70% { transform: translateY(4px) scale(0.98); } 
          100% { transform: translateY(0) scale(1); } 
        }
        .mac-dock-item { will-change: transform; }
        .mac-dock-animate { animation: macDockWave 0.6s cubic-bezier(0.25, 1, 0.5, 1) both; }
      `}</style>

      <div className="min-h-screen bg-fundo dark:bg-gray-900 relative pb-20 overflow-x-hidden transition-colors duration-300">
        
        {/* DYNAMIC ISLAND CENTRALIZADA (LIQUID GLASS + EMOJI) */}
        {island.show && (
          <div className="fixed top-6 left-0 w-full z-[100] flex justify-center pointer-events-none">
            <div className={`pointer-events-auto px-5 py-3 rounded-full backdrop-blur-3xl border flex items-center justify-center gap-3 w-auto min-w-[250px] max-w-[90%] transition-colors duration-300 ${island.isClosing ? 'animate-balloon-pop' : 'animate-balloon-inflate'} ${
 island.type === 'error' ? 'bg-white/70 dark:bg-black/60 border-red-200 dark:border-red-900/50 shadow-md text-red-800 dark:text-red-300' :
 island.type === 'success' ? 'bg-white/70 dark:bg-black/60 border-emerald-200 dark:border-emerald-900/50 shadow-md text-emerald-800 dark:text-emerald-300' :
 'bg-white/70 dark:bg-black/60 border-blue-200 dark:border-blue-900/50 shadow-md text-blue-800 dark:text-blue-300'
 }`}>
              <span className="text-sm font-semibold tracking-tight whitespace-nowrap">{island.message}</span>
            </div>
          </div>
        )}

        <nav className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex justify-between items-center relative z-10 transition-colors">
          <h1 className="text-xl font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-2 tracking-tight">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            Investimentos
          </h1>
          <div className="flex items-center">
            <button onClick={toggleTheme} className="relative inline-flex items-center h-7 w-14 rounded-full bg-gray-200 dark:bg-gray-700 transition-colors mr-4 focus:outline-none">
              <span className="absolute left-2 text-[10px]">🌙</span><span className="absolute right-2 text-[10px]">☀️</span>
              <span className={`inline-block w-5 h-5 transform rounded-full bg-white shadow-sm transition-transform z-10 ${isDarkMode ? "translate-x-8" : "translate-x-1"}`} />
            </button>
            <div className="flex flex-col items-end mr-4 hidden sm:flex">
              <span className="text-base font-bold text-gray-900 dark:text-gray-100 leading-tight">@{username || "usuario"}</span>
              {fullName && <span className="text-sm font-medium text-gray-500 dark:text-gray-400 leading-tight mt-0.5">{fullName}</span>}
            </div>
            <div className="relative">
              <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="h-11 w-11 rounded-full bg-blue-600 flex items-center justify-center text-lg font-bold text-white shadow-sm transition active:scale-[0.97] overflow-hidden border-2 border-white dark:border-gray-800">
                {avatarUrl ? <img src={avatarUrl} alt="Perfil" className="w-full h-full object-cover" /> : initialLetterMenu}
              </button>
              <MenuClassico aberto={isMenuOpen} aoFechar={() => setIsMenuOpen(false)} />
            </div>
          </div>
        </nav>

        <main className="p-6 max-w-5xl mx-auto space-y-6 mt-4">
          <div className={`flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mac-dock-item ${isWaving ? 'mac-dock-animate' : ''}`} style={{ animationDelay: '0s' }}>
            <div>
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Gestão de patrimônio</h2>
            </div>
            
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-400 dark:text-gray-500 mr-2">Visão de:</span>
              {usuariosDisponiveis.map((user) => {
                const isSelected = usuariosSelecionados.includes(user);
                const fotoUser = mapPerfis[user];
                return (
                  <button key={user} onClick={() => toggleUsuario(user)} className={`px-4 py-2 rounded-xl border text-xs font-bold transition active:scale-[0.97] flex items-center gap-2 ${isSelected ? "bg-gray-900 dark:bg-gray-700 text-white border-gray-900 dark:border-gray-600 shadow-md" : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
                    <div className="w-5 h-5 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 flex items-center justify-center text-[9px]">{fotoUser ? <img src={fotoUser} className="w-full h-full object-cover" alt="" /> : user.charAt(0).toUpperCase()}</div>
                    {user}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`bg-blue-900 dark:bg-blue-950 p-8 rounded-3xl shadow-xl flex flex-col sm:flex-row justify-between items-start sm:items-center text-white relative overflow-hidden gap-6 mac-dock-item ${isWaving ? 'mac-dock-animate' : ''}`} style={{ animationDelay: '0.1s' }}>
            <div>
              <h3 className="text-sm font-bold text-blue-200 dark:text-blue-300 mb-2">Patrimônio total acumulado</h3>
              <p className="text-4xl sm:text-5xl font-semibold break-words">{formatarMoeda(totalInvestido)}</p>
            </div>
            <button onClick={abrirModalNovaCaixinha} className="bg-white text-blue-900 px-6 py-3.5 rounded-xl font-semibold shadow-md active:scale-[0.97] transition w-full sm:w-auto relative z-10 hover:bg-gray-50">
              + Nova caixinha
            </button>
          </div>

          <div className="flex bg-gray-200 dark:bg-gray-800 p-1.5 rounded-xl w-full sm:w-fit gap-1">
            <button onClick={() => setAba("ativas")} className={`flex-1 sm:flex-none px-2 sm:px-6 py-2 text-xs sm:text-sm font-semibold rounded-lg transition whitespace-nowrap ${aba === "ativas" ? "bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-400 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"}`}>Ativas</button>
            <button onClick={() => setAba("arquivadas")} className={`flex-1 sm:flex-none px-2 sm:px-6 py-2 text-xs sm:text-sm font-semibold rounded-lg transition flex items-center justify-center gap-1 whitespace-nowrap ${aba === "arquivadas" ? "bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-400 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"}`}>Arquivadas{qtdArquivadas > 0 &&<span className="text-[10px] font-semibold bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 px-1.5 py-0.5 rounded-full">{qtdArquivadas}</span>}</button>
            <button onClick={() => setAba("evolucao")} className={`flex-1 sm:flex-none px-2 sm:px-6 py-2 text-xs sm:text-sm font-semibold rounded-lg transition whitespace-nowrap ${aba === "evolucao" ? "bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-400 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"}`}>Evolução</button>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-10 w-10 border-b-4 border-blue-600"></div></div>
          ) : aba === "evolucao" ? (
            mesesEvolucao.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 p-10 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 text-center transition-colors">
                
                <p className="text-lg font-bold text-gray-600 dark:text-gray-400">Ainda não há movimentações para montar a evolução.</p>
                <p className="text-sm font-bold text-gray-400 dark:text-gray-500 mt-1">Faça um aporte ou atualize um rendimento para começar a série.</p>
              </div>
            ) : (
              <div className={`space-y-6 animate-in fade-in duration-300 mac-dock-item ${isWaving ? "mac-dock-animate" : ""}`} style={{ animationDelay: "0.2s" }}>

                {/* RESUMO */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">Patrimônio hoje</p>
                    <p className="text-xl font-semibold text-blue-600 dark:text-blue-400 mt-1">{formatarMoeda(patrimonioAtual)}</p>
                    {saldoArquivadas > 0.005 && <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 mt-0.5">inclui {formatarMoeda(saldoArquivadas)} em arquivadas</p>}
                  </div>
                  <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">Você aportou</p>
                    <p className="text-xl font-semibold text-gray-800 dark:text-gray-100 mt-1">{formatarMoeda(totalAportado)}</p>
                  </div>
                  <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">Rendeu</p>
                    <p className={`text-xl font-semibold mt-1 ${totalRendido >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{formatarMoeda(totalRendido)}</p>
                    <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 mt-0.5">{rentabilidade >= 0 ? "+" : ""}{rentabilidade.toFixed(1)}% sobre o aportado</p>
                  </div>
                  <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">No último mês</p>
                    <p className={`text-xl font-semibold mt-1 ${variacaoMes >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>{variacaoMes >= 0 ? "+" : ""}{formatarMoeda(variacaoMes)}</p>
                  </div>
                </div>

                {/* PATRIMÔNIO ACUMULADO */}
                <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm transition-colors">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Evolução do patrimônio</h3>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-0.5 mb-4">Saldo acumulado mês a mês</p>
                  <Linhas labels={labelsEvolucao} series={[{ nome: "Patrimônio", valores: seriePatrimonio, cor: PALETA.saldo, area: true }]} height={230} />
                </div>

                {/* APORTES x RENDIMENTOS */}
                <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm transition-colors">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Seu dinheiro × o que rendeu</h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: PALETA.saldo }}></span>Aportado</span>
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: PALETA.receita }}></span>Rendimento</span>
                  </div>
                  <Barras labels={labelsEvolucao} empilhado series={[{ nome: "Aportado", valores: serieAportes, cor: PALETA.saldo }, { nome: "Rendimento", valores: serieRendimentos, cor: PALETA.receita }]} />
                </div>

                {/* APORTADO x RENDEU POR CAIXINHA */}
                {porCaixinhaAtiva.length > 0 && (
                  <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm transition-colors">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Aportado × rendeu, por caixinha</h3>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: PALETA.saldo }}></span>Aportado</span>
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: PALETA.receita }}></span>Rendimento</span>
                    </div>
                    <Barras
                      labels={porCaixinhaAtiva.map((c) => (c.nome.length > 12 ? c.nome.slice(0, 11) + "…" : c.nome))}
                      series={[
                        { nome: "Aportado", valores: porCaixinhaAtiva.map((c) => c.aportado), cor: PALETA.saldo },
                        { nome: "Rendimento", valores: porCaixinhaAtiva.map((c) => c.rendido), cor: PALETA.receita },
                      ]}
                    />
                    <div className="mt-4 space-y-1.5">
                      {porCaixinhaAtiva.map((c) => {
                        const pct = c.aportado > 0 ? (c.rendido / c.aportado) * 100 : 0;
                        return (
                          <div key={c.nome} className="flex items-center justify-between gap-3 text-xs">
                            <span className="font-bold text-gray-600 dark:text-gray-300 truncate">{c.nome}</span>
                            <span className={`font-semibold whitespace-nowrap ${c.rendido >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                              {c.rendido >= 0 ? "+" : ""}{formatarMoeda(c.rendido)} <span className="text-gray-400 dark:text-gray-500 font-bold">({pct >= 0 ? "+" : ""}{pct.toFixed(1)}%)</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* POR CAIXINHA */}
                <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm transition-colors">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Evolução por caixinha</h3>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mt-0.5 mb-3">
                    {seriesPorCaixinha.length >= 6 ? "As 6 maiores" : `${seriesPorCaixinha.length} caixinha(s)`} · saldo acumulado
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
                    {seriesPorCaixinha.map((s) => (
                      <span key={s.nome} className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: s.cor }}></span>{s.nome}</span>
                    ))}
                  </div>
                  <Linhas labels={labelsEvolucao} series={seriesPorCaixinha} height={230} />
                </div>
              </div>
            )
          ) : caixinhasFiltradas.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 p-10 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 text-center transition-colors">
              
              <p className="text-lg font-bold text-gray-600 dark:text-gray-400">{aba === "arquivadas" ? "Nenhuma caixinha arquivada." : "Nenhum investimento encontrado para este filtro."}</p>
            </div>
          ) : (
            <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 mac-dock-item ${isWaving ? 'mac-dock-animate' : ''}`} style={{ animationDelay: '0.2s' }}>
              {caixinhasFiltradas.map((c) => {
                const fotoAutor = mapPerfis[c.autor_nome];
                const arquivada = c.ativo === false;
                const temSaldo = Number(c.saldo) > 0.005;
                const menuAberto = menuCardId === c.id;
                const menuItemCls = "w-full text-left px-3 py-2 text-sm font-bold rounded-lg transition-colors flex items-center gap-2";
                return (
                  <div key={c.id} className={`bg-white dark:bg-gray-800 rounded-3xl shadow-sm border flex flex-col hover:shadow-md transition-shadow group ${arquivada ? "border-gray-200 dark:border-gray-700 opacity-80" : "border-gray-100 dark:border-gray-700"}`}>
                    <div className="p-6 border-b border-gray-50 dark:border-gray-700">
                      <div className="flex justify-between items-start mb-4 gap-2">
                        <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2.5 py-1 rounded-md flex items-center gap-1">
                          🏦 {c.banco?.banco || "Cofre físico"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">
                            <div className="w-4 h-4 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-300 flex items-center justify-center text-[8px] font-semibold">
                              {fotoAutor ? <img src={fotoAutor} alt="" className="w-full h-full object-cover" /> : c.autor_nome?.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">@{c.autor_nome}</span>
                          </div>
                          <div className="relative">
                            <button onClick={() => setMenuCardId(menuAberto ? null : c.id)} className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-lg leading-none font-semibold" title="Opções">⋮</button>
                            {menuAberto && (
                              <>
                                <div className="fixed inset-0 z-40" onClick={() => setMenuCardId(null)}></div>
                                <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 z-50 p-1 space-y-0.5">
                                  <button onClick={() => abrirModalEditarCaixinha(c)} className={`${menuItemCls} text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700`}>Editar</button>
                                  {!arquivada && temSaldo && <button onClick={() => abrirTransferencia(c)} className={`${menuItemCls} text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700`}>Transferir</button>}
                                  {!arquivada && temSaldo && <button onClick={() => confirmarLiquidar(c)} className={`${menuItemCls} text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20`}>Liquidar saldo</button>}
                                  {!arquivada && <button onClick={() => confirmarArquivar(c)} className={`${menuItemCls} text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700`}>Arquivar</button>}
                                  {arquivada && <button onClick={() => reativarCaixinha(c)} className={`${menuItemCls} text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20`}>Reativar</button>}
                                  <button onClick={() => confirmarExcluir(c)} className={`${menuItemCls} text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20`}>Excluir</button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 truncate mb-1">{c.nome}</h3>
                      <p className="text-3xl font-semibold text-blue-600 dark:text-blue-400 mt-3">{formatarMoeda(c.saldo)}</p>
                      {arquivada && <span className="inline-block mt-2 text-[10px] font-semibold bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-2 py-0.5 rounded">Arquivada</span>}
                    </div>
                    {arquivada ? (
                      <div className="p-4 bg-gray-50 dark:bg-gray-900/50 flex gap-2 rounded-b-3xl">
                        <button onClick={() => reativarCaixinha(c)} className="flex-1 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-blue-600 dark:text-blue-400 font-bold text-xs rounded-xl hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors shadow-sm flex items-center justify-center gap-1.5">Reativar</button>
                        <button onClick={() => confirmarExcluir(c)} className="py-2.5 px-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-red-600 dark:text-red-400 font-bold text-xs rounded-xl hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors shadow-sm" title="Excluir">🗑️</button>
                      </div>
                    ) : (
                      <div className="p-4 bg-gray-50 dark:bg-gray-900/50 flex justify-between gap-2 rounded-b-3xl">
                        <button onClick={() => abrirModalAcao(c, 'aporte')} className="flex-1 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-green-700 dark:text-green-400 font-bold text-xs rounded-xl hover:bg-green-50 dark:hover:bg-green-900/30 hover:border-green-200 dark:hover:border-green-800 transition-colors shadow-sm flex flex-col items-center gap-1">
                          Guardar
                        </button>
                        <button onClick={() => abrirModalAcao(c, 'resgate')} className="flex-1 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-red-600 dark:text-red-400 font-bold text-xs rounded-xl hover:bg-red-50 dark:hover:bg-red-900/30 hover:border-red-200 dark:hover:border-red-800 transition-colors shadow-sm flex flex-col items-center gap-1">
                          Resgatar
                        </button>
                        <button onClick={() => abrirModalAcao(c, 'rendimento')} className="flex-1 py-2.5 bg-blue-600 dark:bg-blue-500 text-white font-bold text-xs rounded-xl hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors shadow-sm flex flex-col items-center gap-1">
                          Render
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </main>

        
        {isModalCaixinhaOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsModalCaixinhaOpen(false)}></div>
            <div className="relative bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-md overflow-visible animate-in zoom-in-95 duration-200 border border-gray-100 dark:border-gray-700">
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/80 flex justify-between items-center rounded-t-3xl">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{caixinhaId ? "Editar Caixinha" : "Nova Caixinha / Fundo"}</h3>
                <button type="button" onClick={() => setIsModalCaixinhaOpen(false)} className="text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 text-2xl font-bold">&times;</button>
              </div>
              
              <form onSubmit={handleSalvarCaixinha} className="p-6 space-y-5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Nome da reserva</label>
                  <input type="text" required value={nomeCaixinha} onChange={(e) => setNomeCaixinha(e.target.value)} placeholder="Ex: Viagem Chile 2026..." className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 outline-none transition" />
                </div>

                <div className={`relative ${isBancoDropdownOpen ? "z-50" : "z-30"}`}>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Onde este dinheiro vai ficar?</label>
                  <button type="button" onClick={() => setIsBancoDropdownOpen(!isBancoDropdownOpen)} className="flex items-center justify-between w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-2.5 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 transition h-[55px]">
                    {bancoId ? (
                      bancoId === "dinheiro" ? (
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">💵</div>
                          <div className="flex flex-col items-start truncate text-left">
                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100 leading-tight truncate w-full">Cofre físico</span>
                            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate w-full mt-0.5">Em casa / na carteira</span>
                          </div>
                        </div>
                      ) : (
                        () => {
                          const b = bancos.find((x) => x.id === bancoId);
                          if (!b) return <span className="text-gray-400 font-bold text-sm ml-1">Selecione o banco...</span>;
                          const fotoBanco = mapPerfis[b.autor_nome];
                          return (
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 overflow-hidden">
                                {fotoBanco ? <img src={fotoBanco} className="w-full h-full object-cover" alt="" /> : b.autor_nome?.charAt(0).toUpperCase()}
                              </div>
                              <div className="flex flex-col items-start truncate text-left">
                                <span className="text-sm font-bold text-gray-900 dark:text-gray-100 leading-tight truncate w-full flex items-center gap-1">
                                  {b.banco} <span className="text-[10px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded">@{b.autor_nome}</span>
                                </span>
                                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate w-full mt-0.5">{b.nome}</span>
                              </div>
                            </div>
                          );
                        }
                      )()
                    ) : (
                      <span className="text-gray-400 font-bold text-sm ml-1">Selecione a instituição...</span>
                    )}
                    <svg className={`w-5 h-5 text-gray-400 transition-transform shrink-0 ${isBancoDropdownOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                  </button>

                  {isBancoDropdownOpen && (
                    <div className="absolute top-[calc(100%+8px)] left-0 w-full bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden z-[100] max-h-56 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200 custom-scrollbar">
                      <div className="px-4 py-1.5 text-[10px] font-semibold border-y border-white/50 dark:border-gray-700/50 bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">Bancos cadastrados</div>
                      <ul className="divide-y divide-gray-50 dark:divide-gray-700">
                        {bancos.filter((b) => !somenteMinhasContas || b.user_id === userId).map((banco) => {
                          const fotoBanco = mapPerfis[banco.autor_nome];
                          return (
                            <li key={banco.id}>
                              <button type="button" onClick={() => { setBancoId(banco.id); setIsBancoDropdownOpen(false); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex items-center gap-3 active:bg-gray-100 dark:active:bg-gray-600 bg-white dark:bg-gray-800">
                                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 overflow-hidden">
                                  {fotoBanco ? <img src={fotoBanco} className="w-full h-full object-cover" alt="" /> : banco.autor_nome?.charAt(0).toUpperCase()}
                                </div>
                                <div className="flex flex-col truncate">
                                  <span className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate flex items-center gap-1">
                                    {banco.banco} <span className="text-[10px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded">@{banco.autor_nome}</span>
                                  </span>
                                  <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate mt-0.5">{banco.nome}</span>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                        <li key="dinheiro_caixinha">
                          <button type="button" onClick={() => { setBancoId("dinheiro"); setIsBancoDropdownOpen(false); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex items-center gap-3 active:bg-gray-100 dark:active:bg-gray-600 bg-white dark:bg-gray-800">
                            <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">💵</div>
                            <div className="flex flex-col truncate">
                              <span className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">Cofre físico</span>
                              <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate mt-0.5">Dinheiro em espécie</span>
                            </div>
                          </button>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
                
                <div className="mt-3 flex items-center gap-2 relative z-0">
                  <input type="checkbox" id="filtroBancosCaix" checked={somenteMinhasContas} onChange={(e) => setSomenteMinhasContas(e.target.checked)} className="w-4 h-4 text-blue-600 bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600 rounded focus:ring-blue-500 cursor-pointer" />
                  <label htmlFor="filtroBancosCaix" className="text-xs font-bold text-gray-500 dark:text-gray-400 cursor-pointer select-none">Mostrar apenas os meus bancos</label>
                </div>

                <div className="pt-2">
                  <button type="submit" disabled={isSubmitting} className="w-full py-3.5 rounded-xl text-white bg-gray-900 hover:bg-black dark:bg-blue-600 dark:hover:bg-blue-700 font-semibold tracking-wide transition shadow-md active:scale-[0.97] disabled:opacity-50">
                    {isSubmitting ? "Salvando..." : caixinhaId ? "Salvar alterações" : "Salvar Caixinha"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        
        {isModalAcaoOpen && caixinhaAlvo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsModalAcaoOpen(false)}></div>
            <div className="relative bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-md overflow-visible animate-in zoom-in-95 duration-200 border border-gray-100 dark:border-gray-700">
              
              <div className={`px-6 py-5 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center rounded-t-3xl ${tipoAcao === 'rendimento' ? 'bg-blue-50 dark:bg-blue-900/20' : tipoAcao === 'aporte' ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
                <div>
                  <h3 className={`text-lg font-semibold flex items-center gap-2 ${tipoAcao === 'rendimento' ? 'text-blue-700 dark:text-blue-400' : tipoAcao === 'aporte' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
                    {tipoAcao === 'rendimento' ? 'Atualizar rendimento' : tipoAcao === 'aporte' ? 'Guardar dinheiro' : 'Resgatar dinheiro'}
                  </h3>
                  <p className="text-[11px] font-bold text-gray-600 dark:text-gray-400 mt-1">{caixinhaAlvo.nome} • Saldo atual: {formatarMoeda(caixinhaAlvo.saldo)}</p>
                </div>
                <button type="button" onClick={() => setIsModalAcaoOpen(false)} className="text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 text-2xl font-bold self-start">&times;</button>
              </div>
              
              <form onSubmit={handleSalvarAcao} className="p-6 space-y-5">
                {tipoAcao === 'rendimento' && (
                  <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50 text-xs font-bold text-blue-800 dark:text-blue-400 leading-relaxed">O rendimento não altera o saldo do seu Dashboard diário. Ele apenas multiplica o valor desta caixinha.</div>
                )}
                {tipoAcao === 'aporte' && (
                  <div className="bg-green-50/50 dark:bg-green-900/10 p-4 rounded-xl border border-green-100 dark:border-green-900/50 text-xs font-bold text-green-800 dark:text-green-400 leading-relaxed">Isso vai gerar uma <u>Despesa</u> no seu Dashboard diário para tirar o dinheiro da sua conta corrente.</div>
                )}
                {tipoAcao === 'resgate' && (
                  <div className="bg-red-50/50 dark:bg-red-900/10 p-4 rounded-xl border border-red-100 dark:border-red-900/50 text-xs font-bold text-red-800 dark:text-red-400 leading-relaxed">Isso vai gerar uma <u>Receita</u> no seu Dashboard diário simulando o dinheiro voltando para a sua conta.</div>
                )}

                <div className="flex gap-4">
                  <div className="flex-[2]">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Qual o valor? (R$)</label>
                    <input type="number" step="0.01" required value={valorAcao} onChange={(e) => setValorAcao(e.target.value)} placeholder="0.00" className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-3 text-lg font-semibold text-gray-900 dark:text-gray-100 focus:ring-4 focus:border-blue-500 focus:ring-blue-500/20 transition" />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Data</label>
                    <input type="date" required value={dataAcao} onChange={(e) => setDataAcao(e.target.value)} className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:ring-4 focus:border-blue-500 focus:ring-blue-500/20 transition" />
                  </div>
                </div>

                {tipoAcao !== 'rendimento' && (
                  <div className={`relative ${isContaPonteDropdownOpen ? "z-50" : "z-30"}`}>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">{tipoAcao === 'aporte' ? 'O dinheiro vai sair de qual conta sua?' : 'O dinheiro vai cair em qual conta sua?'}</label>
                    <button type="button" onClick={() => setIsContaPonteDropdownOpen(!isContaPonteDropdownOpen)} className="flex items-center justify-between w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-2.5 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 transition h-[55px]">
                      {contaPonteId ? (() => {
                        const selected = contasCorrentes.find((c) => c.id === contaPonteId);
                        if (!selected) return <span className="text-gray-400 font-bold text-sm ml-1">Selecione...</span>;
                        const fotoConta = mapPerfis[selected.autor_nome];
                        const isDinheiro = selected.tipo === "dinheiro";
                        return (
                          <div className="flex items-center gap-3 overflow-hidden">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 overflow-hidden ${isDinheiro ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'}`}>
                              {isDinheiro ? "💵" : (fotoConta ? <img src={fotoConta} className="w-full h-full object-cover" alt="" /> : selected.autor_nome?.charAt(0).toUpperCase())}
                            </div>
                            <div className="flex flex-col items-start truncate text-left">
                              <span className="text-sm font-bold text-gray-900 dark:text-gray-100 leading-tight truncate w-full">{selected.nome}</span>
                              <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate w-full mt-0.5">{isDinheiro ? "Dinheiro físico" : `${selected.banco_vinculado?.banco} • @${selected.autor_nome}`}</span>
                            </div>
                          </div>
                        );
                      })() : (<span className="text-gray-400 font-bold text-sm ml-1">Selecione a conta corrente/física...</span>)}
                      <svg className={`w-5 h-5 text-gray-400 transition-transform shrink-0 ${isContaPonteDropdownOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                    </button>

                    {isContaPonteDropdownOpen && (
                      <div className="absolute top-[calc(100%+8px)] left-0 w-full bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden z-[100] max-h-56 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200 custom-scrollbar">
                        <div className="px-4 py-1.5 text-[10px] font-semibold border-y border-white/50 dark:border-gray-700/50 bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">Contas disponíveis</div>
                        <ul className="divide-y divide-gray-50 dark:divide-gray-700">
                          {contasCorrentes.filter(c => !somenteMinhasContas || c.user_id === userId).map((c) => {
                            const fotoConta = mapPerfis[c.autor_nome];
                            const isDinheiro = c.tipo === "dinheiro";
                            return (
                              <li key={c.id}>
                                <button type="button" onClick={() => { setContaPonteId(c.id); setIsContaPonteDropdownOpen(false); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex items-center gap-3 active:bg-gray-100 dark:active:bg-gray-600 bg-white dark:bg-gray-800">
                                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 overflow-hidden ${isDinheiro ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'}`}>
                                    {isDinheiro ? "💵" : (fotoConta ? <img src={fotoConta} className="w-full h-full object-cover" alt="" /> : c.autor_nome?.charAt(0).toUpperCase())}
                                  </div>
                                  <div className="flex flex-col truncate">
                                    <span className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{c.nome}</span>
                                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 truncate mt-0.5">{isDinheiro ? "Dinheiro físico" : `${c.banco_vinculado?.banco} • @${c.autor_nome}`}</span>
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                    <div className="mt-3 flex items-center gap-2">
                      <input type="checkbox" id="filtroContasPonte" checked={somenteMinhasContas} onChange={(e) => setSomenteMinhasContas(e.target.checked)} className="w-4 h-4 text-blue-600 bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600 rounded focus:ring-blue-500 cursor-pointer" />
                      <label htmlFor="filtroContasPonte" className="text-xs font-bold text-gray-500 dark:text-gray-400 cursor-pointer select-none">Mostrar apenas as minhas contas</label>
                    </div>
                  </div>
                )}

                <div className="pt-2 relative z-0">
                  <button type="submit" disabled={isSubmitting} className={`w-full py-4 rounded-xl text-white font-semibold tracking-wide transition shadow-md active:scale-[0.97] disabled:opacity-50 ${tipoAcao === 'rendimento' ? 'bg-blue-600 hover:bg-blue-700' : tipoAcao === 'aporte' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}>
                    {isSubmitting ? "Processando..." : "Confirmar movimentação"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {transfOrigem && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setTransfOrigem(null)}></div>
            <div className="relative bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-md border border-gray-100 dark:border-gray-700 animate-in zoom-in-95 duration-200">
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/80 flex justify-between items-center rounded-t-3xl">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Transferir entre caixinhas</h3>
                  <p className="text-[11px] font-bold text-gray-600 dark:text-gray-400 mt-1">{transfOrigem.nome} • Saldo atual: {formatarMoeda(Number(transfOrigem.saldo))}</p>
                </div>
                <button type="button" onClick={() => setTransfOrigem(null)} className="text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 text-2xl font-bold self-start">&times;</button>
              </div>
              <form onSubmit={handleTransferir} className="p-6 space-y-5">
                <div className="bg-gray-50 dark:bg-gray-900/40 p-4 rounded-xl border border-gray-100 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 leading-relaxed">O dinheiro muda de caixinha sem gerar lançamento no Dashboard. O Patrimônio total não muda.</div>
                <div className="flex bg-gray-200 dark:bg-gray-900 p-1 rounded-xl gap-1">
                  {(["existente", "nova"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setTransfModo(m)} className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${transfModo === m ? "bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-400 shadow-sm" : "text-gray-500 dark:text-gray-400"}`}>
                      {m === "existente" ? "Caixinha existente" : "Caixinha nova"}
                    </button>
                  ))}
                </div>
                {transfModo === "existente" ? (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Para qual caixinha?</label>
                    <select value={transfDestinoId} onChange={(e) => setTransfDestinoId(e.target.value)} className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 outline-none transition">
                      <option value="">Selecione...</option>
                      {caixinhas.filter((x) => x.ativo !== false && x.id !== transfOrigem.id).map((x) => (
                        <option key={x.id} value={x.id}>{x.nome} • {x.banco?.banco || "Cofre físico"} • {formatarMoeda(Number(x.saldo))}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Nome da nova caixinha</label>
                      <input type="text" value={transfNomeNova} onChange={(e) => setTransfNomeNova(e.target.value)} placeholder="Ex: CDB 2028, Fundo X..." className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 outline-none transition" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Onde este dinheiro vai ficar?</label>
                      <select value={transfBancoNova} onChange={(e) => setTransfBancoNova(e.target.value)} className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 outline-none transition">
                        {bancos.map((b) => <option key={b.id} value={b.id}>{b.banco} • {b.nome} • @{b.autor_nome}</option>)}
                        <option value="dinheiro">Cofre físico</option>
                      </select>
                    </div>
                  </>
                )}
                <div className="flex gap-4">
                  <div className="flex-[2]">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Qual o valor? (R$)</label>
                    <input type="number" step="0.01" required value={transfValor} onChange={(e) => setTransfValor(e.target.value)} placeholder="0.00" className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-3 text-lg font-semibold text-gray-900 dark:text-gray-100 focus:ring-4 focus:border-blue-500 focus:ring-blue-500/20 transition" />
                    <button type="button" onClick={() => setTransfValor(Number(transfOrigem.saldo).toFixed(2))} className="mt-1 text-xs font-bold text-blue-600 dark:text-blue-400">Transferir tudo</button>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Data</label>
                    <input type="date" required value={transfData} onChange={(e) => setTransfData(e.target.value)} className="block w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 p-3 text-sm font-bold text-gray-900 dark:text-gray-100 focus:ring-4 focus:border-blue-500 focus:ring-blue-500/20 transition" />
                  </div>
                </div>
                <button type="submit" disabled={isSubmitting} className="w-full py-4 rounded-xl text-white font-semibold tracking-wide transition shadow-md active:scale-[0.97] disabled:opacity-50 bg-blue-600 hover:bg-blue-700">
                  {isSubmitting ? "Processando..." : transfModo === "nova" ? "Criar caixinha e transferir" : "Confirmar transferência"}
                </button>
              </form>
            </div>
          </div>
        )}

        {confirmacao && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmacao(null)}></div>
            <div className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-gray-100 dark:border-gray-700 animate-in zoom-in-95 duration-200">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">{confirmacao.titulo}</h3>
              <p className="text-sm font-bold text-gray-600 dark:text-gray-300 mb-5 leading-relaxed">{confirmacao.mensagem}</p>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={confirmacao.onPrimario} className={`w-full py-3 rounded-xl font-semibold text-white transition active:scale-[0.97] ${confirmacao.tom === "perigo" ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"}`}>{confirmacao.primarioLabel}</button>
                {confirmacao.secundarioLabel && (
                  <button type="button" onClick={confirmacao.onSecundario} className="w-full py-3 rounded-xl font-bold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition active:scale-[0.97]">{confirmacao.secundarioLabel}</button>
                )}
                <button type="button" onClick={() => setConfirmacao(null)} className="w-full py-2.5 rounded-xl font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition">Cancelar</button>
              </div>
            </div>
          </div>
        )}

      </div>
    </>
  );
}