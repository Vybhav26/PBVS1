import * as path from 'path';
import { NodeType } from '../types';

const ENTRY_NAMES = new Set([
  'index', 'main', 'app', 'server', '__init__', '__main__',
  'program', 'startup', 'mod',
]);

const COMPONENT_EXTENSIONS = new Set(['.tsx', '.jsx', '.vue', '.svelte']);

export function classifyNode(
  filePath: string,
  relativePath: string,
  importCount: number,
  isExternal: boolean
): NodeType {
  if (isExternal) {
    return 'external';
  }

  const basename = path.basename(filePath).toLowerCase();
  const ext = path.extname(filePath).toLowerCase();
  const stem = basename.slice(0, basename.length - ext.length);

  if (/\.(config|rc)\./.test(basename) || basename.includes('config.') || basename === 'dockerfile') {
    return 'config';
  }

  if (COMPONENT_EXTENSIONS.has(ext)) {
    return 'component';
  }

  if (ENTRY_NAMES.has(stem) && importCount === 0) {
    return 'entry';
  }

  if (relativePath.includes('/services/') || relativePath.includes('/service/')) {
    return 'service';
  }

  if (
    relativePath.includes('/utils/') ||
    relativePath.includes('/util/') ||
    relativePath.includes('/helpers/')
  ) {
    return 'util';
  }

  if (importCount === 0) {
    return 'entry';
  }

  return 'util';
}
