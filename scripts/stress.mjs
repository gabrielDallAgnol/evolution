// npm run stress -- lift [film=<case>] [only=<start of a case's name>] [clips]
// Plays one interaction from many places on a bare stage and says where it breaks: scripts/stress/run.js.
import { spawnSync } from 'node:child_process';
const words = process.argv.slice(2);
const use = words.find((w) => !w.includes('=') && w !== 'clips') ?? 'lift';
const more = words.filter((w) => w.includes('=')).map((w) => `&${w}`).join('');
const done = spawnSync(process.execPath, ['scripts/play.mjs', `?trials&stress=${use}${more}${words.includes('clips') ? '&clips' : ''}`, 'run=scripts/stress/run.js'], { stdio: 'inherit' });
process.exit(done.status ?? 1);
