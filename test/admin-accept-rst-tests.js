const test = require('tape');
const net = require('net');
const Srf = require('drachtio-srf');
const config = require('./scripts/config');
const delay = require('./utils/delay');
const {start, stop} = require('./testbed');

// Run standalone with: cd test && node admin-accept-rst-tests.js
// Pausing drachtio queues the reset sockets so it accepts them already dead.
// Linux only: BSD/macOS drop a reset connection from the accept queue, so the bug can't show.
const RESETS = 50;

function connectAndReset() {
  return new Promise((resolve, reject) => {
    const s = net.connect(config.drachtio.connectOpts.port, '127.0.0.1');
    s.setTimeout(2000, () => { s.destroy(); reject(new Error('connect timed out while drachtio was paused')); });
    s.once('connect', () => { s.resetAndDestroy(); resolve(); });
    s.once('error', reject);
  });
}

function connectSrf(ms) {
  const srf = new Srf();
  srf.on('error', () => {});
  srf.connect(config.drachtio.connectOpts);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      srf.disconnect();
      reject(new Error(`no connection to the admin port within ${ms}ms`));
    }, ms);
    srf.once('connect', (err) => {
      clearTimeout(timer);
      if (err) {
        srf.disconnect();
        return reject(err);
      }
      resolve(srf);
    });
  });
}

test('admin port keeps accepting after clients reset before accept', {skip: process.platform !== 'linux'}, async(t) => {
  let srf;
  try {
    const drachtio = await start(null, []);
    await delay(500);

    process.kill(drachtio.pid, 'SIGSTOP');
    try {
      for (let i = 0; i < RESETS; i++) await connectAndReset();
    } finally {
      process.kill(drachtio.pid, 'SIGCONT');
    }
    t.pass(`${RESETS} connections reset while drachtio was paused`);

    srf = await connectSrf(3000);
    t.pass('a new client connected and authenticated');
    srf.disconnect();
    srf = null;

    srf = await connectSrf(3000);
    t.pass('a second client connected and authenticated');
  } catch (err) {
    t.fail(err.message);
  } finally {
    if (srf) srf.disconnect();
    await stop();
    t.end();
  }
});
