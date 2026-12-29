import currency from 'currency.js'
import { randomUUID } from 'node:crypto'
import { HTTPException } from 'hono/http-exception'

// A unit is one local run or one 1024 × 1024 image, the dimensions used by
// the workspace API. The browser and private pairing runner have separate keys.
export const workspaceModels = new Map([
  ['workspace-planner', 'Workflow planner'],
  ['workspace-app', 'Shared forms'],
  ['local:grayscale', 'Black and white conversion'],
  ['local:comfyui', 'Local image generation'],
  ['local:ollama', 'Local chat'],
  ['fal-ai/flux/schnell', 'fal · FLUX Schnell'],
  ['fal-ai/flux-lora', 'fal · FLUX with a style'],
])
const inference = new Set(['local:comfyui', 'local:ollama', 'workspace-planner'])
const paid = model => model.startsWith('fal-ai/')
const fail = (status, message) => { throw new HTTPException(status, { message }) }
const dollars = amount => currency(amount, { fromCents: true, precision: 6 }).value
const month = () => new Date().toISOString().slice(0, 7)
const micro = amount => {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 1e6)
    fail(400, 'Enter a dollar amount from 0 to 1,000,000.')
  return currency(amount, { precision: 6 }).intValue
}

async function estimate(model, key) {
  if (!key) fail(409, 'Ask the host to enable fal for this workspace under Usage and costs → Advanced.')
  const unavailable = () => fail(503, 'Could not check the price. Check the fal account and try again.')
  const input = { prompt: 'Cost estimate', image_size: { width: 1024, height: 1024 }, num_images: 1 }
  // https://fal.ai/docs/documentation/model-apis/pricing
  const response = await fetch('https://api.fal.ai/v1/models/pricing/estimate?expand=account_pricing', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: [{ endpoint_id: model, input }] }),
  }).catch(unavailable)
  if (!response.ok) unavailable()
  const result = await response.json().catch(unavailable)
  if (result.currency !== 'USD' || result.status !== 'complete' ||
      result.items?.length !== 1 || result.items[0].endpoint_id !== model ||
      !/^\d+(?:\.\d{1,9})?$/.test(result.cost_total)) unavailable()
  // Round up to the next microdollar for reservations.
  const nanos = currency(result.cost_total, { precision: 9 }).intValue
  if (!Number.isSafeInteger(nanos) || nanos > 1e12) unavailable()
  return Math.ceil(nanos / 1000)
}

export function installBilling(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS blocked_models(
      workspace TEXT NOT NULL, model TEXT NOT NULL, PRIMARY KEY(workspace,model)
    );
    CREATE TABLE IF NOT EXISTS spending_limits(
      workspace TEXT PRIMARY KEY, cap INTEGER NOT NULL, changedBy TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage_receipts(
      id TEXT PRIMARY KEY, workspace TEXT NOT NULL, userId TEXT NOT NULL,
      model TEXT NOT NULL, units INTEGER NOT NULL, estimate INTEGER NOT NULL,
      actual INTEGER, outcome TEXT NOT NULL, period TEXT NOT NULL, started TEXT NOT NULL, ended TEXT
    );
    CREATE INDEX IF NOT EXISTS usage_by_workspace ON usage_receipts(workspace,period);
    CREATE TABLE IF NOT EXISTS provider_invoices(
      workspace TEXT NOT NULL, reference TEXT NOT NULL, period TEXT NOT NULL,
      amount INTEGER NOT NULL, document BLOB NOT NULL, author TEXT NOT NULL,
      PRIMARY KEY(workspace,reference)
    );
  `)
  const rates = new Map()
  const falKey = workspace => (auth.falWorkspace ?? process.env.OPENKREA_FAL_WORKSPACE) === workspace
    ? auth.falKey ?? process.env.FAL_KEY : undefined
  const billingKey = workspace => (auth.falWorkspace ?? process.env.OPENKREA_FAL_WORKSPACE) === workspace
    ? auth.billingKey ?? process.env.OPENKREA_FAL_BILLING_KEY : undefined
  const localEnabled = workspace => (auth.localWorkspace ?? process.env.OPENKREA_LOCAL_WORKSPACE) === workspace
  const allowed = (me, model) => {
    if (!workspaceModels.has(model)) fail(400, 'Choose a supported workspace model.')
    const row = db.prepare(`SELECT role FROM members m JOIN workspaces w ON m.workspace=w.id
      WHERE userId=? AND workspace=? AND w.archived=0`).get(me.userId, me.workspace)
    if (!row) fail(403, 'Switch to an active workspace.')
    if (inference.has(model) && !localEnabled(me.workspace)) fail(403, 'Enable local models in Usage and costs → Advanced first.')
    if (db.prepare('SELECT 1 FROM blocked_models WHERE workspace=? AND model=?').get(me.workspace, model))
      fail(403, 'An administrator has disabled this model for the workspace.')
  }
  const canUse = (me, model) => {
    try {
      allowed(me, model)
      return !paid(model) || !!falKey(me.workspace)
    } catch (error) {
      if (error instanceof HTTPException) return false
      throw error
    }
  }
  const owner = c => {
    const me = auth.session(c)
    if (me.role !== 'owner') fail(403, 'Ask the workspace owner to manage spending.')
    return me
  }
  const overview = (workspace, period = month()) => {
    const limit = db.prepare('SELECT cap FROM spending_limits WHERE workspace=?').get(workspace)?.cap ?? 0
    const totals = db.prepare(`
      SELECT COUNT(*) AS requests,
        COALESCE(SUM(CASE WHEN outcome='completed' THEN COALESCE(actual,estimate) ELSE 0 END),0) AS spent,
        COALESCE(SUM(CASE WHEN outcome IN ('pending','uncertain') THEN estimate ELSE 0 END),0) AS held,
        COALESCE(SUM(CASE WHEN outcome='completed' AND actual IS NULL AND estimate>0 THEN 1 ELSE 0 END),0) AS estimated
      FROM usage_receipts WHERE workspace=? AND period=?
    `).get(workspace, period)
    return {
      period, requests: totals.requests, estimated: totals.estimated, limitUSD: dollars(limit),
      spentUSD: dollars(totals.spent), heldUSD: dollars(totals.held),
      remainingUSD: dollars(limit - totals.spent - totals.held),
    }
  }
  const summary = me => overview(me.workspace)
  async function price(me, model) {
    allowed(me, model)
    if (!paid(model)) return 0
    const amount = await estimate(model, falKey(me.workspace))
    allowed(me, model)
    rates.set(me.workspace + '/' + model, { amount, expires: Date.now() + 60000 })
    return dollars(amount)
  }
  function quote(me, model, units = 1) {
    allowed(me, model)
    if (!Number.isInteger(units) || units < 1 || units > 100) fail(400, 'Choose 1–100 requests.')
    const rate = rates.get(me.workspace + '/' + model)
    if (paid(model) && !falKey(me.workspace)) fail(403, 'Enable fal in this workspace first.')
    if (paid(model) && (!rate || rate.expires < Date.now())) fail(409, 'Refresh the estimate first.')
    const amount = paid(model) ? rate.amount : 0
    const { remainingUSD } = summary(me)
    return { model, units, totalUSD: dollars(amount * units), rateUSD: dollars(amount), remainingUSD }
  }
  function reserve(me, model, units = 1) {
    // The cap and all in-flight reservations are checked under the same SQLite write lock.
    const nested = db.isTransaction
    if (!nested) db.exec('BEGIN IMMEDIATE')
    try {
      const { totalUSD, remainingUSD } = quote(me, model, units)
      if (totalUSD > 0 && totalUSD > remainingUSD)
        fail(409, 'This exceeds the monthly limit. Ask the owner to review spending.')
      const id = randomUUID()
      const started = new Date().toISOString()
      db.prepare(`INSERT INTO usage_receipts(id,workspace,userId,model,units,estimate,outcome,period,started)
        VALUES(?,?,?,?,?,?,'pending',?,?)`).run(id, me.workspace, me.userId, model, units, micro(totalUSD), started.slice(0,7), started)
      if (!nested) db.exec('COMMIT')
      return id
    } catch (error) {
      if (!nested) db.exec('ROLLBACK')
      throw error
    }
  }
  function settle(id, outcome = 'completed', actualUSD) {
    if (!['completed', 'failed', 'cancelled', 'uncertain'].includes(outcome)) fail(400, 'Unknown request outcome.')
    const actual = actualUSD == null ? null : micro(actualUSD)
    return db.prepare(`UPDATE usage_receipts SET outcome=?,actual=?,ended=?
      WHERE id=? AND outcome IN ('pending','uncertain')`).run(outcome, actual, new Date().toISOString(), id).changes === 1
  }
  app.get('/billing', c => {
    const me = auth.session(c)
    const { workspace } = me
    const period = c.req.query('period') ?? month()
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(period)) fail(400, 'Choose a month.')
    const receipts = db.prepare(`SELECT id,model,started,units,outcome,estimate,actual FROM usage_receipts
      WHERE workspace=? AND period=? ORDER BY started DESC LIMIT 250`).all(workspace, period)
    const totals = db.prepare(`SELECT model, COUNT(*) AS requests, SUM(units) AS units,
      SUM(CASE WHEN outcome='completed' THEN COALESCE(actual,estimate) ELSE 0 END) AS cost
      FROM usage_receipts WHERE workspace=? AND period=? GROUP BY model`).all(workspace, period)
    const invoices = me.role === 'member' ? [] : db.prepare(
      'SELECT reference, amount FROM provider_invoices WHERE workspace=? AND period=?'
    ).all(workspace, period)
    const blocked = new Set(db.prepare('SELECT model FROM blocked_models WHERE workspace=?').all(workspace).map(r => r.model))
    return c.json({
      ...overview(workspace, period), current: month(), hasFal: !!falKey(workspace), hasLocal: localEnabled(workspace),
      canReadCredits: me.role === 'owner' && !!billingKey(workspace),
      models: [...workspaceModels].map(([id, name]) => ({ id, name, paid: paid(id), inference: inference.has(id), blocked: blocked.has(id) })),
      totals: totals.map(({ cost, ...row }) => ({ ...row, totalUSD: dollars(cost) })),
      invoices: invoices.map(row => ({ reference: row.reference, amountUSD: dollars(row.amount) })),
      receipts: receipts.map(({ estimate, actual, ...row }) => ({
        ...row, estimateUSD: dollars(estimate), actualUSD: actual == null ? null : dollars(actual),
      })),
    })
  })
  // A separate read-only key grants account-wide billing access. Never
  // expose that account balance to a different workspace or to an API key.
  app.post('/billing/credits', async c => {
    const { workspace } = owner(c)
    const key = billingKey(workspace)
    if (!key) fail(409, 'Ask the host to enable account balance under Advanced.')
    const unavailable = () => fail(503, 'Could not read fal credits. Check the billing key and try again.')
    const response = await fetch('https://api.fal.ai/v1/account/billing?expand=credits', {
      headers: { Authorization: 'Key ' + key }, redirect: 'error', signal: AbortSignal.timeout(10000),
    }).catch(unavailable)
    if (!response.ok) unavailable()
    const { credits, username } = await response.json().catch(unavailable)
    if (!Number.isFinite(credits?.current_balance) || credits.current_balance < 0 ||
        !/^[A-Z]{3}$/.test(credits.currency) || typeof username !== 'string') unavailable()
    if (workspace !== owner(c).workspace || key !== billingKey(workspace)) fail(403, 'Workspace changed.')
    return c.json({ username, currency: credits.currency, available: credits.current_balance })
  })
  app.post('/billing/estimate', async c => {
    const { model, units } = await c.req.json()
    const me = auth.session(c)
    await price(me, model)
    return c.json(quote(me, model, units))
  })
  app.post('/billing/limit', async c => {
    const { limitUSD } = await c.req.json()
    const me = owner(c)
    db.prepare(`INSERT INTO spending_limits VALUES(?,?,?)
      ON CONFLICT(workspace) DO UPDATE SET cap=excluded.cap, changedBy=excluded.changedBy`)
      .run(me.workspace, micro(limitUSD), me.userId)
    return c.json(summary(me))
  })
  app.post('/billing/reconcile', async c => {
    const { id, actualUSD } = await c.req.json()
    const me = owner(c)
    // Only reconcile estimates or explicitly unresolved requests. A provider's
    // final bill can exceed the hold, which must be visible in the balance.
    const changed = db.prepare(`UPDATE usage_receipts SET actual=?, outcome='completed', ended=COALESCE(ended,?)
      WHERE id=? AND workspace=? AND outcome IN ('completed','uncertain') AND actual IS NULL AND estimate>0`)
      .run(micro(actualUSD), new Date().toISOString(), id, me.workspace)
    if (!changed.changes) fail(409, 'Choose an unsettled paid receipt.')
    return c.json(summary(me))
  })
  app.post('/billing/invoices', async c => {
    const { reference, period, amountUSD, pdf } = await c.req.json()
    const me = owner(c)
    if (typeof reference !== 'string' || !/^[a-zA-Z0-9_.-]{1,80}$/.test(reference) ||
        typeof period !== 'string' || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(period) ||
        typeof pdf !== 'string' || pdf.length > 4200000 || !pdf.startsWith('data:application/pdf;base64,'))
      fail(400, 'Choose a provider PDF under 3 MB, a month and an invoice number.')
    const document = Buffer.from(pdf.split(',')[1], 'base64')
    if (document.subarray(0, 5).toString() !== '%PDF-') fail(400, 'The file is not a PDF.')
    if (!db.prepare('INSERT OR IGNORE INTO provider_invoices VALUES(?,?,?,?,?,?)')
      .run(me.workspace, reference, period, micro(amountUSD), document, me.userId).changes)
      fail(409, 'That invoice number is already saved.')
    return c.json({ reference })
  })
  app.get('/billing/invoices/:reference', c => {
    const me = auth.session(c)
    if (me.role === 'member') fail(403, 'Ask an administrator for this invoice.')
    const row = db.prepare('SELECT reference, document FROM provider_invoices WHERE workspace=? AND reference=?')
      .get(me.workspace, c.req.param('reference'))
    if (!row) fail(404, 'Invoice not found.')
    return c.body(row.document, 200, {
      'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'attachment; filename="invoice-' + row.reference + '.pdf"',
      'Cache-Control': 'no-store', 'Content-Security-Policy': "sandbox; default-src 'none'",
    })
  })
  return { quote, reserve, settle, summary, price, canUse }
}
