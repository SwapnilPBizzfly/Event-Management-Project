'use strict';

const path = require('node:path');
const net = require('node:net');
require('./load-env');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const FRONTEND_PORT = 5174;
const DEFAULT_BACKEND_PORT = 8080;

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

function canListen(port, host) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    if (host) probe.listen(port, host);
    else probe.listen(port);
  });
}

async function verifyPorts({ backend = true, client = true } = {}) {
  const targets = [];
  if (backend) {
    targets.push({ label: `backend (PORT=${backendPort()})`, port: backendPort(), host: undefined });
  }
  if (client) {
    targets.push({ label: `frontend (${FRONTEND_PORT})`, port: FRONTEND_PORT, host: '127.0.0.1' });
  }

  for (const target of targets) {
    if (!(await canListen(target.port, target.host))) {
      throw new Error(
        `Port ${target.port} is already in use for ${target.label}. No development processes were started.\n`
        + 'Inspect the listener before stopping it; do not terminate unrelated processes.',
      );
    }
  }
}

module.exports = {
  PROJECT_ROOT,
  FRONTEND_PORT,
  DEFAULT_BACKEND_PORT,
  launchDirectory,
  isInsideProject,
  assertProjectDirectory,
  backendPort,
  verifyPorts,
};
