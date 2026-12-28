import test from 'node:test';
import assert from 'node:assert/strict';
import { modules, selectModules } from '../modules.mjs';
import { createProviders } from '../providers.mjs';
import { runner } from '../server.mjs';

test('each backend can move forward or back without changing the other five', () => {
  for (const [id, adapter] of Object.entries(modules)) {
    for (const version of ['2.0.1', '0.8.0']) {
      const selected = selectModules({ [id]: { ...adapter, version } });
      assert.equal(selected[id].version, version);
      for (const other of Object.keys(modules).filter(key => key !== id)) {
        assert.deepEqual(selected[other], modules[other]);
      }
      assert.ok(Object.isFrozen(selected) && Object.isFrozen(selected[id]));
    }
    assert.throws(() => selectModules({ [id]: { ...adapter, contract: 'unknown/2' } }), /Invalid runner module/);
  }
  assert.throws(() => selectModules({ unexpected: {} }), /Unknown runner module/);
  assert.throws(() => selectModules({ fal: modules.replicate }), /Invalid runner module/);
  assert.throws(() => selectModules({ fal: { ...modules.fal, version: 'latest' } }), /Invalid runner module/);
  assert.throws(() => selectModules({ comfyui: { ...modules.comfyui, inventory: null } }), /Invalid runner module/);
});

test('a replacement adapter cannot redirect the authenticated client or its result download', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'));
  const run = generate => createProviders(selectModules({ fal: { ...modules.fal, generate } }), { FAL_KEY: 'fixture' })
    .generate({ provider: 'fal', prompt: 'sunset' });
  await assert.rejects(run((prompt, api) => api('//example.org/model', { prompt })), /API host/);
  await assert.rejects(run(() => 'http://127.0.0.1/private'), /output host/);
  await assert.rejects(run(() => 'https://fal.media.example.org/file.png'), /output host/);
  const local = { ...modules.comfyui, generate: () => 'https://fal.media/result.png' };
  await assert.rejects(createProviders(selectModules({ comfyui: local })).generate({ provider: 'comfyui', prompt: 'sunset' }), /local output host/);
  assert.equal(network.mock.callCount(), 0);
});

test('hardware and image replacements preserve paired HTTP responses without adding a queue route', async t => {
  const http = globalThis.fetch;
  const image = 'https://cdn.fal.media/output.png';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), image);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers, undefined);
    return new Response('sample', { headers: { 'content-type': 'image/webp' } });
  });
  let calls = 0;
  const server = runner('test', {
    env: { FAL_KEY: 'fixture' },
    checkpointDir: async () => null,
    modules: {
      comfyui: { ...modules.comfyui, inventory: async () => ({ comfy: false, models: [] }) },
      fal: { ...modules.fal, version: '1.2.1', generate: async prompt => {
        assert.equal(prompt, 'sky');
        return image;
      } },
      hardware: { ...modules.hardware, version: '0.9.0', detect: async (devices, directory) => {
        assert.equal(devices, undefined);
        assert.equal(directory, null);
        calls++;
        return { memoryGB: 8, vramGB: 0, diskGB: null };
      } }
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const request = (path, body) => http('http://127.0.0.1:' + server.address().port + path, {
    headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
    ...(body && { method: 'POST', body: JSON.stringify(body) })
  });
  const status = await (await request('/status')).json();
  assert.deepEqual(status.providers, ['fal']);
  assert.equal(JSON.stringify(status).includes('fixture'), false);
  assert.equal(status.memoryGB, 8);
  assert.equal((await request('/inference', { action: 'submit' })).status, 404);
  assert.deepEqual(await (await request('/generate', { provider: 'fal', prompt: 'sky' })).json(),
    { image: 'data:image/webp;base64,c2FtcGxl' });
  assert.equal(calls, 1);
});

test('installed SDK exposes the checkpoint operation without making a request', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'));
  const hub = await import('@huggingface/hub');
  assert.equal(typeof hub.downloadFile, 'function');
  assert.equal(network.mock.callCount(), 0);
});

test('hardware adapter keeps shared memory separate from dedicated VRAM', async () => {
  const detect = modules.hardware.detect;
  const shared = await detect([{ type: 'mps', vram_total: 24 * 2 ** 30 }], null);
  assert.equal(shared.unified, true);
  assert.equal(shared.vramGB, 0);
  assert.equal(shared.diskGB, null);
  const dedicated = await detect([{ name: 'fixture', type: 'cuda', vram_total: 8 * 2 ** 30 }], null);
  assert.equal(dedicated.unified, false);
  assert.equal(dedicated.vramGB, 8);
  assert.equal(dedicated.gpu, 'fixture');
});
