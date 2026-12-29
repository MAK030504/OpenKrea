export async function download(model, offset = 0) {
  const hub = await import('@huggingface/hub').catch(() => { throw Error('Run npm ci --prefix runtime, then retry.'); });
  const file = await hub.downloadFile({ repo: model.repo, revision: model.revision, path: model.path || model.name, xet: false });
  if (!file || file.size !== model.size) throw Error('Unexpected model size from Hugging Face.');
  return (offset ? file.slice(offset) : file).stream();
}

export default {
  id: 'huggingface', contract: 'checkpoint/1', version: '1.0.0', download
};
