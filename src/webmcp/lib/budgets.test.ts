import { describe, expect, it } from 'vitest';
import { checkToolBudget, defineTool, getToolDefinitions } from './budgets';

// Load every lane module so each `defineTool` call adds its definition.
import.meta.glob(['../tools/**/*.{ts,tsx}', '!../tools/**/*.test.*'], { eager: true });

describe('tool budgets', () => {
  it.each(getToolDefinitions().map((definition) => [definition.name, definition] as const))('%s stays within budget', (_name, definition) => {
    expect(checkToolBudget(definition)).toEqual([]);
  });

  it('accepts a definition within budget', () => {
    expect(checkToolBudget({
      name: 'list_items',
      description: 'Lists items.',
      inputSchema: { type: 'object', properties: { page: { type: 'integer', description: 'Page number, from 1.' } } },
      annotations: { readOnlyHint: true },
    })).toEqual([]);
  });

  it('reports every budget problem', () => {
    const problems = checkToolBudget({
      name: 'ThisToolNameIsFarTooLongForTheBudget',
      description: 'x'.repeat(501),
      inputSchema: {
        type: 'object',
        properties: {
          a_parameter_name_that_is_too_long: { type: 'string', description: 'y'.repeat(151) },
          nested: { type: 'object', properties: { inner: { type: 'string' } } },
        },
        required: ['missing'],
      },
    });
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringContaining('snake_case'),
      expect.stringContaining('over 30'),
      expect.stringContaining('description is over 500'),
      expect.stringContaining('parameter "a_parameter_name_that_is_too_long" name is over 30'),
      expect.stringContaining('description is over 150'),
      expect.stringContaining('"nested.inner" has no description'),
      expect.stringContaining('"missing" is not defined'),
    ]));
  });

  it('rejects duplicate tool names', () => {
    defineTool({ name: 'budget_test_tool', description: 'First.' });
    expect(() => defineTool({ name: 'budget_test_tool', description: 'Second.' })).toThrow('Duplicate WebMCP tool name');
  });
});
