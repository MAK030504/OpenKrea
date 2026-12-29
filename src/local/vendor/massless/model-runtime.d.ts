export interface FileSpec { url: string; size: number; sha256: string; localPath?: string }
type Progress = (fraction: number, label: string) => void;
interface Tensor { data: Float32Array; dispose(): void }
export interface ModelSession {
  backend: 'webgpu' | 'wasm';
  ort: { Tensor: new (type: 'float32' | 'int64', data: Float32Array | BigInt64Array, dims: number[]) => Tensor };
  session: { outputNames: string[]; run(inputs: Record<string, Tensor>): Promise<Record<string, Tensor>> };
}
export function fetchVerified(file: FileSpec, label: string, progress: Progress): Promise<ArrayBuffer>;
export function withModel<T>(model: { name: string; files: { webgpu?: FileSpec; wasm: FileSpec } }, run: (entry: ModelSession) => Promise<T>, progress: Progress): Promise<T>;
