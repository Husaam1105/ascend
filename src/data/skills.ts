import type { Skill } from '../types/domain';

const groups: Record<string, [string, string][]> = {
  Programming: [['variables', 'Variables and input/output'], ['types', 'Types and conversion'], ['conditions', 'Conditions'], ['loops', 'Loops'], ['functions', 'Functions and decomposition'], ['collections', 'Collections'], ['files', 'Files and formats'], ['exceptions', 'Exceptions'], ['oop', 'Object-oriented programming'], ['testing', 'Testing'], ['debugging', 'Debugging']],
  'Computer science': [['complexity', 'Complexity'], ['searching', 'Searching'], ['sorting', 'Sorting'], ['stacks-queues', 'Stacks and queues'], ['maps', 'Hash maps'], ['recursion', 'Recursion']],
  Engineering: [['git', 'Git and GitHub'], ['http-apis', 'HTTP, APIs and JSON'], ['web', 'HTML and CSS'], ['app-ui', 'Interactive app interfaces'], ['sql', 'SQL and SQLite'], ['deployment', 'Deployment'], ['docs', 'Technical documentation']],
  'Math and data': [['math-functions', 'Functions and derivatives'], ['probability', 'Probability'], ['statistics', 'Statistics'], ['vectors', 'Vectors and matrices'], ['dataframes', 'NumPy and Pandas'], ['eda', 'Exploratory analysis']],
  'Machine learning': [['regression', 'Regression'], ['classification', 'Classification'], ['trees', 'Trees and ensembles'], ['evaluation', 'Model evaluation'], ['leakage', 'Leakage and data splits'], ['neural-networks', 'Neural networks']],
  'Applied AI': [['nlp', 'Natural language processing'], ['embeddings', 'Embeddings and search'], ['attention-llms', 'Attention and LLMs'], ['rag', 'Retrieval-augmented generation'], ['ai-evaluation', 'Evaluating AI systems']],
  Research: [['literature', 'Reading literature'], ['problem-framing', 'Problem framing and ethics'], ['hypothesis', 'Questions and hypotheses'], ['baselines', 'Baselines'], ['experiments', 'Controlled experiments'], ['error-analysis', 'Error analysis'], ['reproducibility', 'Reproducibility'], ['research-writing', 'Research writing'], ['communication', 'Explaining technical work']],
};
export const skills: Skill[] = Object.entries(groups).flatMap(([group, items]) => items.map(([id, title]) => ({ id, title, group })));
