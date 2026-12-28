// เรียก Firebase CLI ด้วย Java 25 ขึ้นไป โดยไม่แตะค่า Java ของระบบ
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const MIN_JAVA = 25;
const exe = process.platform === 'win32' ? 'java.exe' : 'java';

function javaMajor(command) {
  const result = spawnSync(command, ['-version'], { encoding: 'utf8' });
  const version = /version "(\d+)(?:\.(\d+))?/.exec(result.stderr ?? '');
  if (!version) return 0;
  return Number(version[1] === '1' ? version[2] : version[1]);
}

// หา bin ของ Java ใน ~/.jdks ลึกไม่เกินสองชั้น
function* localJavaBins() {
  const root = join(homedir(), '.jdks');
  if (!existsSync(root)) return;
  const folders = (dir) =>
    readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name));
  for (const outer of folders(root)) {
    for (const dir of [outer, ...folders(outer)]) {
      if (existsSync(join(dir, 'bin', exe))) yield join(dir, 'bin');
    }
  }
}

const env = { ...process.env };
const pathKey = Object.keys(env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
if (javaMajor('java') < MIN_JAVA) {
  const bin = [...localJavaBins()].find((dir) => javaMajor(join(dir, exe)) >= MIN_JAVA);
  if (!bin) {
    console.error(`ต้องมี Java ${MIN_JAVA} ขึ้นไป ใน PATH หรือใน ~/.jdks`);
    process.exit(1);
  }
  env[pathKey] = bin + delimiter + env[pathKey];
}

const args = process.argv.slice(2).map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg));
const child = spawn(['firebase', ...args].join(' '), { env, stdio: 'inherit', shell: true });
child.on('exit', (code) => process.exit(code ?? 1));
