import type { WebMCPToolResponse } from 'use-webmcp-tool';

/**
 * Test harness for WebMCP tools. Installs a fake `document.modelContext`
 * that records registered tools, so tests can call a tool's `execute` the
 * way an agent would.
 *
 * ```ts
 * beforeEach(() => installModelContext());
 * afterEach(() => uninstallModelContext());
 * render(<Component />);
 * await waitFor(() => expect(getTool('list_sites')).toBeDefined());
 * const result = await callToolJson('list_sites', { page: 1 });
 * ```
 */

interface FakeModelContext {
  tools: Map<string, WebMCP.ModelContextTool>;
  registerTool: ReturnType<typeof createRegister>;
}

let current: FakeModelContext | null = null;

function createRegister(tools: Map<string, WebMCP.ModelContextTool>) {
  return (tool: WebMCP.ModelContextTool, options?: { signal?: AbortSignal }): void => {
    if (tools.has(tool.name)) throw new Error(`Tool "${tool.name}" is already registered`);
    tools.set(tool.name, tool);
    options?.signal?.addEventListener('abort', () => {
      if (tools.get(tool.name) === tool) tools.delete(tool.name);
    }, { once: true });
  };
}

/** Adds a fake `document.modelContext` and returns its tool map. */
export function installModelContext(): Map<string, WebMCP.ModelContextTool> {
  const tools = new Map<string, WebMCP.ModelContextTool>();
  const fake = {
    tools,
    registerTool: createRegister(tools),
    getTools: () => [...tools.values()],
  };
  current = fake;
  Object.defineProperty(document, 'modelContext', { value: fake as unknown as WebMCP.ModelContext, configurable: true, writable: true });
  return tools;
}

/** Removes the fake `document.modelContext`. */
export function uninstallModelContext(): void {
  current = null;
  Reflect.deleteProperty(document, 'modelContext');
}

function requireContext(): FakeModelContext {
  if (!current) throw new Error('Call installModelContext() before using the WebMCP harness');
  return current;
}

/** The registered tool with `name`, or `undefined`. */
export function getTool(name: string): WebMCP.ModelContextTool | undefined {
  return requireContext().tools.get(name);
}

/** Names of every registered tool. */
export function listTools(): string[] {
  return [...requireContext().tools.keys()];
}

/** Runs a registered tool's `execute` as an agent would and returns the raw response. */
export async function callTool(name: string, args: Record<string, unknown> = {}, signal: AbortSignal = new AbortController().signal): Promise<WebMCPToolResponse> {
  const tool = getTool(name);
  if (!tool) throw new Error(`Tool "${name}" is not registered. Registered: ${listTools().join(', ') || 'none'}`);
  const execute = tool.execute as unknown as (input: Record<string, unknown>, context: { signal: AbortSignal }) => Promise<WebMCPToolResponse>;
  return execute(args, { signal });
}

/** Joins the text blocks of a tool response. */
export function parseToolText(response: WebMCPToolResponse): string {
  return response.content
    .map((block) => ('text' in block && typeof block.text === 'string' ? block.text : ''))
    .join('');
}

/** Calls a tool and parses its text output as JSON. Throws when the tool returned an error. */
export async function callToolJson<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await callTool(name, args);
  const text = parseToolText(response);
  if (response.isError) throw new Error(`Tool "${name}" returned an error: ${text}`);
  return JSON.parse(text) as T;
}
