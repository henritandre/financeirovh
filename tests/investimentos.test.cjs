// Garante que lib/investimentos.ts calcula e grava exatamente o que a tela Clássica fazia.
// tests/referencias/investimentos-classico.txt é o bloco original de app/investimentos/page.tsx.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const transpila = (codigo) => ts.transpileModule(codigo, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const globais = () => ({ exports: {}, Date, Math, Number, String, Array, Object, Set, JSON, parseFloat, Error });

const ctx = globais();
ctx.require = (m) => (m === './supabase' ? { supabase: {} } : require(m));
vm.runInNewContext(transpila(fs.readFileSync('lib/investimentos.ts', 'utf8')), ctx);
const L = ctx.exports;

const CORES = ['#a', '#b', '#c', '#d', '#e', '#f', '#g', '#h'];
const PALETA = { categorias: CORES };
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// Referência: o bloco original, com as mesmas dependências que ele tinha na tela.
const bloco = fs.readFileSync('tests/referencias/investimentos-classico.txt', 'utf8').replace('const hojeD = new Date();', 'const hojeD = new Date(__hoje);');
const usados = ['caixinhasVisiveis', 'totalInvestido', 'qtdArquivadas', 'saldoArquivadas', 'mesesEvolucao', 'labelsEvolucao', 'seriePatrimonio', 'serieAportes', 'serieRendimentos', 'totalAportado', 'totalRendido', 'patrimonioAtual', 'rentabilidade', 'variacaoMes', 'porCaixinhaAtiva', 'seriesPorCaixinha'];
const ctxRef = globais();
vm.runInNewContext(transpila(`exports.original = function (caixinhas, historico, usuariosSelecionados, aba, __hoje, PALETA, MESES_CURTOS) {\n${bloco}\nreturn { ${usados.join(', ')} };\n};`), ctxRef);
const { original } = ctxRef.exports;

const eq = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

function gerar(semente) {
  let s = semente;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const autores = ['ana', 'beto', null];
  const caixinhas = Array.from({ length: 3 + Math.floor(r() * 7) }, (_, i) => ({
    id: `cx${i}`, nome: `Caixinha ${i}`, autor_nome: autores[Math.floor(r() * 3)], saldo: (r() * 5000).toFixed(2), ativo: r() < 0.25 ? false : r() < 0.5 ? null : true,
  }));
  const tipos = ['aporte', 'resgate', 'rendimento'];
  const historico = Array.from({ length: Math.floor(r() * 120) }, () => {
    const d = new Date(2023 + Math.floor(r() * 4), Math.floor(r() * 12), 1 + Math.floor(r() * 28));
    const tipo = tipos[Math.floor(r() * 3)];
    return { caixinha_id: r() < 0.95 ? caixinhas[Math.floor(r() * caixinhas.length)].id : 'sumiu', tipo, valor: String(((tipo === 'rendimento' ? r() - 0.3 : r()) * 800).toFixed(2)), data: d.toISOString().slice(0, 10) };
  }).sort((a, b) => a.data.localeCompare(b.data));
  return { caixinhas, historico };
}

test('evolução, totais e séries iguais aos da Clássica', () => {
  const hoje = new Date(2026, 11, 8);
  for (let semente = 1; semente <= 60; semente++) {
    const { caixinhas, historico } = gerar(semente);
    for (const sel of [['ana', 'beto', 'Usuário'], ['ana'], ['beto', 'Usuário'], []]) {
      const ref = original(caixinhas, historico, sel, 'ativas', hoje, PALETA, MESES_CURTOS);
      const visiveis = caixinhas.filter((c) => sel.includes(L.autorDe(c)));
      eq(visiveis, ref.caixinhasVisiveis, `visíveis ${semente}`);
      eq(L.resumoCaixinhas(visiveis), { totalInvestido: ref.totalInvestido, qtdArquivadas: ref.qtdArquivadas, saldoArquivadas: ref.saldoArquivadas }, `resumo ${semente}`);
      const ev = L.calcularEvolucao(visiveis, historico, CORES, hoje);
      eq(ev.meses, ref.mesesEvolucao, `meses ${semente}`);
      eq(ev.labels, ref.labelsEvolucao);
      for (const k of ['seriePatrimonio', 'serieAportes', 'serieRendimentos', 'totalAportado', 'totalRendido', 'patrimonioAtual', 'rentabilidade', 'variacaoMes', 'seriesPorCaixinha']) eq(ev[k], ref[k], `${k} ${semente}`);
      eq(ev.porCaixinhaAtiva.map(({ id, ...resto }) => resto), ref.porCaixinhaAtiva, `porCaixinha ${semente}`);
    }
  }
});

test('filtro "Visão de" lista as mesmas pessoas', () => {
  const ref = (cx, bc, eu) => Array.from(new Set([...cx.map((c) => c.autor_nome || 'Usuário'), ...bc.map((b) => b.autor_nome || 'Usuário'), eu || 'Usuário'].filter((n) => n && n !== 'Família')));
  const cx = [{ autor_nome: 'ana' }, { autor_nome: null }, { autor_nome: 'Família' }];
  const bc = [{ autor_nome: 'beto' }, { autor_nome: 'ana' }];
  eq(L.usuariosDisponiveis(cx, bc, 'carla'), ref(cx, bc, 'carla'));
  eq(L.usuariosDisponiveis(cx, bc, ''), ref(cx, bc, ''));
});

// Cópia fiel de handleSalvarAcao da Clássica (validação + payloads + novo saldo)
function acaoClassica(tipoAcao, valorAcao, caixinhaAlvo, dataAcao, contaPonteId, userId, username) {
  const valNumerico = parseFloat(valorAcao.replace(',', '.'));
  if (valNumerico < 0) return { erro: 'O valor não pode ser negativo.' };
  if (tipoAcao !== 'rendimento' && valNumerico <= 0) return { erro: 'O valor deve ser maior que zero.' };
  if (tipoAcao === 'resgate' && valNumerico > caixinhaAlvo.saldo) return { erro: 'Saldo insuficiente.' };
  if (tipoAcao !== 'rendimento' && !contaPonteId) return { erro: 'conta' };
  let transacao = null;
  if (tipoAcao === 'aporte' || tipoAcao === 'resgate') {
    transacao = { user_id: userId, autor_nome: username, tipo: tipoAcao === 'aporte' ? 'despesa' : 'receita', valor: valNumerico, data: dataAcao, descricao: tipoAcao === 'aporte' ? `Guardou: ${caixinhaAlvo.nome}` : `Resgate: ${caixinhaAlvo.nome}`, conta_id: contaPonteId };
  }
  let valorParaHistorico = valNumerico; let novoSaldo = 0;
  if (tipoAcao === 'rendimento') { valorParaHistorico = valNumerico - Number(caixinhaAlvo.saldo); novoSaldo = valNumerico; }
  else { novoSaldo = tipoAcao === 'resgate' ? Number(caixinhaAlvo.saldo) - valNumerico : Number(caixinhaAlvo.saldo) + valNumerico; }
  const historico = { caixinha_id: caixinhaAlvo.id, user_id: userId, tipo: tipoAcao, valor: valorParaHistorico, data: dataAcao, descricao: tipoAcao === 'rendimento' ? 'Atualização de saldo' : (tipoAcao === 'aporte' ? 'Aporte realizado' : 'Resgate realizado') };
  return { transacao, historico, novoSaldo };
}

test('guardar, resgatar e rendimento gravam o mesmo que a Clássica', () => {
  const cx = { id: 'c1', nome: 'Viagem', saldo: '100.50' };
  const casos = [];
  for (const tipo of ['aporte', 'resgate', 'rendimento']) for (const v of ['0', '-5', '10', '10,25', '100.50', '100.51', '250', '0.004']) for (const conta of ['', 'k1']) casos.push([tipo, v, conta]);
  for (const [tipo, v, conta] of casos) {
    const ref = acaoClassica(tipo, v, cx, '2026-12-08', conta, 'u1', 'ana');
    const valor = L.lerValor(v);
    const erro = L.validarAcao(tipo, valor, Number(cx.saldo), conta);
    if (ref.erro) {
      assert.ok(erro, `${tipo} ${v} ${conta}: deveria recusar`);
      if (ref.erro !== 'conta') assert.equal(erro, ref.erro);
      continue;
    }
    assert.equal(erro, null, `${tipo} ${v} ${conta}: deveria aceitar`);
    const novo = L.montarAcao(tipo, valor, cx, '2026-12-08', conta, 'u1', 'ana');
    eq(novo.transacao, ref.transacao, `${tipo} ${v}`);
    eq(novo.historico, ref.historico, `${tipo} ${v}`);
    assert.equal(novo.novoSaldo, ref.novoSaldo);
  }
});

test('texto vazio é recusado (a Clássica dependia do required do campo)', () => {
  assert.equal(L.validarAcao('rendimento', L.lerValor(''), 10, ''), 'Informe o valor.');
});

test('caixinha e liquidação no formato da Clássica', () => {
  eq(L.montarCaixinha('Viagem', 'dinheiro', 'u1', 'ana'), { user_id: 'u1', autor_nome: 'ana', nome: 'Viagem', banco_id: null });
  eq(L.montarCaixinha('Viagem', '', 'u1', 'ana'), { user_id: 'u1', autor_nome: 'ana', nome: 'Viagem', banco_id: null });
  eq(L.montarCaixinha('Viagem', 'b1', 'u1', 'ana'), { user_id: 'u1', autor_nome: 'ana', nome: 'Viagem', banco_id: 'b1' });
  eq(L.montarLiquidacao({ id: 'c1', saldo: '12.34' }, 'u1', '2026-12-08'), { caixinha_id: 'c1', user_id: 'u1', tipo: 'rendimento', valor: -12.34, data: '2026-12-08', descricao: 'Liquidação de saldo residual', transacao_id: null });
});

test('transferência: resgate na origem e aporte no destino, sem extrato', () => {
  const o = { id: 'o', nome: 'Caixinha Nubank', saldo: '1000.10' };
  const d = { id: 'd', nome: 'CDB Y', saldo: '50' };
  const t = L.montarTransferencia(o, d, 1000.1, '2026-12-08', 'u1');
  eq(t.historico, [
    { caixinha_id: 'o', user_id: 'u1', tipo: 'resgate', valor: 1000.1, data: '2026-12-08', descricao: 'Transferência para CDB Y', transacao_id: null },
    { caixinha_id: 'd', user_id: 'u1', tipo: 'aporte', valor: 1000.1, data: '2026-12-08', descricao: 'Transferência de Caixinha Nubank', transacao_id: null },
  ]);
  assert.equal(t.novoSaldoOrigem, 0);
  assert.equal(t.novoSaldoDestino, 1050.1);
});

test('transferência não muda patrimônio, total guardado nem rendimento', () => {
  const hoje = new Date(2026, 11, 8);
  for (let semente = 1; semente <= 30; semente++) {
    const { caixinhas, historico } = gerar(semente);
    const antes = L.calcularEvolucao(caixinhas, historico, CORES, hoje);
    const t = L.montarTransferencia(caixinhas[0], caixinhas[1], 123.45, '2026-12-01', 'u1');
    const depois = L.calcularEvolucao(caixinhas, [...historico, ...t.historico], CORES, hoje);
    for (const k of ['patrimonioAtual', 'totalAportado', 'totalRendido']) assert.ok(Math.abs(antes[k] - depois[k]) < 1e-6, `${k} ${semente}`);
  }
});

test('validação da transferência', () => {
  assert.equal(L.validarTransferencia(10, 100, 'a', ''), 'Escolha a caixinha de destino.');
  assert.equal(L.validarTransferencia(10, 100, 'a', 'a'), 'Escolha uma caixinha diferente da de origem.');
  assert.equal(L.validarTransferencia(NaN, 100, 'a', 'b'), 'Informe o valor.');
  assert.equal(L.validarTransferencia(0, 100, 'a', 'b'), 'O valor deve ser maior que zero.');
  assert.equal(L.validarTransferencia(100.02, 100, 'a', 'b'), 'Saldo insuficiente.');
  assert.equal(L.validarTransferencia(100, 100, 'a', 'b'), null);
});

test('movimentações: mais recente primeiro, com sinal', () => {
  const h = [{ caixinha_id: 'a', tipo: 'aporte', valor: '10', data: '2026-01-01', transacao_id: 't1' }, { caixinha_id: 'b', tipo: 'aporte', valor: '5', data: '2026-01-02' }, { caixinha_id: 'a', tipo: 'resgate', valor: '3', data: '2026-02-01', transacao_id: null }];
  eq(L.movimentacoesDa('a', h).map((m) => [m.data, m.efeito, m.noExtrato]), [['2026-02-01', -3, false], ['2026-01-01', 10, true]]);
});
