import * as path from 'path';

/** Extensions treated as binary — skipped during indexing. */
export const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.svg',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.zip', '.tar', '.gz', '.bz2', '.7z', '.rar',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.mp3', '.mp4', '.avi', '.mov', '.wav',
  '.lock', '.map',
]);

export const DEFAULT_INCLUDE_PATTERNS = ['**/*'];

export const DEFAULT_EXCLUDE_PATTERNS = [
  '**/node_modules/**',
  '**/dist/**',
  '**/out/**',
  '**/.git/**',
  '**/media/**',
  '**/*.min.js',
];

/** Extensions we attempt to resolve as local file paths. */
export const RESOLVABLE_EXTENSIONS = [
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.pyw',
  '.java', '.kt', '.kts', '.scala',
  '.go',
  '.rs',
  '.cs',
  '.rb',
  '.php',
  '.css', '.scss', '.sass', '.less',
  '.html', '.htm', '.vue', '.svelte',
  '.cpp', '.cc', '.cxx', '.c', '.h', '.hpp', '.hh',
  '.swift', '.m', '.mm',
  '.sql',
  '.md', '.markdown',
  '.json', '.yaml', '.yml', '.toml', '.xml',
  '.sh', '.bash', '.zsh', '.ps1',
  '.dockerfile',
];

export function isBinaryPath(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) {
    return true;
  }
  const base = path.basename(filePath).toLowerCase();
  return base === '.ds_store' || base === 'thumbs.db';
}

export function isTextFile(filePath: string, content: Buffer): boolean {
  if (isBinaryPath(filePath)) {
    return false;
  }
  // Null byte in first 8KB → binary
  const sample = content.subarray(0, Math.min(content.length, 8192));
  return !sample.includes(0);
}

export function getIncludePatterns(): string[] {
  // Read at call site via vscode config; exported for tests/default
  return DEFAULT_INCLUDE_PATTERNS;
}

export function buildExcludeGlob(patterns: string[]): string {
  return `{${patterns.join(',')}}`;
}

export function detectLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (!ext) {
    const base = path.basename(filePath).toLowerCase();
    if (base === 'dockerfile') return 'dockerfile';
    if (base === 'makefile') return 'makefile';
    return 'unknown';
  }
  return ext.slice(1);
}
