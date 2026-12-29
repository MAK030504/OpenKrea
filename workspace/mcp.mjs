#!/usr/bin/env node
import { pathToFileURL } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { apiClient } from './api-client.mjs'
import { id, model, upload } from './api-schema.mjs'

// The model can ask for prices but cannot authorize charges or read arbitrary
// paths from this computer. Only user-supplied media bytes cross the bridge.
export function mcp(client = apiClient()) {
  const server = new McpServer({ name: 'openkrea-workspace', version: '1.0.0' })
  function tool(name, description, inputSchema, readOnly, action) {
    server.registerTool(name, {
      description, inputSchema, annotations: { readOnlyHint: readOnly, openWorldHint: true },
    }, async args => {
      try {
        const value = await action(args)
        if (name === 'download')
          return { content: [{ type: 'image', mimeType: value.mime, data: value.base64 }] }
        return { content: [{ type: 'text', text: JSON.stringify(value) }] }
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message }] }
      }
    })
  }
  for (const [name, help] of Object.entries({
    workspace: 'Check the configured workspace and key permissions.',
    models: 'List available models, local checkpoints, agents and JSON input schemas.',
    apps: 'List accessible published forms.', styles: 'List available style versions.',
    jobs: 'List the most recent jobs.', assets: 'List private files for this key.',
    report: 'Inspect this key’s usage and estimated costs.',
  })) tool(name, help, {}, true, () => client[name]())
  tool('app', 'Get visible fields for a form version.', { id }, true, args => client.app(args.id))
  tool('quote', 'Get an estimate for one request.', { model }, true, args => client.quote(args.model))
  tool('upload', 'Upload a user-selected PNG, JPEG or WebP in base64.', upload.shape, false, args => client.upload(args))
  tool('download', 'Return a private image by asset ID.', { id }, true, args => client.download(args.id))
  tool('run', 'Run an approved local job or form. Choose a unique requestId and reuse it only for an identical retry.', {
    requestId: id, model: z.enum(['local:grayscale', 'local:comfyui', 'local:ollama', 'workspace-app']),
    input: z.record(z.string(), z.unknown()),
  }, false, args => client.run(args))
  tool('status', 'Check a job for a result or an error.', { id }, true, args => client.status(args.id))
  tool('cancel', 'Cancel a queued job or discard its result.', { id }, false, args => client.cancel(args.id))
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await mcp().connect(new StdioServerTransport())
}
