// Odyssey SDK 1.4, two-phase WebRTC connection. Only the local runner holds
// the API key. The browser receives credentials for one streaming session.
import { Odyssey } from '@odysseyml/odyssey'

export async function liveVideo(input, env, Client = Odyssey) {
  const apiKey = env.ODYSSEY_API_KEY?.trim()
  if (input?.action === 'inspect') return { configured: !!apiKey }
  if (input?.action !== 'connect' || input.approved !== true)
    throw Error('Review the paid live session before starting.')
  if (!apiKey) throw Error('Open Start with provider and choose Odyssey for live video.')
  try {
    // Override the generic API_URL environment variable supported by the SDK.
    const service = new Client({ apiKey, apiUrl: 'https://api.odyssey.ml' })
    const session = await service.createClientCredentials()
    const { sessionId, signalingUrl, sessionToken, expiresIn } = session
    if (!sessionId || !sessionToken || !signalingUrl || !(expiresIn > 0)) throw Error()
    return {
      sessionId, signalingUrl, sessionToken, expiresIn,
      capabilities: { image_to_video: session.capabilities?.image_to_video === true },
    }
  } catch {
    // Do not forward provider errors or credential material to the browser.
    throw Error('Could not start Odyssey. Check your key, plan and connection before trying again.')
  }
}
