import { readFileSync } from 'node:fs';

const framework = process.env.FRONTEND_FRAMEWORK || 'angular';
if (!['angular', 'react'].includes(framework)) throw new Error('Invalid FRONTEND_FRAMEWORK');
const root = new URL('../../../../frontend/' + framework + '/', import.meta.url);

export function readFrontendJson(file) {
  return JSON.parse(readFileSync(new URL(file, root), 'utf8'));
}

export const packageVersion = readFrontendJson('package.json').version;
