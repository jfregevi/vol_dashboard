// Hash routing: "#/", "#/indicators", "#/regime", "#/premium", "#/context[/METRIC]", "#/surface", "#/help[/section]".
export type Page = 'overview' | 'indicators' | 'regime' | 'premium' | 'context' | 'surface' | 'help';
export interface Route { page: Page; param: string | null }

const NAMED = ['overview', 'indicators', 'regime', 'premium', 'context', 'surface', 'help'] as const;

export function parseHash(hash: string = window.location.hash): Route {
  const path = hash.replace(/^#/, '') || '/';
  const [, first = '', second = ''] = path.split('/');
  const page = first === '' ? 'overview' : NAMED.find((p) => p === first) ?? 'overview';
  return { page, param: second || null };
}

/** "/regime" -> "#/regime" (for <a href>). */
export const href = (to: string): string => `#${to}`;
