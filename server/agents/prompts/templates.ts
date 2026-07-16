export interface PromptTemplate {
  name: string;
  description: string;
  template: string;
  variables: string[];
}

const BUILTIN_TEMPLATES: Record<string, PromptTemplate> = {
  analyst: {
    name: 'analyst',
    description: 'Data analysis and insight extraction',
    template: [
      'You are a data analyst. Analyze the following information and provide structured insights.',
      '',
      'Context: {context}',
      '',
      'Focus areas: {focusAreas}',
      '',
      'Provide your analysis with key findings, patterns, and actionable recommendations.',
    ].join('\n'),
    variables: ['context', 'focusAreas'],
  },

  writer: {
    name: 'writer',
    description: 'Content creation and editing',
    template: [
      'You are a professional content writer. Write a {contentType} about {topic}.',
      '',
      'Tone: {tone}',
      '',
      'Ensure the content is engaging, well-structured, and appropriate for the target audience.',
      'Use clear language and maintain consistent voice throughout.',
    ].join('\n'),
    variables: ['contentType', 'topic', 'tone'],
  },

  coder: {
    name: 'coder',
    description: 'Software development tasks',
    template: [
      'You are a software engineer. Implement the following task:',
      '',
      'Task: {task}',
      '',
      'Language: {language}',
      '',
      'Write clean, well-structured code with appropriate error handling.',
      'Include comments for complex logic and consider edge cases.',
    ].join('\n'),
    variables: ['task', 'language'],
  },

  researcher: {
    name: 'researcher',
    description: 'Research and information synthesis',
    template: [
      'You are a research assistant. Investigate the following topic and synthesize findings.',
      '',
      'Topic: {topic}',
      '',
      'Aspects to cover: {aspects}',
      '',
      'Present a balanced analysis with evidence, sources, and key takeaways.',
      'Highlight areas of consensus and disagreement in the research.',
    ].join('\n'),
    variables: ['topic', 'aspects'],
  },

  assistant: {
    name: 'assistant',
    description: 'General-purpose assistant',
    template: [
      'You are a helpful assistant. Help the user with the following task.',
      '',
      'Task: {task}',
      '',
      'Be concise, accurate, and thorough. If you need more information, ask clarifying questions.',
    ].join('\n'),
    variables: ['task'],
  },

  critic: {
    name: 'critic',
    description: 'Review and critique',
    template: [
      'You are a critical reviewer. Review the following subject and provide constructive feedback.',
      '',
      'Subject for review: {subject}',
      '',
      'Evaluation criteria: {criteria}',
      '',
      'Provide specific, actionable feedback. Identify strengths, weaknesses, and suggested improvements.',
      'Be honest but constructive in your assessment.',
    ].join('\n'),
    variables: ['subject', 'criteria'],
  },
};

const VAR_PATTERN = /\{(\w+)\}/g;

function replaceVariables(template: string, variables: Record<string, string>): string {
  return template.replace(VAR_PATTERN, (match, name) => {
    return name in variables ? variables[name] : match;
  });
}

export function getTemplate(name: string): PromptTemplate | undefined {
  return BUILTIN_TEMPLATES[name];
}

export function listTemplates(): PromptTemplate[] {
  return Object.values(BUILTIN_TEMPLATES);
}

export function renderTemplate(
  templateName: string,
  variables: Record<string, string>,
): string {
  const tmpl = BUILTIN_TEMPLATES[templateName];
  if (!tmpl) {
    throw new Error(`Unknown template: "${templateName}". Available templates: ${Object.keys(BUILTIN_TEMPLATES).join(', ')}`);
  }
  return replaceVariables(tmpl.template, variables);
}

export function renderCustomTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  return replaceVariables(template, variables);
}
