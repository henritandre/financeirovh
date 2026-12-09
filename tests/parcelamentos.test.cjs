const {test} = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');
const carregar = (arq) => { const c = {exports:{}}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(arq,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText, c); return c.exports; };
const P = carregar('lib/parcelamentos.ts');

// Cópia literal da regra do Dashboard Clássico (app/dashboard/page.tsx, gruposParcelamento), sem a busca.
function classico(transacoes, usuariosSelecionados) {
  const regexParcela = /^(.*) \((\d+)\/(\d+)\)$/;
  const grupos = {};
  transacoes.forEach((t) => {
    if (t.tipo === "transferencia") return;
    const m = t.descricao?.match(regexParcela);
    if (!m) return;
    const chave = String(t.criado_em);
    if (!grupos[chave]) {
      grupos[chave] = { id: chave, descricaoBase: m[1], totalParcelas: Number(m[3]), categoriaNome: t.categorias?.nome || "Sem categoria", contaNome: t.conta_origem?.nome || "—", autor_nome: t.autor_nome || "Usuário", itens: [] };
    }
    grupos[chave].itens.push(t);
  });
  return Object.values(grupos)
    .map((g) => { const itens = [...g.itens].sort((a, b) => a.data.localeCompare(b.data)); return { ...g, itens, valorTotal: itens.reduce((acc, t) => acc + Number(t.valor), 0), primeiraData: itens[0]?.data || "" }; })
    .filter((g) => g.autor_nome === "Família" || usuariosSelecionados.includes(g.autor_nome))
    .sort((a, b) => b.primeiraData.localeCompare(a.primeiraData));
}

const cartao = { nome: 'Nubank crédito', tipo: 'credito', banco_vinculado: { banco: 'Nubank' } };
const parcelas = (desc, n, inicio, valor, criado, autor = 'Ana', extra = {}) => Array.from({ length: n }, (_, i) => {
  const d = new Date(inicio + 'T00:00:00'); d.setMonth(d.getMonth() + i);
  return { id: `${criado}-${i}`, descricao: `${desc} (${i + 1}/${n})`, tipo: 'despesa', valor, data: d.toISOString().slice(0, 10), criado_em: criado, autor_nome: autor, categorias: { nome: 'Casa' }, conta_origem: cartao, ...extra };
});
const base = [
  ...parcelas('Geladeira', 10, '2026-06-15', 300, 'c1'),
  ...parcelas('Tênis', 3, '2026-01-10', '99.90', 'c2', 'Bia'),
  ...parcelas('Sofá', 6, '2026-09-05', 500, 'c3', 'Família'),
  { id: 'x', descricao: 'Mercado', tipo: 'despesa', valor: 50, data: '2026-12-01', criado_em: 'c4', autor_nome: 'Ana' },
  { id: 'y', descricao: 'Reserva (1/2)', tipo: 'transferencia', valor: 50, data: '2026-12-01', criado_em: 'c5', autor_nome: 'Ana' },
];
const hoje = new Date(2026, 11, 8);

test('mesmos grupos, ordem e totais que o Clássico', () => {
  for (const usuarios of [['Ana', 'Bia'], ['Ana'], []]) {
    const esperado = classico(base, usuarios);
    const obtido = P.agruparParcelamentos(base, { usuarios, hoje });
    assert.deepEqual(JSON.parse(JSON.stringify(obtido.map((g) => [g.id, g.descricaoBase, g.totalParcelas, g.categoriaNome, g.contaNome, g.autor_nome, g.valorTotal, g.primeiraData, g.itens.map((t) => t.id).join()]))),
      esperado.map((g) => [g.id, g.descricaoBase, g.totalParcelas, g.categoriaNome, g.contaNome, g.autor_nome, g.valorTotal, g.primeiraData, g.itens.map((t) => t.id).join()]));
  }
});

test('em aberto conta parcelas a partir do mês atual', () => {
  const g = Object.fromEntries(P.agruparParcelamentos(base, { usuarios: ['Ana', 'Bia'], hoje }).map((x) => [x.descricaoBase, x]));
  assert.equal(g['Geladeira'].emAberto, true);
  assert.equal(g['Geladeira'].parcelasRestantes, 4); // dez, jan, fev, mar
  assert.equal(g['Geladeira'].valorRestante, 1200);
  assert.equal(g['Geladeira'].proximaData, '2026-12-15');
  assert.equal(g['Tênis'].emAberto, false);
  assert.equal(g['Tênis'].proximaData, null);
  assert.equal(g['Sofá'].bancoNome, 'Nubank');
  const abertos = P.filtrarAbertos(Object.values(g), true).map((x) => x.descricaoBase).sort();
  assert.deepEqual(abertos, ['Geladeira', 'Sofá']);
  assert.equal(P.filtrarAbertos(Object.values(g), false).length, 3);
});

test('parâmetro salvo como boolean ou string', () => {
  assert.equal(P.lerApenasAbertos(true), true);
  assert.equal(P.lerApenasAbertos('true'), true);
  assert.equal(P.lerApenasAbertos(false), false);
  assert.equal(P.lerApenasAbertos(undefined), false);
});

test('ordenação por critério e direção', () => {
  const grupos = JSON.parse(JSON.stringify(P.agruparParcelamentos(base, { hoje })));
  const ids = (o) => P.ordenarParcelamentos(grupos, o).map((g) => g.descricaoBase).join(',');
  assert.equal(ids({ criterio: 'recentes', direcao: 'desc' }), 'Sofá,Geladeira,Tênis');
  assert.equal(ids({ criterio: 'valorTotal', direcao: 'desc' }), 'Sofá,Geladeira,Tênis'); // 3000 empata: mais recente antes
  assert.equal(ids({ criterio: 'valorTotal', direcao: 'asc' }), 'Tênis,Sofá,Geladeira');
  assert.equal(ids({ criterio: 'valorParcela', direcao: 'desc' }), 'Sofá,Geladeira,Tênis');
  assert.equal(ids({ criterio: 'totalParcelas', direcao: 'desc' }), 'Geladeira,Sofá,Tênis');
  assert.equal(ids({ criterio: 'restantes', direcao: 'desc' }), 'Geladeira,Sofá,Tênis');
  assert.equal(ids({ criterio: 'proxima', direcao: 'asc' }), 'Sofá,Geladeira,Tênis'); // sofá 05/12, geladeira 15/12, tênis quitado no fim
  assert.equal(ids({ criterio: 'proxima', direcao: 'desc' }), 'Geladeira,Sofá,Tênis');
});

test('clicar de novo inverte; critério novo usa a direção inicial', () => {
  assert.deepEqual({ ...P.proximaOrdem({ criterio: 'valorTotal', direcao: 'desc' }, 'valorTotal') }, { criterio: 'valorTotal', direcao: 'asc' });
  assert.deepEqual({ ...P.proximaOrdem({ criterio: 'valorTotal', direcao: 'asc' }, 'proxima') }, { criterio: 'proxima', direcao: 'asc' });
});

test('resumirGrupo completa o grupo do Clássico', () => {
  const g = P.resumirGrupo({ itens: [{ data: '2026-11-15', valor: 10 }, { data: '2026-12-15', valor: 10 }, { data: '2027-01-15', valor: 12 }] }, hoje);
  assert.equal(g.parcelasRestantes, 2); assert.equal(g.valorRestante, 22); assert.equal(g.proximaData, '2026-12-15'); assert.equal(g.emAberto, true);
});
