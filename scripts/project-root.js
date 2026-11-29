'use strict';

const path = require('node:path');
const net = require('node:net');
const { execFileSync } = require('node:child_process');
require('./load-env');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const FRONTEND_PORT = 5174;
const DEFAULT_BACKEND_PORT = 8080;

const DEV_COMMAND_MARKERS = [
  'backend/src/server.js',
  'scripts/run.js',
  '/nodemon/',
  '/concurrently/',
  '/vite/',
  'npm-cli.js run',
  'npm run',
];

function launchDirectory() {
  return path.resolve(process.env.INIT_CWD || process.cwd());
}

function isInsideProject(directory) {
  const relative = path.relative(PROJECT_ROOT, path.resolve(directory));
  if (relative === '') return true;
  if (path.isAbsolute(relative)) return false;
  return relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

function assertProjectDirectory(directory = launchDirectory()) {
  const resolved = path.resolve(directory);
  if (!isInsideProject(resolved)) {
    throw new Error(
      `Development commands must be launched inside the Eventora project.\n`
      + `Project root: ${PROJECT_ROOT}\n`
      + `Current directory: ${resolved}`,
    );
  }
  return resolved;
}

function backendPort() {
  const value = Number(process.env.PORT);
  return Number.isInteger(value) && value > 0 && value <= 65535 ? value : DEFAULT_BACKEND_PORT;
}

function normalizeCommand(value) {
  return String(value ?? '').toLowerCase().replace(/\\/g, '/');
}

function isProjectDevCommand(commandLine) {
  const command = normalizeCommand(commandLine);
  if (!command) return false;
  const mentionsProject = command.includes(normalizeCommand(PROJECT_ROOT))
    || command.includes('scripts/run.js');
  if (!mentionsProject) return false;
  return DEV_COMMAND_MARKERS.some((marker) => command.includes(marker));
}

function parseNetstatOutput(output, port) {
  for (const line of String(output).split(/\r?\n/)) {
    const match = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i);
    if (match && Number(match[1]) === Number(port)) return Number(match[2]);
  }
  return null;
}

function canListen(port, host) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    if (host) probe.listen(port, host);
    else probe.listen(port);
  });
}

function exec(executable, args) {
  return execFileSync(executable, args, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function listenerPid(port) {
  if (process.platform === 'win32') {
    try {
      return parseNetstatOutput(exec('netstat', ['-ano', '-p', 'TCP']), port);
    } catch {
      return null;
    }
  }
  try {
    const output = exec('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']);
    const pid = Number(String(output).trim().split(/\s+/)[0]);
    return Number.isInteger(pid) ? pid : null;
  } catch {
    try {
      const output = exec('ss', ['-ltnp']);
      const line = String(output).split(/\r?\n/)
        .find((row) => row.includes(`:${port} `) || row.includes(`:${port}\t`));
      const match = line && line.match(/pid=(\d+)/);
      return match ? Number(match[1]) : null;
    } catch {
      return null;
    }
  }
}

async function commandLineForPid(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return '';
  if (process.platform === 'win32') {
    try {
      const script = `(Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}").CommandLine`;
      return String(exec('powershell', ['-NoProfile', '-NonInteractive', '-Command', script])).trim();
    } catch {
      return '';
    }
  }
  try {
    return String(exec('ps', ['-p', String(pid), '-o', 'command='])).trim();
  } catch {
    return '';
  }
}

async function describeListener(port) {
  const pid = await listenerPid(port);
  if (!pid) return null;
  const commandLine = await commandLineForPid(pid);
  return { pid, commandLine, projectOwned: isProjectDevCommand(commandLine) };
}

async function inspectPorts({ backend = true, client = true } = {}) {
  const targets = [];
  if (backend) {
    targets.push({ name: 'backend', label: `backend (PORT=${backendPort()})`, port: backendPort(), host: undefined });
  }
  if (client) {
    targets.push({ name: 'client', label: `frontend (${FRONTEND_PORT})`, port: FRONTEND_PORT, host: '127.0.0.1' });
  }

  const results = [];
  for (const target of targets) {
    const available = await canListen(target.port, target.host);
    results.push({
      ...target,
      available,
      listener: available ? null : await describeListener(target.port),
    });
  }
  return results;
}

function formatPortConflict(conflicts) {
  return conflicts.map((target) => {
    const listener = target.listener;
    const owner = listener
      ? `PID ${listener.pid}${listener.commandLine ? ` (${listener.commandLine})` : ''}`
      : 'an unidentified process';
    const hint = listener?.projectOwned
      ? 'This belongs to this project. Run `npm run dev:status` to inspect it, '
        + 'then `npm run dev:restart` to stop it and start a fresh stack.'
      : 'Inspect it before stopping anything; do not terminate unrelated processes. '
        + 'Alternatively, change PORT in .env.';
    return `Port ${target.port} is already in use for ${target.label} by ${owner}. `
      + `No development processes were started.\n${hint}`;
  }).join('\n\n');
}

async function verifyPorts({ backend = true, client = true, allowProjectOwned = false } = {}) {
  const report = await inspectPorts({ backend, client });
  const busy = report.filter((target) => !target.available);
  if (!busy.length) return report;

  const foreign = busy.filter((target) => !target.listener?.projectOwned);
  if (foreign.length || !allowProjectOwned) {
    throw new Error(formatPortConflict(foreign.length ? foreign : busy));
  }
  return report;
}

async function listProcesses() {
  if (process.platform === 'win32') {
    try {
      const script = 'Get-CimInstance Win32_Process | ForEach-Object { '
        + '"$($_.ProcessId)`t$($_.ParentProcessId)`t$($_.CommandLine)" }';
      const output = exec('powershell', ['-NoProfile', '-NonInteractive', '-Command', script]);
      return String(output).split(/\r?\n/).map((line) => {
        const [pid, ppid, ...command] = line.trim().split('\t');
        return pid && ppid
          ? { pid: Number(pid), ppid: Number(ppid), commandLine: command.join('\t') }
          : null;
      }).filter(Boolean);
    } catch {
      return [];
    }
  }
  try {
    const output = exec('ps', ['-eo', 'pid=,ppid=,command=']);
    return String(output).split(/\r?\n/).map((line) => {
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      return match
        ? { pid: Number(match[1]), ppid: Number(match[2]), commandLine: match[3] }
        : null;
    }).filter(Boolean);
  } catch {
    return [];
  }
}

function ancestorPids(processes, pid) {
  const byPid = new Map(processes.map((item) => [item.pid, item]));
  const ancestors = new Set();
  let current = byPid.get(pid);
  while (current?.ppid) {
    ancestors.add(current.ppid);
    current = byPid.get(current.ppid);
  }
  return ancestors;
}

async function findProjectProcesses() {
  const processes = await listProcesses();
  const skip = ancestorPids(processes, process.pid);
  skip.add(process.pid);
  return processes.filter((item) => !skip.has(item.pid) && isProjectDevCommand(item.commandLine));
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function stopProjectProcesses({ timeoutMs = 4000 } = {}) {
  const targets = await findProjectProcesses();
  const signal = (pid, name) => {
    try {
      process.kill(pid, name);
    } catch {
      // Already gone, or not permitted; the next scan decides.
    }
  };

  targets.forEach((item) => signal(item.pid, 'SIGTERM'));
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!(await findProjectProcesses()).length) {
      return { stopped: targets.length, remaining: [] };
    }
    await wait(200);
  }

  (await findProjectProcesses()).forEach((item) => signal(item.pid, 'SIGKILL'));
  await wait(300);
  return { stopped: targets.length, remaining: await findProjectProcesses() };
}

module.exports = {
  PROJECT_ROOT,
  FRONTEND_PORT,
  DEFAULT_BACKEND_PORT,
  launchDirectory,
  isInsideProject,
  assertProjectDirectory,
  backendPort,
  normalizeCommand,
  isProjectDevCommand,
  parseNetstatOutput,
  canListen,
  describeListener,
  inspectPorts,
  formatPortConflict,
  verifyPorts,
  listProcesses,
  findProjectProcesses,
  stopProjectProcesses,
};
