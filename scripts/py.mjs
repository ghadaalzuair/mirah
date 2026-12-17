// Runs a Python test script with whichever interpreter exists (python3 on Linux/macOS, python or py on Windows,
// where "python3" is often only the Microsoft Store stub). Usage: node scripts/py.mjs <script.py> [args…]
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
const env = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
for (const cmd of process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python']) {
  const probe = spawnSync(cmd, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'], { stdio: 'ignore' });
  if (probe.status !== 0) continue;
  const r = spawnSync(cmd, args, { stdio: 'inherit', env });
  process.exit(r.status ?? 1);
}
console.error('Python 3.10+ not found. Install it, then: pip install playwright numpy pillow && python -m playwright install chromium');
process.exit(1);
