// Angular and Vitest write paths relative to their workspace. The scanner
// indexes both siblings from their parent, including any shared TS modules.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const coverage = process.argv[2];
const path = coverage || 'test-results/sonar.xml';
// A console-only test may skip the XML reporter or leave a previous run's file in place.
if (!coverage && !existsSync(path)) process.exit(0);
const pattern = coverage ? /^(SF:)([^\r\n]+)/gm : /(<file path=")([^"]+)/g;
const report = readFileSync(path, 'utf8');
const normalized = report.replace(pattern, (match, prefix, file) =>
  /^(angular|common|react)\//.test(file) ? match :
  prefix + relative('..', resolve(file)).split(sep).join('/')
);
if (report !== normalized) writeFileSync(path, normalized);
