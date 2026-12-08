const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/buscarTodas.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
const { buscarTodas } = context.exports;

// Simula o Supabase: cada consulta devolve no máximo `max` linhas do intervalo pedido.
const tabela = (n, max = 1000, falhaNa = -1) => {
  const linhas = Array.from({ length: n }, (_, i) => ({ id: i }));
  const pedidos = [];
  const montar = () => ({
    range: async (de, ate) => {
      pedidos.push([de, ate]);
      if (pedidos.length - 1 === falhaNa) return { data: null, error: { message: 'falhou' } };
      return { data: linhas.slice(de, Math.min(ate + 1, de + max)), error: null };
    },
  });
  return { montar, pedidos };
};

test('traz todas as linhas acima do limite de 1000', async () => {
  const { montar, pedidos } = tabela(2345);
  const { data, error } = await buscarTodas(montar);
  assert.equal(error, null);
  assert.equal(data.length, 2345);
  assert.equal(data.map((l) => l.id).join(','), Array.from({ length: 2345 }, (_, i) => i).join(','));
  assert.equal(pedidos.length, 3);
});

test('múltiplo exato do tamanho faz uma consulta extra vazia e para', async () => {
  const { montar, pedidos } = tabela(2000);
  const { data } = await buscarTodas(montar);
  assert.equal(data.length, 2000);
  assert.equal(pedidos.length, 3);
});

test('tabela vazia devolve lista vazia', async () => {
  const { data, error } = await buscarTodas(tabela(0).montar);
  assert.equal(error, null);
  assert.equal(data.length, 0);
});

test('erro em qualquer página não devolve dados parciais', async () => {
  const { data, error } = await buscarTodas(tabela(2500, 1000, 1).montar);
  assert.equal(data, null);
  assert.ok(error);
});
