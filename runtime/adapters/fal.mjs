export default {
  id: 'fal', contract: 'hosted-image/1', version: '1.0.0',
  async generate(prompt, api) {
    const response = await api('/fal-ai/flux/schnell', { prompt });
    return response.images[0].url;
  }
};
