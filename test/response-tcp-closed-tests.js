const test = require('tape');
const net = require('net');
const crypto = require('crypto');
const Srf = require('drachtio-srf');
const config = require('./scripts/config');
const delay = require('./utils/delay');
const {start, stop, waitForPort} = require('./testbed');

// Run standalone with: cd test && node response-tcp-closed-tests.js
// A caller sends INVITE over TCP and resets the connection after our 183. The 200 OK
// must go out on a new connection to the Via sent-by address (RFC 3261 18.2.2), not
// be dropped because the original connection is gone.
const SENT_BY_PORT = 5097;
const SDP = 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nc=IN IP4 127.0.0.1\r\nt=0 0\r\n' +
  'm=audio 10000 RTP/AVP 0\r\na=rtpmap:0 PCMU/8000\r\n';

const branch = () => `z9hG4bK${crypto.randomBytes(6).toString('hex')}`;

function request(method, ruri, {callId, fromTag, toTag, cseq, body = ''}) {
  return [
    `${method} ${ruri} SIP/2.0`,
    `Via: SIP/2.0/TCP 127.0.0.1:${SENT_BY_PORT};branch=${branch()}`,
    'Max-Forwards: 70',
    `From: <sip:caller@127.0.0.1>;tag=${fromTag}`,
    `To: <sip:callee@127.0.0.1>${toTag ? `;tag=${toTag}` : ''}`,
    `Call-ID: ${callId}`,
    `CSeq: ${cseq} ${method}`,
    `Contact: <sip:caller@127.0.0.1:${SENT_BY_PORT};transport=tcp>`,
    ...(body ? ['Content-Type: application/sdp'] : []),
    `Content-Length: ${Buffer.byteLength(body)}`,
    '',
    body
  ].join('\r\n');
}

// collect complete SIP messages (header block + Content-Length body) from a stream
function onMessages(socket, cb) {
  let buf = '';
  socket.on('data', (d) => {
    buf += d.toString();
    for (;;) {
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) return;
      const m = /\r\nContent-Length:\s*(\d+)/i.exec(buf.slice(0, end));
      const len = m ? parseInt(m[1], 10) : 0;
      if (buf.length < end + 4 + len) return;
      cb(buf.slice(0, end + 4 + len));
      buf = buf.slice(end + 4 + len);
    }
  });
}

const header = (msg, name) => {
  const m = new RegExp(`\\r\\n${name}:\\s*(.*)`, 'i').exec(msg);
  return m ? m[1].trim() : null;
};

test('INVITE over tcp: 200 OK sent on a new connection after caller resets after 183', async(t) => {
  let srf, listener;
  const sockets = [];
  try {
    await start(null, []);
    srf = new Srf();
    srf.connect(config.drachtio.connectOpts);
    await new Promise((resolve, reject) => {
      srf.on('connect', (err) => err ? reject(err) : resolve());
      srf.on('error', reject);
    });

    srf.invite((req, res) => {
      res.send(183, {body: SDP});
      setTimeout(() => srf.createUAS(req, res, {localSdp: SDP}).catch(() => {}), 1000);
    });

    await waitForPort(SENT_BY_PORT).catch(() => {});
    const callId = `${crypto.randomBytes(8).toString('hex')}@127.0.0.1`;
    const fromTag = crypto.randomBytes(4).toString('hex');

    // the caller listens on its Via sent-by port for the new connection
    const final = new Promise((resolve, reject) => {
      listener = net.createServer((sock) => {
        sockets.push(sock);
        onMessages(sock, (msg) => {
          if (/^SIP\/2.0 200/.test(msg) && /CSeq:\s*1 INVITE/i.test(msg)) resolve({sock, msg});
        });
      });
      listener.on('error', reject);
      listener.listen(SENT_BY_PORT, '127.0.0.1');
    });

    const orig = net.connect(5090, '127.0.0.1');
    sockets.push(orig);
    const got183 = new Promise((resolve) => {
      onMessages(orig, (msg) => {
        if (/^SIP\/2.0 183/.test(msg)) resolve();
      });
    });
    orig.on('error', () => {});
    orig.write(request('INVITE', 'sip:callee@127.0.0.1:5090', {callId, fromTag, cseq: 1, body: SDP}));

    await Promise.race([got183, delay(5000).then(() => { throw new Error('no 183'); })]);
    orig.resetAndDestroy();
    t.pass('received 183, reset the original connection');

    const {sock, msg} = await Promise.race([
      final,
      delay(5000).then(() => { throw new Error('no 200 OK on a new connection'); })
    ]);
    t.pass('received 200 OK on a new connection to the Via sent-by port');

    const toTag = /;tag=([^;>\s]+)/.exec(header(msg, 'To'))[1];
    const ruri = /<([^>]+)>/.exec(header(msg, 'Contact'))[1];
    sock.write(request('ACK', ruri, {callId, fromTag, toTag, cseq: 1}));

    const byeRes = new Promise((resolve) => {
      onMessages(sock, (m) => { if (/CSeq:\s*2 BYE/i.test(m)) resolve(m); });
    });
    await delay(200);
    sock.write(request('BYE', ruri, {callId, fromTag, toTag, cseq: 2}));
    const res = await Promise.race([byeRes, delay(5000).then(() => { throw new Error('no response to BYE'); })]);
    t.ok(/^SIP\/2.0 200/.test(res), 'call completed: BYE answered 200');
  } catch (err) {
    t.fail(`failed with error ${err}`);
  } finally {
    sockets.forEach((s) => s.destroy());
    if (listener) listener.close();
    if (srf) srf.disconnect();
    await stop();
    t.end();
  }
});
