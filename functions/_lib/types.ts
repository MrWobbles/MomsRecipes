export interface KVNamespaceBinding {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2ObjectBodyLike {
  readonly body: ReadableStream | null;
  readonly httpEtag: string;
  text(): Promise<string>;
}

export interface R2BucketBinding {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: string | ArrayBuffer | ReadableStream,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
}

export interface FetcherBinding {
  fetch(request: Request | string): Promise<Response>;
}

export interface HTMLRewriterElement {
  setAttribute(name: string, value: string): HTMLRewriterElement;
  setInnerContent(content: string, options?: { html?: boolean }): HTMLRewriterElement;
  append(content: string, options?: { html?: boolean }): HTMLRewriterElement;
}

export interface HTMLRewriterInstance {
  on(
    selector: string,
    handlers: {
      element?: (element: HTMLRewriterElement) => void | Promise<void>;
    },
  ): HTMLRewriterInstance;
  transform(response: Response): Response;
}

export interface HTMLRewriterConstructor {
  new (): HTMLRewriterInstance;
}

declare global {
  const HTMLRewriter: HTMLRewriterConstructor;
}

export interface WorkersAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface Env {
  readonly ASSETS: FetcherBinding;
  readonly AI?: WorkersAiBinding;
  readonly USERS_KV?: KVNamespaceBinding;
  readonly TENANTS_KV?: KVNamespaceBinding;
  readonly BACKUPS_R2?: R2BucketBinding;
  readonly MEDIA_R2?: R2BucketBinding;
  readonly JWT_SECRET?: string;
  readonly SIGNUP_INVITE_CODE?: string;
  readonly SUPERADMIN_EMAILS?: string;
  readonly AGENT_API_KEY?: string;
  readonly APPROVAL_SIGNING_SECRET?: string;
  readonly RESEND_API_KEY?: string;
  readonly NTFY_TOPIC_URL?: string;
  readonly INQUIRY_FROM_EMAIL?: string;
  readonly INQUIRY_TO_EMAIL?: string;
  readonly USDA_FDC_API_KEY?: string;
  readonly WALMART_CONSUMER_ID?: string;
  readonly WALMART_PRIVATE_KEY?: string;
  readonly WALMART_KEY_VERSION?: string;
  readonly WALMART_PUBLISHER_ID?: string;
}
