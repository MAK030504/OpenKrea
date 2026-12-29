// The browser can only reach this fixed local Ollama service through the paired runner.
export default {
  id: 'agent',
  contract: 'local-chat/1',
  version: '1.0.0',
  async run({ model, messages, maxTokens = 128 }, signal) {
    const call = async (path, data) => {
      const response = await fetch('http://127.0.0.1:11434/api/' + path, {
        method: data ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.any([AbortSignal.timeout(data ? 180000 : 5000), ...(signal ? [signal] : [])]),
        headers: { 'Content-Type': 'application/json' },
        body: data && JSON.stringify(data),
      }).catch(() => {
        throw Error('Start Ollama on the runner machine and install a chat model.')
      })
      if (!response.ok) throw Error('Ollama could not process this request.')
      return response.json()
    }
    const models = (await call('tags')).models
      .map((m) => m.name)
      .filter((name) => !name.endsWith('-cloud') && !name.endsWith(':cloud'))
    if (!model) return { models }
    if (
      !models.includes(model) ||
      ![64, 128, 256].includes(maxTokens) ||
      !Array.isArray(messages) ||
      messages.length > 16 ||
      messages.some(
        (m) =>
          !['user', 'assistant'].includes(m.role) ||
          typeof m.content !== 'string' ||
          m.content.length > 6000,
      )
    )
      throw Error('Choose an installed model and shorten the conversation.')
    const data = await call('chat', {
      model,
      stream: false,
      options: { num_predict: maxTokens },
      messages: [
        {
          role: 'system',
          content:
            'Write a concise creative draft following the user’s current instructions. Do not claim to have run tools.',
        },
        ...messages,
      ],
    })
    return { text: data.message.content.slice(0, 6000) }
  },
}
