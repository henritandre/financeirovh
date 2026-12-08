const {test} = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');
const c = {exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/buscaLancamentos.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText, c);
const B = c.exports;

const nubank = { nome: 'Nubank crédito', tipo: 'credito', banco_vinculado: { banco: 'Nubank' } };
const inter = { nome: 'Inter Pix', tipo: 'corrente', banco_vinculado: { banco: 'Banco Inter' } };
const L = [
  { id: 1, descricao: 'Padaria São João', valor: 45.9, tipo: 'despesa', autor_nome: 'Ana', categorias: { nome: 'Alimentação' }, conta_origem: nubank },
  { id: 2, descricao: 'Salário', valor: '3200', tipo: 'receita', autor_nome: 'Bia', categorias: { nome: 'Renda' }, conta_origem: inter },
  { id: 3, descricao: 'Aluguel', valor: 1234.5, tipo: 'despesa', autor_nome: 'Ana', categorias: { nome: 'Moradia' }, conta_origem: inter },
  { id: 4, descricao: 'Pagamento fatura', valor: 145, tipo: 'transferencia', autor_nome: 'Ana', conta_origem: inter, conta_destino: nubank },
];
const ids = (b) => B.filtrarPorBusca(L, b).map((t) => t.id);

test('vazio devolve tudo', () => assert.deepEqual(ids('  '), [1, 2, 3, 4]));
test('descrição sem acento e sem caixa', () => assert.deepEqual(ids('sao joao'), [1]));
test('categoria', () => assert.deepEqual(ids('moradia'), [3]));
test('banco', () => { assert.deepEqual(ids('nubank'), [1, 4]); assert.deepEqual(ids('inter'), [2, 3, 4]); });
test('valor em vários formatos', () => {
  assert.deepEqual(ids('45'), [1, 4]);
  assert.deepEqual(ids('45,9'), [1]);
  assert.deepEqual(ids('R$ 45,90'), [1]);
  assert.deepEqual(ids('1.234,50'), [3]);
  assert.deepEqual(ids('1234'), [3]);
  assert.deepEqual(ids('3200,00'), [2]);
  assert.deepEqual(ids('45,'), [1, 4]);
});
test('várias palavras combinam (E)', () => {
  assert.deepEqual(ids('inter 1234'), [3]);
  assert.deepEqual(ids('alimentacao nubank'), [1]);
  assert.deepEqual(ids('padaria inter'), []);
});
test('grupo de parcelamento casa por total ou parcela', () => {
  const g = { descricaoBase: 'Geladeira', categoriaNome: 'Casa', contaNome: 'Nubank crédito', bancoNome: 'Nubank', valorTotal: 3000, itens: [{ descricao: 'Geladeira (1/10)', valor: 300 }] };
  assert.equal(B.casaBuscaGrupo(g, 'geladeira'), true);
  assert.equal(B.casaBuscaGrupo(g, '3.000'), true);
  assert.equal(B.casaBuscaGrupo(g, '300,00'), true);
  assert.equal(B.casaBuscaGrupo(g, 'nubank casa'), true);
  assert.equal(B.casaBuscaGrupo(g, 'sofa'), false);
});
