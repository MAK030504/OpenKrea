import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { runner } from '../server.mjs';
import { recommendManual, catalog, install } from '../models.mjs';
import { generate, inventory, keys } from '../providers.mjs';

const hw = { memoryGB: 16, vramGB: 8, diskGB: 16 };
const [xl, sd] = catalog;
test('manual restricted selection ranks a device-compatible model, prefer installed files, respect disk and unified memory', () => {
  const pick = (changes, existing = []) => recommendManual({ ...hw, ...changes }, existing).recommendation?.id;
  assert.equal(pick({}), xl.id);
  assert.equal(pick({ vramGB: 4 }), sd.id);
  assert.equal(pick({ diskGB: 6 }), sd.id);
  assert.equal(pick({ diskGB: 3 }), undefined);
  assert.equal(pick({ vramGB: 0 }), undefined);
  assert.equal(pick({ unified: true, memoryGB: 16 }), sd.id);
  assert.equal(pick({ unified: true, memoryGB: 24 }), xl.id);
  assert.equal(pick({ diskGB: 0 }, [sd.name]), sd.id);
});

test('verify bytes before publishing a checkpoint and never overwrite an existing file', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'model-fixture-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const data = Buffer.from('tiny test file');
  const source = async () => new Blob([data]).stream();
  const fixture = { name: 'model.safetensors', size: data.length, sha: createHash('sha256').update(data).digest('hex') };
  const progress = [];
  const run = m => install(m, directory, n => progress.push(n), source);
  await assert.rejects(run({ ...fixture, sha: 'incorrect' }), /verification/);
  await assert.rejects(run({ ...fixture, size: 1 }), /larger/);
  assert.deepEqual(await readdir(directory), []);
  await run(fixture);
  assert.equal(progress.at(-1), 100);
  await assert.rejects(run(fixture), /exists/);
  assert.deepEqual(await readFile(join(directory, fixture.name)), data);
});

test('loopback server enforces pairing, origin, license and device choice', async t => {
  let installs = 0;
  const server = runner('test', {
    checkpointDir: async () => '/fixture',
    hardware: async () => hw, inventory: async () => ({ comfy: true, models: ['other.safetensors'] }),
    install: async (model, dir, report) => { assert.equal(model, xl); installs++; report(100); },
    generate: async input => input.model
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const req = (path, body, headers) => fetch('http://127.0.0.1:' + server.address().port + '/' + path, {
    headers: { authorization: 'Bearer test', origin: 'https://imagine-art.github.io', 'content-type': 'application/json', ...headers },
    ...(body && { method: 'POST', body: JSON.stringify(body) })
  });
  assert.equal((await req('status', null, { origin: 'https://other.example' })).status, 403);
  assert.equal((await req('status', null, { authorization: 'wrong' })).status, 401);
  assert.equal((await req('install', { id: xl.id })).status, 400);
  assert.equal((await req('install', { id: sd.id, acceptLicense: true })).status, 409);
  assert.equal(installs, 0);
  assert.equal((await req('install', { id: xl.id, acceptLicense: true })).status, 202);
  assert.equal(installs, 1);
  assert.equal((await (await req('status')).json()).progress, 100);
  assert.equal((await req('generate', { provider: 'comfyui', model: '../bad' })).status, 409);
  assert.equal((await req('generate', { provider: 'comfyui' })).status, 409);
  assert.deepEqual(await (await req('generate', { provider: 'comfyui', model:'other.safetensors' })).json(), { image: 'other.safetensors' });
});

const image = () => new Response(Buffer.from('test'), { headers: { 'content-type': 'image/png' } });
test('ComfyUI discovery, upload, image conditioning, queue and result', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    switch (new URL(url).pathname) {
      case '/system_stats': return Response.json({ devices: [{ type: 'mps' }] });
      case '/object_info/CheckpointLoaderSimple': return Response.json({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [[sd.name]] } } } });
      case '/upload/image': return Response.json({ name: 'ref.png' });
      case '/prompt': {
        const { prompt } = JSON.parse(init.body);
        assert.equal(prompt[8].inputs.image, 'ref.png');
        assert.equal(prompt[4].class_type, 'VAEEncode');
        assert.equal(prompt[9].inputs.width, 512);
        assert.equal(prompt[5].inputs.denoise, 0.8);
        return Response.json({ prompt_id: 'job' });
      }
      case '/history/job': return Response.json({ job: { outputs: { 7: { images: [{ filename: 'result.png' }] } } } });
      case '/view': return image();
      default: throw Error('Unexpected URL');
    }
  });
  assert.deepEqual((await inventory()).models, [sd.name]);
  const result = await generate({ provider: 'comfyui', model: sd.name, prompt: 'boat', image: 'data:image/png;base64,YQ==', strength: .8 }, 0);
  assert.equal(result, 'data:image/png;base64,dGVzdA==');
});

for (const provider of Object.keys(keys)) test(provider + ' sends credentials only to its API and never retries a submission', async t => {
  const key = keys[provider];
  const original = process.env[key];
  process.env[key] = 'fixture';
  t.after(() => { if (original === undefined) delete process.env[key]; else process.env[key] = original; });
  let starts = 0;
  const result = { url: 'https://cdn.imagine.art/output.png' };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url) === result.url) { assert.equal(init.headers, undefined); return image(); }
    assert.equal(init.headers.Authorization, provider === 'fal' ? 'Key fixture' : 'Bearer fixture');
    if (init.method === 'POST') starts++;
    if (provider === 'fal') return Response.json({ images: [result] });
    const job = init.method === 'POST' ? { id: '1' } : { status: 'completed', images: [result] };
    return Response.json(provider === 'replicate' ? { ...job, status: 'succeeded', output: [result.url] } : { data: job });
  });
  await assert.rejects(generate({ provider, prompt: 'test', image: 'private' }), /ComfyUI/);
  assert.equal(await generate({ provider, prompt: 'test' }, 0), 'data:image/png;base64,dGVzdA==');
  assert.equal(starts, 1);
});
