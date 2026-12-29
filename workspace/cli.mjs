#!/usr/bin/env node
import { Command } from 'commander'
import { randomUUID } from 'node:crypto'
import { basename, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { apiClient } from './api-client.mjs'

export function cli(connect = () => apiClient(), output = data => console.log(JSON.stringify(data, null, 2)), progress = console.error) {
  const program = new Command()
    .name('openkrea')
    .description('Use your workspace API. Set OPENKREA_URL, OPENKREA_WORKSPACE and OPENKREA_KEY in your environment.')
  const command = (name, description, handler) => program.command(name)
    .description(description)
    .action(async (...args) => output(await handler(connect(), ...args)))
  for (const [name, description] of Object.entries({
    workspace: 'Check workspace and permissions', models: 'List models and input schemas',
    assets: 'List your private files', jobs: 'List recent jobs', report: 'Check usage for this key',
    apps: 'List accessible forms', styles: 'List style codes and IDs',
  })) command(name, description, client => client[name]())
  for (const [name, description] of Object.entries({
    app: 'Describe visible form fields', quote: 'Get an estimate for one request with this model',
    status: 'Check a job ID', wait: 'Wait for a job to finish',
    cancel: 'Cancel a queued job or discard a running result',
    remove: 'Remove a private file permanently', redeliver: 'Retry one failed notification',
  })) command(name + ' <id>', description, (client, id) => client[name](id))
  command('upload <file>', 'Upload a PNG, JPEG or WebP to private storage', async (client, file) => {
    const mime = new Map([['.jpg', 'image/jpeg'], ['.jpeg','image/jpeg'], ['.webp','image/webp'], ['.png','image/png']])
      .get(extname(file).toLowerCase())
    const info = await stat(file)
    if (!mime || !info.isFile() || info.size > 8 * 1024 ** 2) throw Error('Select a PNG, JPEG or WebP file under 8 MiB.')
    return client.upload({ name: basename(file), mime, base64: (await readFile(file)).toString('base64') })
  })
  command('download <assetId> <file>', 'Save an asset to a new file without overwriting anything', async (client, id, file) => {
    const asset = await client.download(id)
    const bytes = Buffer.from(asset.base64, 'base64')
    if (bytes.length !== asset.size || asset.id !== id) throw Error('Download incomplete. Try again.')
    await writeFile(file, bytes, { flag: 'wx', mode: 0o600 })
    return { id, file, size: bytes.length }
  })
  command('run <model> <json>', 'Submit one job with a JSON input object', async (client, model, json, opts) => {
    const requestId = opts.requestId || randomUUID()
    const job = { model, requestId, input: JSON.parse(json), callback: opts.callback }
    if (model.startsWith('fal-ai/')) {
      if (!opts.approveUsd || !/^\d+(\.\d{1,6})?$/.test(opts.approveUsd))
        throw Error('Check quote first. Approve the exact estimate with --approve-usd AMOUNT.')
      const { totalUSD } = await client.quote(model)
      if (totalUSD !== Number(opts.approveUsd)) throw Error('Price changed. Run quote again before approving.')
      Object.assign(job, { approved: true, approvedUSD: totalUSD })
    }
    progress('Request ID ' + requestId + '. Use --request-id ' + requestId + ' to recover an identical submission.')
    const started = await client.run(job)
    if (!opts.wait) return started
    progress('Job ' + started.id)
    const result = await client.wait(started.id)
    if (result.status !== 'completed') throw Error(result.error || result.status)
    return result
  })
    .option('--request-id <id>', 'Reuse only to recover an identical submission')
    .option('--wait', 'Wait for completion')
    .option('--callback <name>', 'Select a registered callback')
    .option('--approve-usd <amount>', 'Approve this exact estimate for one paid request')
  return program
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().parseAsync().catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}
