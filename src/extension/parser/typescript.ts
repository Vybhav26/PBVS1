import { Project, SyntaxKind } from 'ts-morph';
import { ImportEntry } from '../types';
import { resolveImport } from './resolver';

const TS_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

export function canParseWithTypeScript(filePath: string): boolean {
  return TS_EXTENSIONS.has(getExt(filePath));
}

let project: Project | null = null;

function getProject(): Project {
  if (!project) {
    project = new Project({
      useInMemoryFileSystem: true,
      skipAddingFilesFromTsConfig: true,
      compilerOptions: { allowJs: true },
    });
  }
  return project;
}

function getExt(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx >= 0 ? filePath.slice(idx).toLowerCase() : '';
}

export function parseTypeScriptFile(
  filePath: string,
  content: string,
  projectRoot: string,
  knownFiles: Set<string>
): { imports: ImportEntry[]; exports: string[] } {
  const proj = getProject();
  const sourceFile = proj.createSourceFile(filePath, content, { overwrite: true });

  const imports: ImportEntry[] = [];

  for (const decl of sourceFile.getImportDeclarations()) {
    if (decl.isTypeOnly()) continue;

    const source = decl.getModuleSpecifierValue();
    const { resolvedPath, isExternal } = resolveImport(source, filePath, projectRoot, knownFiles);
    const importedNames: string[] = [];

    if (decl.getDefaultImport()) importedNames.push('default');
    for (const named of decl.getNamedImports()) importedNames.push(named.getName());
    if (decl.getNamespaceImport()) importedNames.push('*');

    imports.push({ source, resolvedPath, isExternal, importedNames });
  }

  for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expression = call.getExpression();
    if (expression.getKind() !== SyntaxKind.Identifier || expression.getText() !== 'require') {
      continue;
    }

    const args = call.getArguments();
    if (args.length === 0 || !args[0].isKind(SyntaxKind.StringLiteral)) continue;

    const source = args[0].getLiteralText();
    const { resolvedPath, isExternal } = resolveImport(source, filePath, projectRoot, knownFiles);
    imports.push({ source, resolvedPath, isExternal, importedNames: ['default'] });
  }

  const exports: string[] = [];

  for (const decl of sourceFile.getExportDeclarations()) {
    for (const named of decl.getNamedExports()) exports.push(named.getName());
  }

  if (sourceFile.getDefaultExportSymbol()) exports.push('default');

  for (const [name] of sourceFile.getExportedDeclarations()) {
    if (name !== 'default') exports.push(name);
  }

  return { imports, exports: [...new Set(exports)] };
}

export function resetTypeScriptParser(): void {
  project = null;
}
