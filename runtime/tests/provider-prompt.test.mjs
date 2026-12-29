import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chooseProvider, sessionEnvironment } from '../provider-prompt.mjs'
import { keys } from '../providers.mjs'
import { runner } from '../server.mjs'
const cancel = Symbol('cancel')
const isCancel = (v) => v === cancel
for (const provider of ['fal', 'replicate', 'imagineart']) {
  test('session starts with only the selected ' + provider + ' adapter and no browser key', async (t) => {
    const sentinel = 'noncredential-for-test-' + provider
    const selection = await chooseProvider({
      select: async ({ options }) => options.find((o) => o.value === provider).value,
      password: async ({ mask, validate }) => {
        assert.ok(mask)
        assert.ok(validate(''))
        assert.ok(validate('two words'))
        assert.ok(validate('two\nlines'))
        assert.ok(validate('bad\u001b[4m'))
        assert.equal(validate(sentinel), undefined)
        return sentinel
      },
      isCancel,
    })
    const original = {}
    const env = sessionEnvironment(original, selection, keys)
    assert.deepEqual(original, {})
    assert.deepEqual(Object.keys(env), [keys[provider]])
    const app = runner('launcher-check', {
      preferredProvider: selection.provider,
      env,
      inventory: async () => ({ comfy: false, models: [] }),
      checkpointDir: async () => undefined,
      hardware: async () => ({ memoryGB: 12 }),
    })
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    t.after(() => {
      app.closeAllConnections()
      app.close()
    })
    const result = await fetch('http://127.0.0.1:' + app.address().port + '/status', {
      headers: { Authorization: 'Bearer launcher-check' },
    })
    assert.equal(result.status, 200)
    const state = await result.json()
    assert.deepEqual(state.providers, [provider])
    assert.equal(state.preferredProvider, provider)
    assert.equal(JSON.stringify(state).includes(sentinel), false)
  })
}
test('cancellation at either step exits before launching and invalid choices cannot map other variables', async () => {
  const password = async () => cancel
  assert.equal(
    await chooseProvider({ select: async () => cancel, password: () => assert.fail(), isCancel }),
    undefined,
  )
  assert.equal(await chooseProvider({ select: async () => 'fal', password, isCancel }), undefined)
  await assert.rejects(chooseProvider({ select: async () => 'constructor', password, isCancel }))
  await assert.rejects(chooseProvider({ select: async () => 'fal', password: async () => '\n', isCancel }))
  assert.throws(() => sessionEnvironment({}, { provider: 'NODE_OPTIONS', value: 'wrong' }, keys))
})
