import { ImportEntry } from '../types';
import { resolveImport } from './resolver';

interface LanguageRule {
  pattern: RegExp;
  moduleStyle?: boolean;
}

const RULES_BY_EXTENSION: Record<string, LanguageRule[]> = {
  py: [
    { pattern: /^\s*from\s+(\.+[\w.]*)\s+import/gm, moduleStyle: false },
    { pattern: /^\s*import\s+(\.+[\w.]+)/gm, moduleStyle: false },
    { pattern: /^\s*from\s+([\w.]+)\s+import/gm, moduleStyle: true },
    { pattern: /^\s*import\s+([\w.]+)/gm, moduleStyle: true },
  ],
  java: [{ pattern: /^\s*import\s+(?:static\s+)?([\w.]+(?:\.\*)?)\s*;/gm, moduleStyle: true }],
  kt: [{ pattern: /^\s*import\s+([\w.]+(?:\.\*)?)/gm, moduleStyle: true }],
  kts: [{ pattern: /^\s*import\s+([\w.]+(?:\.\*)?)/gm, moduleStyle: true }],
  scala: [{ pattern: /^\s*import\s+([\w.]+)/gm, moduleStyle: true }],
  go: [
    { pattern: /^\s*import\s+"([^"]+)"/gm, moduleStyle: false },
    { pattern: /^\s*"([^"]+)"\s*$/gm, moduleStyle: false },
  ],
  rs: [
    { pattern: /^\s*use\s+([\w:]+(?:::|\*)*[\w*]*)\s*;/gm, moduleStyle: true },
    { pattern: /^\s*mod\s+([\w]+)\s*;/gm, moduleStyle: true },
  ],
  cs: [{ pattern: /^\s*using\s+(?:static\s+)?([\w.]+)\s*;/gm, moduleStyle: true }],
  rb: [
    { pattern: /^\s*require(?:_relative)?\s+['"]([^'"]+)['"]/gm, moduleStyle: false },
    { pattern: /^\s*load\s+['"]([^'"]+)['"]/gm, moduleStyle: false },
  ],
  php: [
    { pattern: /^\s*(?:require|include|require_once|include_once)\s*\(?\s*['"]([^'"]+)['"]/gm, moduleStyle: false },
    { pattern: /^\s*use\s+([\w\\]+)/gm, moduleStyle: true },
  ],
  css: [
    { pattern: /@import\s+['"]([^'"]+)['"]/g, moduleStyle: false },
    { pattern: /@import\s+url\(\s*['"]?([^'")]+)['"]?\s*\)/g, moduleStyle: false },
  ],
  scss: [{ pattern: /@(?:import|use|forward)\s+['"]([^'"]+)['"]/g, moduleStyle: false }],
  sass: [{ pattern: /@(?:import|use|forward)\s+['"]([^'"]+)['"]/g, moduleStyle: false }],
  less: [{ pattern: /@import\s+(?:\(reference\)\s*)?['"]([^'"]+)['"]/g, moduleStyle: false }],
  html: [
    { pattern: /<script[^>]+src=["']([^"']+)["']/gi, moduleStyle: false },
    { pattern: /<link[^>]+href=["']([^"']+)["']/gi, moduleStyle: false },
  ],
  htm: [
    { pattern: /<script[^>]+src=["']([^"']+)["']/gi, moduleStyle: false },
    { pattern: /<link[^>]+href=["']([^"']+)["']/gi, moduleStyle: false },
  ],
  vue: [
    { pattern: /^\s*import\s.+from\s+['"]([^'"]+)['"]/gm, moduleStyle: false },
    { pattern: /@import\s+['"]([^'"]+)['"]/g, moduleStyle: false },
  ],
  svelte: [{ pattern: /^\s*import\s.+from\s+['"]([^'"]+)['"]/gm, moduleStyle: false }],
  cpp: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  cc: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  cxx: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  c: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  h: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  hpp: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  hh: [{ pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false }],
  swift: [{ pattern: /^\s*import\s+([\w.]+)/gm, moduleStyle: true }],
  sh: [{ pattern: /^\s*(?:source|\.\s)\s*['"]?([^\s'"]+)['"]?/gm, moduleStyle: false }],
  bash: [{ pattern: /^\s*(?:source|\.\s)\s*['"]?([^\s'"]+)['"]?/gm, moduleStyle: false }],
  ps1: [{ pattern: /^\s*\.\s+['"]?([^\s'"]+)['"]?/gm, moduleStyle: false }],
  sql: [{ pattern: /^\s*\\i\s+['"]?([^\s'"]+)['"]?/gim, moduleStyle: false }],
  dockerfile: [{ pattern: /^\s*(?:COPY|ADD)\s+(\S+)/gim, moduleStyle: false }],
};

const GENERIC_RULES: LanguageRule[] = [
  { pattern: /#\s*include\s+"([^"]+)"/g, moduleStyle: false },
  { pattern: /(?:require|require_relative|load|source)\s*\(?\s*['"]([^'"]+)['"]/g, moduleStyle: false },
  { pattern: /@import\s+['"]([^'"]+)['"]/g, moduleStyle: false },
  { pattern: /^\s*import\s.+from\s+['"]([^'"]+)['"]/gm, moduleStyle: false },
  { pattern: /^\s*from\s+['"]([^'"]+)['"]\s+import/gm, moduleStyle: false },
];

function getExtKey(filePath: string): string {
  const base = filePath.split(/[/\\]/).pop()?.toLowerCase() ?? '';
  if (base === 'dockerfile') return 'dockerfile';
  if (base.startsWith('dockerfile.')) return 'dockerfile';
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1) : '';
}

function extractWithRules(
  content: string,
  rules: LanguageRule[],
  filePath: string,
  projectRoot: string,
  knownFiles: Set<string>
): ImportEntry[] {
  const seen = new Set<string>();
  const imports: ImportEntry[] = [];

  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(content)) !== null) {
      const source = match[1]?.trim();
      if (!source || seen.has(source)) continue;
      seen.add(source);

      const isRelative = source.startsWith('.') || source.startsWith('/');
      const isExternal = rule.moduleStyle ? !isRelative : !isRelative && !source.includes('/');

      let resolvedPath = 'external';
      let external = isExternal;

      if (isRelative || source.includes('/')) {
        const resolved = resolveImport(source, filePath, projectRoot, knownFiles);
        resolvedPath = resolved.resolvedPath;
        external = resolved.isExternal;
      } else if (rule.moduleStyle) {
        external = true;
      }

      imports.push({
        source,
        resolvedPath: external ? 'external' : resolvedPath,
        isExternal: external,
        importedNames: ['*'],
      });
    }
  }

  return imports;
}

export function parseGenericFile(
  filePath: string,
  content: string,
  projectRoot: string,
  knownFiles: Set<string>
): { imports: ImportEntry[]; exports: string[] } {
  const extKey = getExtKey(filePath);
  const rules = RULES_BY_EXTENSION[extKey] ?? [];
  const imports = extractWithRules(content, rules, filePath, projectRoot, knownFiles);

  const fallback = extractWithRules(content, GENERIC_RULES, filePath, projectRoot, knownFiles);
  const merged = [...imports];
  const seen = new Set(imports.map((i) => i.source));
  for (const imp of fallback) {
    if (!seen.has(imp.source)) {
      merged.push(imp);
      seen.add(imp.source);
    }
  }

  return { imports: merged, exports: [] };
}
