/* ============================================================================
   A port the operating system says is free.

   Every suite used to pick a port from a small range of its own, and two suites
   picking the same number - or a server left over from an earlier run still
   holding it - made a suite fail for a reason that had nothing to do with what
   it was testing. The regression total could not be trusted because of it.

   Asking the system for port 0 and reading back what it gave is the only way to
   know a port is free at the moment you ask. There is a small race between
   closing and binding again; it is worth it against a fixed range.
   ============================================================================ */
'use strict';

const net = require('net');

module.exports = function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
};
