import { describe, expect, it } from 'vitest';
import projectRoot from './project-root.js';

const {
  PROJECT_ROOT,
  formatPortConflict,
  isProjectDevCommand,
  parseNetstatOutput,
} = projectRoot;

describe('project-root helpers', () => {
  it('recognizes project development commands on Windows and POSIX paths', () => {
    const root = PROJECT_ROOT.replace(/\\/g, '/').toLowerCase();
    expect(isProjectDevCommand(`node ${root}/backend/src/server.js`)).toBe(true);
    expect(isProjectDevCommand('node scripts/run.js dev')).toBe(true);
    expect(isProjectDevCommand('node /tmp/other-app/server.js')).toBe(false);
  });

  it('parses the listening PID from netstat output', () => {
    const output = [
      '  TCP    0.0.0.0:8080    0.0.0.0:0    LISTENING    15572',
      '  TCP    [::]:5174       [::]:0       LISTENING    15672',
    ].join('\r\n');
    expect(parseNetstatOutput(output, 8080)).toBe(15572);
    expect(parseNetstatOutput(output, 5174)).toBe(15672);
    expect(parseNetstatOutput(output, 9999)).toBeNull();
  });

  it('formats an actionable conflict message for project-owned ports', () => {
    const message = formatPortConflict([{
      label: 'backend (PORT=8080)',
      port: 8080,
      listener: { pid: 42, commandLine: 'node backend/src/server.js', projectOwned: true },
    }]);
    expect(message).toContain('PID 42');
    expect(message).toContain('npm run dev:status');
    expect(message).toContain('npm run dev:restart');
  });
});
