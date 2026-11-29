'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const {
  PROJECT_ROOT,
  FRONTEND_PORT,
  assertProjectDirectory,
  backendPort,
  inspectPorts,
  verifyPorts,
  findProjectProcesses,
  stopProjectProcesses,
} = require('./project-root');

assertProjectDirectory();
process.chdir(PROJECT_ROOT);

const NODE = process.execPath;
const command = process.argv[2];
const extraArgs = process.argv.slice(3);
const localPath = (relative) => path.join(PROJECT_ROOT, 'node_modules', relative);
const projectPath = (relative) => path.join(PROJECT_ROOT, relative);
const quote = (value) => `"${String(value)}"`;

function runningNotice(report) {
  return report
    .filter((target) => !target.available && target.listener?.projectOwned)
    .map((target) => `  ${target.label}: PID ${target.listener.pid}`)
    .join('\n');
}

function run(label, executable, args) {
  const child = spawn(executable, args, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: process.env,
  });

  let forwarding = false;
  const forward = (signal) => {
    if (forwarding) return;
    forwarding = true;
    child.kill(signal);
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
    }, 5000).unref();
  };

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => forward(signal));
  }

  child.on('error', (error) => {
    console.error(`${label} failed to start: ${error.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
  return child;
}

const viteConfig = projectPath('frontend/vite.config.js');

const commands = {
  async dev() {
    const report = await verifyPorts({ backend: true, client: true, allowProjectOwned: true });
    const needsBackend = report.find((target) => target.name === 'backend').available;
    const needsClient = report.find((target) => target.name === 'client').available;

    if (!needsBackend && !needsClient) {
      console.log('Development stack is already running. No duplicate processes were started.');
      console.log(runningNotice(report));
      console.log('Use `npm run dev:restart` to stop it and start a fresh stack.');
      return undefined;
    }

    const launcher = projectPath('scripts/run.js');
    if (!needsBackend || !needsClient) {
      const label = needsBackend ? 'server' : 'client';
      console.log(`Reusing the existing ${needsBackend ? 'client' : 'backend'}; starting only ${label}.`);
      return run(label, NODE, [launcher, label, ...extraArgs]);
    }

    const serverCommand = `${quote(NODE)} ${quote(launcher)} server`;
    const clientCommand = `${quote(NODE)} ${quote(launcher)} client`;
    return run(
      'dev',
      NODE,
      [
        localPath('concurrently/dist/bin/concurrently.js'),
        '--names', 'server,client',
        '--kill-others',
        '--kill-others-on-fail',
        serverCommand,
        clientCommand,
        ...extraArgs,
      ],
    );
  },
  async server() {
    const report = await verifyPorts({ backend: true, client: false, allowProjectOwned: true });
    const backend = report.find((target) => target.name === 'backend');
    if (!backend.available) {
      console.log(`Backend already running on port ${backend.port} (PID ${backend.listener.pid}). No duplicate process was started.`);
      return undefined;
    }
    return run('server', NODE, [
      localPath('nodemon/bin/nodemon.js'),
      '--config', projectPath('nodemon.json'),
      projectPath('backend/src/server.js'),
      ...extraArgs,
    ]);
  },
  async client() {
    const report = await verifyPorts({ backend: false, client: true, allowProjectOwned: true });
    const client = report.find((target) => target.name === 'client');
    if (!client.available) {
      console.log(`Frontend already running on port ${client.port} (PID ${client.listener.pid}). No duplicate process was started.`);
      return undefined;
    }
    return run('client', NODE, [
      localPath('vite/bin/vite.js'),
      '--config', viteConfig,
      '--host', '127.0.0.1',
      '--port', String(FRONTEND_PORT),
      '--strictPort',
      ...extraArgs,
    ]);
  },
  async build() {
    return run('build', NODE, [
      localPath('vite/bin/vite.js'),
      'build',
      '--config', viteConfig,
      ...extraArgs,
    ]);
  },
  async preview() {
    return run('preview', NODE, [
      localPath('vite/bin/vite.js'),
      'preview',
      '--config', viteConfig,
      '--host', '127.0.0.1',
      '--port', String(FRONTEND_PORT),
      '--strictPort',
      ...extraArgs,
    ]);
  },
  async start() {
    const report = await verifyPorts({ backend: true, client: false, allowProjectOwned: true });
    const backend = report.find((target) => target.name === 'backend');
    if (!backend.available) {
      console.log(`Backend already running on port ${backend.port} (PID ${backend.listener.pid}). No duplicate process was started.`);
      return undefined;
    }
    return run('start', NODE, [projectPath('backend/src/server.js'), ...extraArgs]);
  },
  async status() {
    const report = await inspectPorts({ backend: true, client: true });
    console.log('Development port status:');
    for (const target of report) {
      const state = target.available
        ? 'available'
        : `in use by PID ${target.listener?.pid ?? 'unknown'} `
          + `(${target.listener?.projectOwned ? 'this project' : 'another process'})`;
      console.log(`  ${target.label}: ${state}`);
    }
    const processes = await findProjectProcesses();
    console.log(`Project development processes: ${processes.length}`);
    for (const item of processes) console.log(`  PID ${item.pid}: ${item.commandLine}`);
    return undefined;
  },
  async stop() {
    const result = await stopProjectProcesses();
    if (result.remaining.length) {
      console.error(`Could not stop PIDs: ${result.remaining.map((item) => item.pid).join(', ')}`);
      process.exitCode = 1;
    } else {
      console.log(`Stopped ${result.stopped} project development process(es).`);
    }
    return undefined;
  },
  async restart() {
    await commands.stop();
    if (process.exitCode) return undefined;
    return commands.dev();
  },
  async test() {
    return run('test', NODE, [
      localPath('vitest/vitest.mjs'),
      'run',
      '--config', projectPath('vitest.config.mjs'),
      ...extraArgs,
    ]);
  },
  async 'prisma:generate'() {
    return commands['db:generate']();
  },
  async 'prisma:migrate'() {
    return commands['db:migrate']();
  },
  async 'db:generate'() {
    return run('db:generate', NODE, [
      localPath('prisma/build/index.js'), 'generate',
      '--schema', projectPath('backend/prisma/schema.prisma'),
      ...extraArgs,
    ]);
  },
  async 'db:migrate'() {
    return run('db:migrate', NODE, [
      localPath('prisma/build/index.js'), 'migrate', 'dev',
      '--schema', projectPath('backend/prisma/schema.prisma'),
      ...extraArgs,
    ]);
  },
  async 'db:deploy'() {
    return run('db:deploy', NODE, [
      localPath('prisma/build/index.js'), 'migrate', 'deploy',
      '--schema', projectPath('backend/prisma/schema.prisma'),
      ...extraArgs,
    ]);
  },
  async 'db:seed'() {
    return run('db:seed', NODE, [projectPath('backend/prisma/seed.js'), ...extraArgs]);
  },
  async 'db:seed:test-events'() {
    return run('db:seed:test-events', NODE, [projectPath('backend/prisma/seed-test-events.js'), ...extraArgs]);
  },
  async 'db:seed:demo-registrations'() {
    return run('db:seed:demo-registrations', NODE, [projectPath('scripts/seed-demo-registrations.js'), ...extraArgs]);
  },
};

async function main() {
  const handler = commands[command];
  if (!handler) {
    console.error(`Unknown command: ${command ?? '(none)'}`);
    console.error(`Available commands: ${Object.keys(commands).join(', ')}`);
    process.exit(1);
  }
  if (command === 'dev' || command === 'server' || command === 'start') {
    console.log(`Backend API: http://localhost:${backendPort()}`);
  }
  if (command === 'dev' || command === 'client' || command === 'preview') {
    console.log(`Frontend: http://127.0.0.1:${FRONTEND_PORT}`);
  }
  await handler();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
