import { modules } from './modules.mjs';
import { authenticatedApi, comfyOrigin, readImage } from './transport.mjs';
export { graph } from './adapters/comfyui.mjs';

// ImagineArt uses its own SDK. Only the HTTP adapters need an authenticated API here.
const hosted = {
  imagineart: { key: 'IMAGINEART_API_KEY' },
  fal: { key: 'FAL_KEY', origin: 'https://fal.run', scheme: 'Key' },
  replicate: { key: 'REPLICATE_API_TOKEN', origin: 'https://api.replicate.com', scheme: 'Bearer' }
};
export const keys = Object.freeze(Object.fromEntries(Object.entries(hosted).map(([id, value]) => [id, value.key])));

export function createProviders(selected, env = process.env) {
  const hasKey = id => Boolean(env[keys[id]] || (id === 'imagineart' && env.IMAGINE_API_KEY));
  async function generate(input, pause, signal) {
    const { provider, prompt } = input;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) throw Error('Enter a prompt of 1–2000 characters.');
    if (provider === 'comfyui') return readImage(await selected.comfyui.generate(input, pause ?? 1500, signal), comfyOrigin);
    if (typeof provider !== 'string' || !Object.hasOwn(hosted, provider) || !hasKey(provider)) throw Error('Provider key is missing.');
    if (input.image || input.mask !== undefined) throw Error('Reference images require ComfyUI.');
    if (provider === 'imagineart') return selected.imagineart.generate(input, env, pause, signal);
    const { origin, scheme, key } = hosted[provider];
    const api = authenticatedApi(origin, scheme + ' ' + env[key]);
    return readImage(await selected[provider].generate(prompt, api, pause ?? 1500));
  }
  return {
    generate,
    inventory: () => selected.comfyui.inventory(),
    configured: () => Object.keys(hosted).filter(hasKey)
  };
}

export const { generate, inventory } = createProviders(modules);
