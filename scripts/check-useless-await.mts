import { readFileSync } from 'node:fs';
import path from 'node:path';
import { API } from 'typescript/unstable/sync';

const root = path.resolve(import.meta.dirname, '..');
const { workspaces } = JSON.parse(
  readFileSync(path.join(root, 'package.json'), 'utf8')
) as {
  workspaces: string[];
};
const configPaths = workspaces.map((workspace) =>
  path.join(root, workspace, 'tsconfig.json')
);
const CODES = new Set([80007]);

const api = new API({ cwd: root });
const snapshot = api.updateSnapshot({ openProjects: configPaths });

const position = (fileName: string, pos: number) => {
  const lines = readFileSync(fileName, 'utf8').slice(0, pos).split('\n');
  return `${lines.length}:${lines[lines.length - 1].length + 1}`;
};

const seen = new Set<string>();
let count = 0;
for (const configPath of configPaths) {
  const project = snapshot.getProject(configPath);
  if (!project) throw new Error(`Projet introuvable : ${configPath}`);
  for (const file of project.program.getSourceFileNames()) {
    if (file.includes('/node_modules/') || seen.has(file)) continue;
    seen.add(file);
    for (const d of project.program.getSuggestionDiagnostics(file)) {
      if (!CODES.has(d.code)) continue;
      const fileName = d.fileName ?? file;
      console.error(
        `${path.relative(root, fileName)}:${position(fileName, d.pos)} TS${d.code}: ${d.text}`
      );
      count++;
    }
  }
}

api.close();

if (count > 0) {
  console.error(`\n${count} await inutile(s) trouvé(s).`);
  process.exit(1);
}
