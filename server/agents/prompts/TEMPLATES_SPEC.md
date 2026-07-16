# Spec: #28 Agent Prompt Templates

## Objective
Pre-built reusable system prompt templates with `{variable}` substitution for different agent roles. A simple template registry users/agents can pull from instead of writing prompts from scratch.

## Design
A standalone module exporting template registry + render function:

### Template Format
Each template has: `name`, `description`, `template` (string with `{variable}` placeholders), `variables` (list of expected variables).

### Built-in Templates
- **analyst** — "You are a data analyst. Analyze {context} with focus on {focusAreas}…"
- **writer** — "You are a content writer. Write {contentType} about {topic} in {tone} tone…"
- **coder** — "You are a software engineer. Implement {task} in {language}…"
- **researcher** — "You are a research assistant. Investigate {topic} covering {aspects}…"
- **assistant** — "You are a helpful assistant. Help the user with {task}…"
- **critic** — "You are a critical reviewer. Review {subject} against {criteria}…"

### Functions
- `renderTemplate(templateName, variables)` — substitutes variables and returns prompt
- `getTemplate(name)` — returns template metadata
- `listTemplates()` — returns all available templates
- `renderCustomTemplate(template, variables)` — renders a raw string with variable substitution (for user-defined templates)

### Variable Substitution
- Uses `{variableName}` syntax
- Missing variables → leave `{variableName}` as-is (don't error)
- Extra variables in input that aren't in template → ignore
- Case-sensitive matching

## Exports
- `renderTemplate(templateName, variables): string`
- `getTemplate(name): PromptTemplate | undefined`
- `listTemplates(): PromptTemplate[]`
- `renderCustomTemplate(template, variables): string`
- `PromptTemplate` interface: `{ name, description, template, variables }`

## File
- `server/agents/prompts/templates.ts`
- Tests: `server/agents/prompts/__tests__/templates.test.ts`

## Success Criteria
- renderTemplate returns prompt with all variables substituted
- Missing variables preserved as `{variableName}` in output
- getTemplate returns correct template metadata
- listTemplates returns all built-in templates
- renderCustomTemplate works with any string
- Unknown template name throws descriptive error
- All edge cases tested: empty variables, nested braces, special chars
