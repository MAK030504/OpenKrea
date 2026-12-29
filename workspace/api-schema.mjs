// Zod is shared by the HTTP handler, CLI, MCP server and OpenAPI download.
import { z } from 'zod'

export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const prompt = z.string().trim().min(1).max(1800)
const size = z.number().int().min(256).max(1024).multipleOf(16)
const consent = z.object({
  approvedUSD: z.number().finite().nonnegative(),
  approved: z.literal(true),
})
export const inputs = {
  'local:grayscale': z.strictObject({ assetId: id }),
  'local:comfyui': z.strictObject({
    checkpoint: z.string().min(1).max(512), prompt, assetId: id.optional(),
    width: size.default(768), height: size.default(768),
    seed: z.number().int().min(0).max(2147483647).optional(),
    strength: z.number().min(0.01).max(1).optional(),
  }),
  'local:ollama': z.strictObject({
    model: z.string().min(1).max(255),
    messages: z.array(z.strictObject({
      role: z.enum(['user', 'assistant']), content: z.string().min(1).max(6000),
    })).min(1).max(16),
  }),
  'workspace-app': z.strictObject({
    appId: id, fields: z.record(z.string().max(128), z.string().max(12000000)),
  }),
  'fal-ai/flux/schnell': z.strictObject({ prompt }),
  'fal-ai/flux-lora': z.strictObject({ prompt, styleId: id }),
}
export const model = z.enum(Object.keys(inputs))
export const quote = z.strictObject({ model })
export const upload = z.strictObject({
  name: z.string().trim().min(1).max(160).regex(/^[^/\\\u0000-\u001f]+$/),
  mime: z.enum(['image/png','image/jpeg','image/webp']),
  base64: z.base64().min(4).max(11184812),
})
export const submission = z.discriminatedUnion('model', Object.entries(inputs).map(([name, schema]) =>
  z.strictObject({
    requestId: id.describe('Unique per key. Reuse only to recover the same submission.'),
    model: z.literal(name),
    input: schema,
    callback: id.optional().describe('Configured callback name, never a URL.'),
    ...(name.startsWith('fal-ai/') ? consent.shape : {}),
  })
))
export const issueKey = z.strictObject({
  name: z.string().trim().min(1).max(64), type: z.enum(['personal','service']),
  days: z.number().int().min(1).max(365),
  upload: z.boolean(), run: z.boolean(), paid: z.boolean(),
}).refine(key => !key.paid || key.run, 'Paid access requires permission to run jobs.')
export const describe = schema => z.toJSONSchema(schema, { io: 'input' })
const operations = [
  ['workspace', 'Verify the workspace and key permissions'],
  ['models', 'See input schemas and installed local models'],
  ['quote', 'Get a fresh price estimate for one request', quote],
  ['assets', 'List private media for this key'],
  ['assets', 'Store a private PNG, JPEG or WebP up to 8 MiB', upload],
  ['assets/{id}', 'Read media as base64'],
  ['assets/{id}/remove', 'Permanently remove media', z.strictObject({})],
  ['jobs', 'List recent jobs'],
  ['jobs', 'Run an image, agent, style or published app job', submission],
  ['jobs/{id}', 'Check progress and fetch the result asset ID or text'],
  ['jobs/{id}/cancel', 'Stop a queued job or discard a running result', z.strictObject({})],
  ['jobs/{id}/redeliver', 'Retry a failed signed notification without re-running the job', z.strictObject({})],
  ['styles', 'List accessible style versions for fal-ai/flux-lora'],
  ['apps', 'List accessible published app versions'],
  ['apps/{id}', 'Discover visible inputs for workspace-app'],
  ['report', 'Get usage, counts and estimated spend for this key'],
  ['openapi.json', 'Download this schema'],
]

export function openApi() {
  const paths = {}
  for (const [path, summary, schema] of operations) {
    const methods = paths['/' + path] ??= {}
    methods[schema ? 'post' : 'get'] = {
      summary,
      parameters: [
        { in: 'header', name: 'X-OpenKrea-Workspace', required: true, schema: { type: 'string' } },
        ...(path.includes('{id}') ? [{ in: 'path', name: 'id', required: true, schema: describe(id) }] : []),
      ],
      ...(schema ? { requestBody: { required: true, content: { 'application/json': { schema: describe(schema) } } } } : {}),
      responses: {
        '200': { description: 'JSON result' },
        ...(schema === submission ? { '202': { description: 'Job accepted. Poll GET /jobs/{id}.' } } : {}),
        default: { description: 'JSON error. Check your workspace, permissions and inputs.' },
      },
    }
  }
  return {
    openapi: '3.1.0', info: { title: 'OpenKrea workspace API', version: '1.0.0' },
    servers: [{ url: '/api/developer/v1' }], paths,
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
    security: [{ bearer: [] }],
  }
}
