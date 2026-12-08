/** Character budgets from the build-webmcp-tools skill (docs/specs/webmcp/SPEC.md §4). */
export const BUDGETS = {
  toolName: 30,
  paramName: 30,
  description: 500,
  paramDescription: 150,
} as const;

export interface JsonSchemaProperty {
  type?: string | string[];
  description?: string;
  enum?: readonly (string | number | boolean)[];
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: readonly string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  default?: unknown;
  additionalProperties?: boolean;
}

export interface ToolInputSchema {
  type: 'object';
  properties?: Record<string, JsonSchemaProperty>;
  required?: readonly string[];
  additionalProperties?: boolean;
}

export interface ToolAnnotations {
  readOnlyHint?: true;
  untrustedContentHint?: true;
  consequentialHint?: true;
}

/** The static part of a tool: everything except `execute`. */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema?: ToolInputSchema;
  annotations?: ToolAnnotations;
}

const registry = new Map<string, ToolDefinition>();

/**
 * Declares a tool definition at module scope and adds it to the budget
 * registry. Spread the result into `useWebMCP({ ...definition, execute })`.
 * Throws on a duplicate name so two lanes cannot claim the same tool.
 */
export function defineTool<const T extends ToolDefinition>(definition: T): T {
  const existing = registry.get(definition.name);
  if (existing && existing !== definition) {
    throw new Error(`Duplicate WebMCP tool name: ${definition.name}`);
  }
  registry.set(definition.name, definition);
  return definition;
}

/** Every definition registered so far (populated when tool modules load). */
export function getToolDefinitions(): ToolDefinition[] {
  return [...registry.values()];
}

const TOOL_NAME = /^[a-z][a-z0-9_]*$/;

function checkProperties(prefix: string, properties: Record<string, JsonSchemaProperty> | undefined, problems: string[]): void {
  for (const [param, schema] of Object.entries(properties ?? {})) {
    const label = `${prefix}${param}`;
    if (param.length > BUDGETS.paramName) problems.push(`parameter "${label}" name is over ${BUDGETS.paramName} characters`);
    if (!schema.description) problems.push(`parameter "${label}" has no description`);
    else if (schema.description.length > BUDGETS.paramDescription) {
      problems.push(`parameter "${label}" description is over ${BUDGETS.paramDescription} characters`);
    }
    checkProperties(`${label}.`, schema.properties, problems);
    checkProperties(`${label}[].`, schema.items?.properties, problems);
  }
}

/** Lists every budget or naming problem in `definition`; empty when it passes. */
export function checkToolBudget(definition: ToolDefinition): string[] {
  const problems: string[] = [];
  const { name, description, inputSchema, annotations } = definition;
  if (!TOOL_NAME.test(name)) problems.push(`name "${name}" must be snake_case ASCII`);
  if (name.length > BUDGETS.toolName) problems.push(`name "${name}" is over ${BUDGETS.toolName} characters`);
  if (!description.trim()) problems.push('description is empty');
  if (description.length > BUDGETS.description) problems.push(`description is over ${BUDGETS.description} characters`);
  checkProperties('', inputSchema?.properties, problems);
  for (const required of inputSchema?.required ?? []) {
    if (!inputSchema?.properties?.[required]) problems.push(`required parameter "${required}" is not defined`);
  }
  for (const [hint, value] of Object.entries(annotations ?? {})) {
    if (value !== true) problems.push(`annotation "${hint}" must be omitted rather than false`);
  }
  return problems;
}
