// Adapted from openai/openai-apps-sdk-examples mcp_app_basics_node/src/server.ts.
// This tool only serves the handoff widget. Files move via ChatGPT's file
// helpers after the person selects a file, never through the MCP server.
import { readFile } from 'node:fs/promises'
import express from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'

const uri = 'ui://openkrea/images.html'
const text = await readFile(new URL('images.html', import.meta.url), 'utf8')

export function createServer() {
  const server = new McpServer({ name: 'openkrea-images', version: '1.0.0' })
  registerAppResource(server, 'Edit an image', uri, {
    mimeType: RESOURCE_MIME_TYPE, description: 'Select an image and return an edited PNG.',
  }, async () => ({
    contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text, _meta: {
      ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: ['https://*.oaiusercontent.com'] } },
    }}],
  }))
  registerAppTool(server, 'open_image_handoff', {
    title: 'Edit a picture with OpenKrea',
    description: 'Open a local file picker panel for taking an image to OpenKrea or returning an edited PNG.',
    inputSchema: {},
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: uri } },
  }, async () => ({
    content: [{ type: 'text', text: 'Choose the image in the panel or return a PNG from OpenKrea.' }],
  }))
  return server
}

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '64kb' }))
app.post('/mcp', async (req, res) => {
  // This endpoint is called by the host service. Reject browser-originated writes.
  if (req.get('Origin')) return res.sendStatus(403)
  const server = createServer()
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  res.on('close', () => {
    transport.close().catch(() => {})
    server.close().catch(() => {})
  })
  try {
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  } catch {
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Unable to open the panel.' }, id: null })
    }
  }
})
app.all('/mcp', (_, res) => res.sendStatus(405))
app.listen(Number(process.env.PORT || 8119), '127.0.0.1')
