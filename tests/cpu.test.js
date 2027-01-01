const { expect } = require('chai');
const path = require('node:path');
const { fork } = require('node:child_process');

const FIXTURE = path.join(__dirname, 'fixtures', 'busy-server.js');

/** Runs the fixture and resolves with how it ended, or "running" if it is still alive after `ms`. */
function runFixture(mode, ms) {
  return new Promise((resolve) => {
    const child = fork(FIXTURE, [mode]);
    const timer = setTimeout(() => {
      child.removeAllListeners('exit');
      child.once('exit', () => resolve('running'));
      child.kill('SIGKILL');
    }, ms);
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal });
    });
  });
}

describe('CPU monitor', () => {
  it('asks for a restart when CPU stays over the threshold', async () => {
    expect(await runFixture('busy', 15000)).to.deep.equal({ code: 75, signal: null });
  });

  it('ends the process when the event loop is blocked and cannot shut down', async () => {
    const result = await runFixture('blocked', 15000);
    expect(result).to.not.equal('running');
    expect(result.code).to.not.equal(0);
    expect(result.code).to.not.equal(75);
  });

  it('leaves an idle process alone', async () => {
    expect(await runFixture('idle', 3000)).to.equal('running');
  });
});
