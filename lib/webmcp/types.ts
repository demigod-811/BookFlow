// Minimal typings for the bits of the WebMCP imperative API we use.
// (Chrome's preview API is still moving, see docs/WEBMCP.md for the versions I tested.)

export type WebMcpTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean; consequentialHint?: boolean };
  execute: (input: Record<string, unknown>, extra?: { signal?: AbortSignal }) => Promise<unknown>;
};

export type ModelContext = {
  registerTool: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => Promise<unknown> | unknown;
  // used by DevTools / agents (and by our own tests) to find and call tools
  getTools?: () => Promise<{ name: string; description: string; inputSchema: unknown }[]>;
  executeTool?: (tool: unknown, input: unknown) => Promise<unknown>;
};

declare global {
  interface Document {
    modelContext?: ModelContext;
  }
}
