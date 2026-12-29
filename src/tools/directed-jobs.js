import { rateLabel } from './hosted-images.js'
import { providerHistory } from './provider-history.js'
import { receiptId } from './provider-result.js'

// Share provider polling, cancellation, validated downloads and local copies
// with the rest of the media tools. Only the review varies between editors.
export function directedJobs(ctx, list, transfer) {
  const { id, runner, signal, dataURL } = ctx
  const heading = { style: 'Trained style', references: 'Guided image', recast: 'Video edit', lipsync: 'Speech sync' }[id]
  const remember = providerHistory(ctx, {
    heading, list, transfer, dataURL, clip: id === 'lipsync' || id === 'recast',
  })
  return async (body, details, summary, seconds, authorize) => {
    const send = runner.graphSession()
    let price = 'Check your fal plan for the current fee.'
    if (runner.canQuote?.()) {
      try {
        const rate = await send({ kind: body.kind, action: 'rate' })
        price = rateLabel(rate, seconds)
        if (body.kind === 'style') body.price = rate
      } catch { /* Rates are unavailable for some models. */ }
    }
    if (signal.aborted || !confirm('Send to fal using your account? This is a paid request.\n\n' +
      details.model + '\n' + summary + '\n\n' + price)) return
    if (authorize) await authorize(body)
    signal.throwIfAborted()
    const result = await send({ ...body, action: 'submit', confirmed: true })
      .catch(e => { throw Error(e.message + ' Check your fal queue before retrying.') })
    const job = { ...details, kind: body.kind, requestId: receiptId(result), status: 'Submitted', startedAt: Date.now() }
    if (body.kind === 'style') job.review = price
    await remember(job)
    return job.requestId
  }
}
