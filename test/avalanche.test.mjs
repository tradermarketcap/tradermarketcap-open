import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSupply } from '../collector/sources/chainsupply.mjs';

// Real values, captured 2026-11-25 from Avalanche's public P-Chain API and Snowtrace.
// No network in tests.
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const { avalanche } = JSON.parse(readFileSync(new URL('../data-seed/coins.json', import.meta.url), 'utf8'));

const MINTED = '476936614667272384';   // platform.getCurrentSupply, nAVAX (9 decimals)
const NETTED = '471767065768260300000000000'; // ethsupply, wei (18 decimals) = 471,767,065.768 AVAX
const STAKE = '221459871000000000';        // platform.getTotalStake, nAVAX

function mock({ minted = MINTED, netted = NETTED, stake = STAKE, rpcError = null } = {}) {
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('snowtrace') || u.includes('module=stats')) {
      return { ok: true, json: async () => ({ status: '1', result: netted }) };
    }
    if (u.includes('/ext/bc/P')) {
      assert.equal(opts.method, 'POST');
      if (rpcError) return { ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, error: { message: rpcError } }) };
      const m = JSON.parse(opts.body).method;
      if (m === 'platform.getCurrentSupply') return { ok: true, json: async () => ({ result: { supply: minted } }) };
      if (m === 'platform.getTotalStake') return { ok: true, json: async () => ({ result: { stake } }) };
      throw new Error('unexpected rpc ' + m);
    }
    throw new Error('unexpected url ' + u);
  };
}

test('AVAX: total is net of burnt fees, and circulating subtracts stake from it', async () => {
  mock();
  const s = await readSupply(avalanche.supply);
  assert.equal(Math.round(s.total), 471767066);
  assert.equal(Math.round(s.circulating), 250307195);
  assert.equal(s.excluded.length, 2);
  assert.match(s.excluded[0].reason, /Burnt C-Chain fees/);
  assert.equal(Math.round(s.excluded[0].amount), 5169549);
  assert.match(s.excluded[1].reason, /P-Chain locked stake/);
});

test('AVAX: circulating never exceeds total', async () => {
  mock();
  const s = await readSupply(avalanche.supply);
  assert.ok(s.circulating > 0 && s.circulating < s.total);
});

test('AVAX: a netted figure above minted is rejected rather than published', async () => {
  mock({ netted: '999999999999999999999999999' });
  await assert.rejects(() => readSupply(avalanche.supply), /netted .* exceeds minted/);
});

test('AVAX: a zero stake is a hard failure, not a silent full-supply circulating', async () => {
  mock({ stake: '0' });
  await assert.rejects(() => readSupply(avalanche.supply), /empty stake read/);
});

test('AVAX: a JSON-RPC error fails the read instead of counting zero', async () => {
  mock({ rpcError: 'boom' });
  await assert.rejects(() => readSupply(avalanche.supply), /getCurrentSupply|getTotalStake/);
});

test('AVAX: stake above supply is rejected', async () => {
  mock({ stake: '999000000000000000' });
  await assert.rejects(() => readSupply(avalanche.supply), /stake .* exceeds supply/);
});

test('AVAX: the seed rule points at the official P-Chain API', () => {
  assert.equal(avalanche.symbol, 'AVAX');
  assert.equal(avalanche.supply.method, 'avalanche');
  assert.equal(avalanche.supply.rpc, 'https://api.avax.network');
});
