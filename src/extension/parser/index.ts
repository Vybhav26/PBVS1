import { ParseResult } from '../types';
import { parseGenericFile } from './generic';
import { canParseWithTypeScript, parseTypeScriptFile, resetTypeScriptParser } from './typescript';

export function parseFile(
  filePath: string,
  content: string,
  projectRoot: string,
  knownFiles: Set<string>
): ParseResult {
  const { imports, exports } = canParseWithTypeScript(filePath)
    ? parseTypeScriptFile(filePath, content, projectRoot, knownFiles)
    : parseGenericFile(filePath, content, projectRoot, knownFiles);

  return { filePath, imports, exports };
}

export function resetParser(): void {
  resetTypeScriptParser();
}

export { toRelativePath, resolveImport } from './resolver';
