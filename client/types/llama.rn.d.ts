declare module "llama.rn" {
  interface LlamaContext {
    completion(
      params: {
        messages: Array<{ role: string; content: string }>;
        n_predict: number;
        temperature: number;
        stop: string[];
      },
      callback: (data: { token: string }) => void
    ): Promise<{ text: string; timings: Record<string, number> }>;
    release(): Promise<void>;
  }

  interface InitLlamaParams {
    model: string;
    n_ctx?: number;
    n_batch?: number;
    n_threads?: number;
    n_gpu_layers?: number;
    use_mlock?: boolean;
    use_mmap?: boolean;
    [key: string]: unknown;
  }

  export function initLlama(params: InitLlamaParams): Promise<LlamaContext>;
}
