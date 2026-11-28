const path = require('node:path');
const net = require('node:net');

const projectRoot = path.resolve(__dirname, '..');
const launchDirectory = path.resolve(process.env.INIT_CWD || process.cwd());

if (launchDirectory.toLowerCase() !== projectRoot.toLowerCase()) {
  console.error(`Run development commands from the project root:\n${projectRoot}`);
  console.error(`Current directory: ${launchDirectory}`);
  process.exit(1);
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

async function verifyPorts() {
  const ports = [
    { port: 8080, host: undefined },
    { port: 5174, host: '127.0.0.1' },
  ];

  for (const { port, host } of ports) {
    if (!(await canListen(port, host))) {
      console.error(`Port ${port} is already in use. No development processes were started.`);
      console.error('Inspect the listener before stopping it; do not terminate unrelated processes.');
      process.exit(1);
    }
  }
}

void verifyPorts();
