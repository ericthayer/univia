import { render, waitFor } from '@testing-library/react';
import { useWebMCP } from 'use-webmcp-tool';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, listTools, parseToolText, uninstallModelContext } from './webmcp';

interface EchoArgs { message: string }

function EchoTool({ enabled = true }: { enabled?: boolean }) {
  useWebMCP<EchoArgs, { echoed: string }>({
    name: 'echo_message',
    description: 'Echoes a message.',
    inputSchema: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
    annotations: { readOnlyHint: true },
    enabled,
    execute: ({ message }) => {
      if (!message) throw new Error('Give a message to echo.');
      return { echoed: message };
    },
  });
  return null;
}

describe('WebMCP test harness', () => {
  beforeEach(() => {
    installModelContext();
  });
  afterEach(() => {
    uninstallModelContext();
  });

  it('captures registered tools and runs them like an agent', async () => {
    render(<EchoTool />);
    await waitFor(() => expect(getTool('echo_message')).toBeDefined());
    expect(getTool('echo_message')?.annotations).toEqual({ readOnlyHint: true });
    await expect(callToolJson('echo_message', { message: 'hi' })).resolves.toEqual({ echoed: 'hi' });
  });

  it('returns thrown errors as error responses', async () => {
    render(<EchoTool />);
    await waitFor(() => expect(listTools()).toContain('echo_message'));
    const response = await callTool('echo_message', { message: '' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('Give a message to echo.');
  });

  it('unregisters a tool on unmount or when disabled', async () => {
    const { rerender, unmount } = render(<EchoTool />);
    await waitFor(() => expect(listTools()).toEqual(['echo_message']));
    rerender(<EchoTool enabled={false} />);
    await waitFor(() => expect(listTools()).toEqual([]));
    rerender(<EchoTool />);
    await waitFor(() => expect(listTools()).toEqual(['echo_message']));
    unmount();
    expect(listTools()).toEqual([]);
  });

  it('explains when a tool is missing', async () => {
    await expect(callTool('missing_tool')).rejects.toThrow('Tool "missing_tool" is not registered');
  });
});
