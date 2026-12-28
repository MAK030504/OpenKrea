import { poll } from '../transport.mjs';

export default {
  id: 'replicate', contract: 'hosted-image/1', version: '1.0.0',
  async generate(prompt, api, pause) {
    const task = await api('/v1/models/black-forest-labs/flux-schnell/predictions', { input: { prompt } });
    const job = await poll('replicate', task?.id, pause, id => api('/v1/predictions/' + id));
    const first = Array.isArray(job.output) ? job.output[0] : job.output;
    return first?.url || first;
  }
};
