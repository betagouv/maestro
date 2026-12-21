import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  API,
  formatDiagnostics,
  sortAndDeduplicateDiagnostics
} from 'typescript/sync';

const root = path.resolve(import.meta.dirname, '..');
const { workspaces } = JSON.parse(
  readFileSync(path.join(root, 'package.json'), 'utf8')
) as {
  workspaces: string[];
};
const configPaths = workspaces.map((workspace) =>
  path.join(root, workspace, 'tsconfig.json')
);
const IGNORED_CODES = new Set([6385]);

using api = new API({ cwd: root });
const snapshot = api.createSnapshot({ openProjects: configPaths });

const diagnostics = sortAndDeduplicateDiagnostics(
  configPaths.flatMap((configPath) => {
    const project = snapshot.getConfiguredProject(configPath);
    if (!project) throw new Error(`Projet introuvable : ${configPath}`);
    const files = project.program
      .getSourceFileNames()
      .filter((file) => !file.includes('/node_modules/'));
    return project.program
      .getSuggestionDiagnostics(files)
      .filter((d) => !IGNORED_CODES.has(d.code));
  })
);

if (diagnostics.length > 0) {
  console.error(formatDiagnostics(diagnostics, api));
  console.error(`${diagnostics.length} suggestions trouvée(s).`);
  process.exitCode = 1;
}
