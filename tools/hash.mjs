// 서비스에 나가는 파일의 지문을 deploy/files.sha256에 다시 적는다: node tools/hash.mjs (git add 뒤, 커밋 앞에)
// 새 파일도 저절로 들어간다. --check를 붙이면 견주기만 한다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);
const SKIP = /^(deploy|docs|firebase|tests|tools)\/|^(\.gitignore|package\.json|[^/]*\.md)$/;
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(f => f && !SKIP.test(f)).sort((a, b) => a < b ? -1 : 1);
const text = files.map(f => createHash('sha256').update(readFileSync(f)).digest('hex') + '  ' + f + '\n').join('');
const out = 'deploy/files.sha256';
if (process.argv.includes('--check')) { const same = readFileSync(out, 'utf8') === text; console.log(same ? `지문 ${files.length}개 맞음` : '지문이 다르다: node tools/hash.mjs'); process.exit(same ? 0 : 1); }
writeFileSync(out, text); console.log(`지문 ${files.length}개를 적음`);
