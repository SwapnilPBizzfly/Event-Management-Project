'use strict';

const {
  assertProjectDirectory,
  launchDirectory,
  verifyPorts,
} = require('./project-root');

try {
  const directory = assertProjectDirectory(launchDirectory());
  console.log(`Project directory OK: ${directory}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

verifyPorts({ backend: true, client: true })
  .then(() => console.log('Required development ports are available.'))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
