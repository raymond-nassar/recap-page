import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { connect } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { runInNewContext } from 'node:vm';

import {
  CLOUD_PREFIX, CSP, DEFAULT_PORT, HOST, PACKAGE_GENERATION, STARTUP_PREFIX, browserCommand, createStaticServer, parsePort, safePath,
} from '../server.mjs';
import { CLOUD_API_PREFIX } from '../host/cloudHost.mjs';
import { STARTUP_API_PREFIX } from '../host/startupTask.mjs';
import {
  LOCAL_SERVER_GENERATION_HEADER_NAME,
  LOCAL_SERVER_HEADER_NAME,
  LOCAL_SERVER_HEADER_VALUE,
  LOCAL_SERVER_HEALTH_PATH,
  LOCAL_SERVER_PROCESS_HEADER_NAME,
} from '../src/js/lib/localServer.js';

// The server is the install and runtime boundary and nothing started it. A Windows smoke run during
// the UX study proved it boots on one machine, which rejects a startup defect and says nothing about
// the HTTP contract or about the two launcher branches that cannot run on the machine it was
// developed on.
//
// The reason there were no tests is that importing this module used to bind port 8787 and open a
// browser. Everything below rests on that being separated: createStaticServer builds a server that
// is not listening, so each test binds an ephemeral loopback port of its own and gives it back.

const source = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const packageName = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).name;
assert.ok(packageName, 'package.json has no name, so the leak assertion would check an empty marker');

test('the actual packaged server startup suppresses its separate browser dispatch only for MRT_NO_OPEN one', () => {
  const start = source.match(/^function start\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(start);
  for (const [value, opens] of [['1', 0], [undefined, 1], ['0', 1], ['', 1]]) {
    const calls = [];
    runInNewContext(`${start}\nstart();`, {
      process: { env: { MRT_NO_OPEN: value } }, PORT: 8787, HOST: '127.0.0.1',
      createStaticServer: () => ({
        on: () => {},
        listen: (port, host, callback) => { assert.equal(port, 8787); assert.equal(host, '127.0.0.1'); callback(); },
      }),
      openBrowser: (url) => calls.push(url),
      console: { log: () => {} },
    });
    assert.equal(calls.length, opens);
    if (opens) assert.equal(calls[0], 'http://127.0.0.1:8787/');
  }
});

// Binds 127.0.0.1:0, so the operating system picks a free port and nothing collides with a tracker
// the developer already has running on 8787. Always closed, including when the body throws.
//
// closeAllConnections is not tidiness. server.close() waits for open connections to end and leaves
// idle keep-alive ones alone, so without it a pooled socket keeps the callback from ever firing and
// the run hangs with no failing test to point at. That happened here before agent:false below.
async function withServer(body, requestHandler) {
  const server = createStaticServer(requestHandler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, resolve);
  });
  try {
    return await body(server.address().port, server);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

// agent: false gives every request its own connection. Node's global agent keeps connections alive
// and pools them by host and port, and these servers hand their port back to the operating system
// as soon as they close, so a later server can be handed the same one and be sent a request down a
// socket belonging to the server before it.
function fetchPath(port, path, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: HOST, port, path, method, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    // A reply the client can never finish reading is a defect, and without this it is one that
    // hangs the whole run with nothing named. A 304 carrying a content-length does exactly that.
    req.setTimeout(5000, () => req.destroy(new Error(`no complete reply for ${method} ${path}`)));
    req.on('error', reject);
    req.end();
  });
}

function assertSecurityHeaders(res, context) {
  assert.equal(res.headers['content-security-policy'], CSP, `${context}: content security policy`);
  assert.equal(res.headers['x-content-type-options'], 'nosniff', `${context}: content type options`);
  assert.equal(res.headers['referrer-policy'], 'no-referrer', `${context}: referrer policy`);
  assert.equal(res.headers['x-frame-options'], 'DENY', `${context}: frame options`);
}

// The Node client normalises and validates what it will put on the request line, so a target it
// refuses to send can only be produced by writing the bytes. A page in a browser cannot send this
// either, but a local script can, and the guard exists for exactly that.
function rawRequest(port, requestLine) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, HOST, () => {
      socket.write(`${requestLine} HTTP/1.1\r\nHost: ${HOST}:${port}\r\nConnection: close\r\n\r\n`);
    });
    socket.setTimeout(5000, () => socket.destroy());
    const chunks = [];
    socket.on('data', (c) => chunks.push(c));
    socket.on('error', reject);
    socket.on('close', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      resolve({ status: Number(/^HTTP\/1\.1 (\d+)/.exec(text)?.[1] ?? 0), text });
    });
  });
}

test('importing the server does not bind a port or open a browser', () => {
  // Everything else in this file depends on it, and the dependency is a single line rather than a
  // property of the module, so it is asserted rather than assumed. Without the guard, `node --test`
  // would take 8787 from whatever is already using it and launch a browser tab per run.
  assert.match(
    source,
    /if \(process\.argv\[1\] && resolve\(process\.argv\[1\]\) === fileURLToPath\(import\.meta\.url\)\) start\(\);/,
    'server.mjs must only start itself when it is the program',
  );
  assert.equal(/^server\.listen\(/m.test(source), false, 'a listen at module scope would run on import');
});

// ---------------------------------------------------------------- the port

test('the port falls back to the pinned default when nothing sets it', () => {
  assert.equal(DEFAULT_PORT, 8787);
  for (const raw of [undefined, null, '', '   ']) {
    assert.equal(parsePort(raw), DEFAULT_PORT, `${JSON.stringify(raw)} should mean "unset"`);
  }
  assert.equal(parsePort('8788'), 8788);
  assert.equal(parsePort(' 8788 '), 8788, 'a value pasted with spaces is still the number it looks like');
});

// The error path this replaced was a stack trace. `Number('abc')` is NaN, node:net refuses it with
// ERR_SOCKET_BAD_PORT, and it was thrown from module scope where nothing was catching it, so a typo
// in the very advice the busy-port message prints looked like the app was broken.
test('a value that is not a port is refused rather than reaching node:net', () => {
  for (const raw of ['abc', '0', '-1', '65536', '80.5', '8787abc', 'Infinity', '1e3', '0x2263', '+8788', ' 87 88 ']) {
    assert.equal(parsePort(raw), null, `${raw} must not be accepted as a port`);
  }
  // Zero is the one that looks valid. It means "any free port" to the operating system, which is
  // the opposite of what this server is for: a moving origin is a moving storage bucket.
  assert.equal(parsePort(0), null);
  // 0x2263 is 8803 and 1e3 is 1000 to Number(), so a value nobody would call a port used to become
  // one. What the user typed and what the address bar shows have to be the same string.
  assert.equal(parsePort('0x2263'), null);
});

// ---------------------------------------------------------------- the launcher

// Two of these three branches cannot run on the machine this was developed on, so as a conditional
// inside spawn they were never read by anything. As data they are checked everywhere the tests run.
test('the launcher picks a command per platform', () => {
  assert.deepEqual(browserCommand('win32', 'http://127.0.0.1:8787/'), {
    command: 'cmd',
    args: ['/c', 'start', '', 'http://127.0.0.1:8787/'],
  });
  assert.deepEqual(browserCommand('darwin', 'http://127.0.0.1:8787/'), {
    command: 'open',
    args: ['http://127.0.0.1:8787/'],
  });
  assert.deepEqual(browserCommand('linux', 'http://127.0.0.1:8787/'), {
    command: 'xdg-open',
    args: ['http://127.0.0.1:8787/'],
  });
});

// The empty string is the whole reason the Windows branch is three arguments rather than two, and
// it looks exactly like a mistake to anyone tidying it up.
test('the Windows command keeps the empty title argument that stops start eating the URL', () => {
  const { args } = browserCommand('win32', 'http://127.0.0.1:8787/');
  assert.equal(args[1], 'start');
  assert.equal(args[2], '', 'start reads its first quoted argument as a window title');
  assert.equal(args[3], 'http://127.0.0.1:8787/');
});

// A platform nobody listed still gets a launcher rather than nothing. freebsd and openbsd ship the
// freedesktop tool, and on a platform that does not, spawn fails and openBrowser swallows it, which
// is the same outcome as having no branch at all but one line shorter.
test('an unlisted platform falls back to the freedesktop launcher', () => {
  for (const platform of ['freebsd', 'openbsd', 'sunos', 'android']) {
    assert.equal(browserCommand(platform, 'http://x/').command, 'xdg-open', platform);
  }
});

// ---------------------------------------------------------------- the HTTP contract

test('a GET of the root serves index.html with the security headers', async () => {
  await withServer(async (port) => {
    const res = await fetchPath(port, '/');
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'text/html; charset=utf-8');
    assert.equal(res.headers['cache-control'], 'no-cache');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    // Compared against the exported value rather than a copy, so the two cannot drift.
    assert.equal(res.headers['content-security-policy'], CSP);
    assert.match(res.body.toString('utf8'), /<title>/);
  });
});

test('the served policy is the one the app is built against', async () => {
  await withServer(async (port) => {
    const sent = (await fetchPath(port, '/')).headers['content-security-policy'];
    // The directives that carry the two decisions this project has measured. script-src is what
    // makes a hostile metadata field inert, and img-src is the cover host pin.
    assert.match(sent, /(^|; )script-src 'self'(;|$)/);
    assert.match(sent, /(^|; )img-src 'self' https:\/\/i\.annihil\.us https:\/\/images\.penguinrandomhouse\.com https:\/\/comicvine\.gamespot\.com\/a\/uploads\/ data:(;|$)/);
    assert.match(sent, /(^|; )frame-ancestors 'none'(;|$)/);
  });
});

// What this pins is that a HEAD is answered like the GET it stands in for. It does not pin the line
// in the handler that skips the body: node:http suppresses a HEAD body by itself, measured, so that
// line is deliberately not what makes this pass and a mutation removing it survives.
test('a HEAD gets the headers and no body', async () => {
  await withServer(async (port) => {
    const head = await fetchPath(port, '/', { method: 'HEAD' });
    const get = await fetchPath(port, '/');
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.ok(get.body.length > 0);
    assert.equal(head.headers['content-security-policy'], get.headers['content-security-policy']);
    assert.equal(head.headers.etag, get.headers.etag);
  });
});

test('anything other than GET or HEAD is refused and says what is allowed', async () => {
  await withServer(async (port) => {
    for (const path of ['/', LOCAL_SERVER_HEALTH_PATH]) {
      for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
        const res = await fetchPath(port, path, { method });
        assert.equal(res.status, 405, `${method} ${path}`);
        assert.equal(res.headers['content-type'], 'text/plain; charset=utf-8', `${method} ${path}`);
        assert.equal(res.headers.allow, 'GET, HEAD', `${method} ${path}`);
      }
    }
  });
});

// A server started on its own, as a release starts one, in a child process whose module resolution is
// watched and whose log is kept, so a test can see what the server loads and what it says (stage 2
// review, S1a findings 1 and 5). Node's off-thread module hooks run on every version this repository
// supports, and the child listens only on a port the system picks.
const SERVER_CHILD = [
  "import { register } from 'node:module';",
  "import { MessageChannel } from 'node:worker_threads';",
  'const { port1, port2 } = new MessageChannel();',
  'const resolved = [];',
  "port1.on('message', (url) => resolved.push(url));",
  "register(new URL('./hooks.mjs', import.meta.url), { data: { port: port2 }, transferList: [port2] });",
  'const logs = [];',
  "console.error = (...parts) => { logs.push(parts.join(' ')); };",
  'const { createStaticServer, CLOUD_PREFIX } = await import(process.argv[2]);',
  'const server = createStaticServer();',
  "await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });",
  'const statuses = [];',
  'for (const method of JSON.parse(process.argv[3])) {',
  "  const res = await fetch('http://127.0.0.1:' + server.address().port + (process.argv[4] ?? CLOUD_PREFIX + 'status'), { method });",
  '  await res.arrayBuffer();',
  '  statuses.push(res.status);',
  '}',
  'server.closeAllConnections();',
  'await new Promise((resolve) => { server.close(resolve); });',
  // What the hooks thread posted as each import resolved arrives on this thread's port a moment later.
  'await new Promise((resolve) => { setTimeout(resolve, 250); });',
  'port1.close();',
  "process.stdout.write(JSON.stringify({ statuses, logs, host: resolved.filter((url) => url.includes('/host/')) }));",
].join('\n');
const RESOLVE_HOOKS = [
  'let port;',
  'export function initialize(data) { port = data.port; }',
  'export async function resolve(specifier, context, nextResolve) {',
  '  const result = await nextResolve(specifier, context);',
  '  port.postMessage(result.url);',
  '  return result;',
  '}',
].join('\n');

function serverChild(methods, configuration, path) {
  const directory = mkdtempSync(join(tmpdir(), 'recap-server-child-'));
  try {
    writeFileSync(join(directory, 'child.mjs'), SERVER_CHILD);
    writeFileSync(join(directory, 'hooks.mjs'), RESOLVE_HOOKS);
    const env = { ...process.env };
    delete env.MRT_CLOUD_CLIENT_CONFIG;
    delete env.NODE_TEST_CONTEXT;
    if (configuration) env.MRT_CLOUD_CLIENT_CONFIG = configuration;
    const child = spawnSync(process.execPath, [join(directory, 'child.mjs'), new URL('../server.mjs', import.meta.url).href, JSON.stringify(methods), ...(path ? [path] : [])], {
      env, encoding: 'utf8', timeout: 60_000, windowsHide: true,
    });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Cloud backup's control API is the one prefix that answers other methods (#810, P02-T01 section 3.6).
// Without a client configuration, which is every build until cloud backup is turned on, it answers 404
// to every method, as an unknown path does, and every other path keeps its contract. Runs before the
// case below that loads the host, which the server then keeps for the life of the process.
test('without a client configuration the cloud prefix answers 404 to every method', async () => {
  assert.equal(CLOUD_PREFIX, CLOUD_API_PREFIX, 'the server routes the prefix the host answers');
  const saved = process.env.MRT_CLOUD_CLIENT_CONFIG;
  delete process.env.MRT_CLOUD_CLIENT_CONFIG;
  try {
    await withServer(async (port) => {
      for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) {
        const res = await fetchPath(port, `${CLOUD_PREFIX}status`, { method });
        assert.equal(res.status, 404, method);
        assertSecurityHeaders(res, `${method} cloud prefix`);
      }
      assert.equal((await fetchPath(port, '/', { method: 'POST' })).status, 405, 'every other path is unchanged');
    });
  } finally {
    if (saved === undefined) delete process.env.MRT_CLOUD_CLIENT_CONFIG;
    else process.env.MRT_CLOUD_CLIENT_CONFIG = saved;
  }
  // And a server started on its own resolves nothing of the host for any method, and says nothing.
  const methods = ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'];
  assert.deepEqual(serverChild(methods, null), { statuses: methods.map(() => 404), logs: [], host: [] });
});

test('with a client configuration the host answers the cloud prefix, one of another shape loads nothing, and one the host refuses is said once', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'recap-cloud-client-'));
  const saved = process.env.MRT_CLOUD_CLIENT_CONFIG;
  try {
    const other = join(directory, 'other.json');
    writeFileSync(other, JSON.stringify({ format: 'something-else' }));
    process.env.MRT_CLOUD_CLIENT_CONFIG = other;
    await withServer(async (port) => {
      assert.equal((await fetchPath(port, `${CLOUD_PREFIX}status`, { method: 'POST' })).status, 404);
    });
    assert.deepEqual(serverChild(['POST'], other), { statuses: [404], logs: [], host: [] }, 'nothing of the host is resolved for it');
    // A file carrying only the format tag loads the host, which checks the whole file and refuses it. The
    // refusal is kept for the life of the process, so it is said once however often the page asks.
    const tagged = join(directory, 'tagged.json');
    writeFileSync(tagged, JSON.stringify({ format: 'recap-page-cloud-client' }));
    const refused = serverChild(['POST', 'POST', 'POST'], tagged);
    assert.deepEqual(refused.statuses, [404, 404, 404]);
    assert.deepEqual(refused.logs, ['Cloud backup is unavailable: The cloud client configuration is not one this version understands.']);
    assert.ok(refused.host.some((url) => url.endsWith('/host/cloudHost.mjs')), 'the watch sees the host load when it does');
    const client = join(directory, 'cloud-client.json');
    writeFileSync(client, JSON.stringify({
      format: 'recap-page-cloud-client', version: 1, providers: { onedrive: { clientId: 'test-client.recap-page', authority: 'consumers' } },
    }));
    process.env.MRT_CLOUD_CLIENT_CONFIG = client;
    await withServer(async (port) => {
      const res = await fetchPath(port, `${CLOUD_PREFIX}status`, { method: 'POST', headers: { 'content-type': 'application/json' } });
      assert.equal(res.status, 403, 'the host answered, and refused a request that is not the served page\'s');
      assert.equal(JSON.parse(res.body.toString('utf8')).error.code, 'origin');
      assert.equal((await fetchPath(port, '/', { method: 'POST' })).status, 405, 'every other path is unchanged');
    });
  } finally {
    if (saved === undefined) delete process.env.MRT_CLOUD_CLIENT_CONFIG;
    else process.env.MRT_CLOUD_CLIENT_CONFIG = saved;
    rmSync(directory, { recursive: true, force: true });
  }
});

// A packaged build carries src/build-info.json, which no checkout has. It reads only the configuration
// its packager put beside the server, so nothing in a reader's environment can point a release at another
// client; a checkout reads only the path it is given. Which it is, is decided once at startup, and only
// the file's absence means a checkout (stage 2 review, S1a finding 2).
test('a packaged build reads only the configuration beside its server, and a checkout only the path it is given', async () => {
  const decide = source.match(/^async function packagedBuild\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(decide);
  const packagedWhen = (failure) => runInNewContext(`${decide.replaceAll('import.meta.url', "'file:///app/server.mjs'")}\npackagedBuild();`, {
    URL, fileURLToPath: (url) => String(url),
    stat: async (path) => {
      assert.equal(path, 'file:///app/src/build-info.json');
      if (failure) throw Object.assign(new Error(failure), { code: failure });
      return {};
    },
  });
  assert.equal(await packagedWhen(null), true, 'a build carrying build-info.json is packaged');
  assert.equal(await packagedWhen('ENOENT'), false, 'only its absence means a checkout');
  for (const code of ['EPERM', 'EACCES', 'EBUSY', 'EMFILE']) assert.equal(await packagedWhen(code), true, `${code} is never taken for a checkout`);
  const body = source.match(/^async function cloudClientText\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(body);
  const run = async ({ packaged, env, content = JSON.stringify({ format: 'recap-page-cloud-client' }), kind = 'file' }) => {
    const read = [];
    const text = await runInNewContext(`${body.replaceAll('import.meta.url', "'file:///app/server.mjs'")}\ncloudClientText();`, {
      process: { env }, URL, PACKAGED: packaged,
      fileURLToPath: (url) => String(url),
      stat: async () => ({ isFile: () => kind === 'file', size: Buffer.byteLength(content) }),
      readFile: async (path) => {
        read.push(path);
        return content;
      },
    });
    return { text, read };
  };
  const elsewhere = { MRT_CLOUD_CLIENT_CONFIG: 'C:/elsewhere/client.json' };
  assert.deepEqual((await run({ packaged: true, env: elsewhere })).read, ['file:///app/cloud-client.json'], 'the environment is ignored');
  assert.deepEqual((await run({ packaged: false, env: elsewhere })).read, ['C:/elsewhere/client.json']);
  const none = await run({ packaged: false, env: {} });
  assert.deepEqual([none.text, none.read], [null, []], 'a checkout told nothing reads nothing');
  for (const content of ['{"format":"something-else"}', 'not json']) {
    assert.equal((await run({ packaged: false, env: elsewhere, content })).text, null, 'nothing else is taken for a configuration, so the host never loads for it');
  }
  // Measured before it is read, so a large file costs one stat rather than a read (stage 2 review, S1a
  // finding 1), and anything but a file, which has no size worth trusting, is never opened.
  const large = await run({ packaged: false, env: elsewhere, content: `{"format":"recap-page-cloud-client","pad":"${'x'.repeat(4096)}"}` });
  assert.deepEqual([large.text, large.read], [null, []], 'a file over 4096 bytes is refused by its size alone');
  const folder = await run({ packaged: false, env: elsewhere, kind: 'directory' });
  assert.deepEqual([folder.text, folder.read], [null, []]);
});

// Starting at sign-in belongs to the Microsoft Store package alone (#1412, decision 13). Every other build
// answers its prefix 404 to every method, as an unknown path does, and loads none of its host.
test('outside the Store package the startup prefix answers 404 to every method and loads nothing', async () => {
  assert.equal(STARTUP_PREFIX, STARTUP_API_PREFIX, 'the server routes the prefix the host answers');
  await withServer(async (port) => {
    for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) {
      const res = await fetchPath(port, `${STARTUP_PREFIX}state`, { method });
      assert.equal(res.status, 404, method);
      assertSecurityHeaders(res, `${method} startup prefix`);
    }
  });
  const methods = ['GET', 'POST', 'PUT'];
  for (const operation of ['state', 'enable']) {
    assert.deepEqual(serverChild(methods, null, `${STARTUP_PREFIX}${operation}`), { statuses: methods.map(() => 404), logs: [], host: [] });
  }
});

test('only a packaged Windows build with an MSIX generation and its own launcher loads the startup host', async () => {
  const body = source.match(/^async function startupHandler\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(body);
  const run = async ({ platform = 'win32', packaged = true, generation = 'a'.repeat(32), launcher = 'file' } = {}) => {
    const made = [];
    const looked = [];
    const loaded = [];
    const host = await runInNewContext(`let startupHost = null;\n${body.replace("import('./host/startupTask.mjs')", "load('./host/startupTask.mjs')")}\nstartupHandler();`, {
      process: { platform }, PACKAGED: packaged, PACKAGE_GENERATION: generation, STARTUP_LAUNCHER: 'C:/app/RecapPageLauncher.exe',
      console,
      stat: async (path) => {
        looked.push(path);
        if (launcher === 'missing') throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return { isFile: () => launcher === 'file' };
      },
      load: async (specifier) => {
        loaded.push(specifier);
        return { createStartupHost: (options) => (made.push(options), { handle() {} }) };
      },
    });
    return { host, made, looked, loaded };
  };
  assert.ok(body.includes("import('./host/startupTask.mjs')"), 'the host is loaded by its literal path');
  const store = await run();
  assert.ok(store.host, 'the Store package answers');
  assert.deepEqual(store.loaded, ['./host/startupTask.mjs']);
  assert.deepEqual(JSON.parse(JSON.stringify(store.made)), [{ launcher: 'C:/app/RecapPageLauncher.exe' }], 'with the launcher beside the server and nothing else');
  for (const [label, options] of [
    ['a checkout', { packaged: false }],
    ['the portable download', { generation: 'development' }],
    ['another platform', { platform: 'linux' }],
    ['a package without its launcher', { launcher: 'missing' }],
    ['a launcher that is not a file', { launcher: 'directory' }],
  ]) {
    const other = await run(options);
    assert.deepEqual([other.host, other.made, other.loaded], [null, [], []], label);
  }
});

test('the local health response is identifiable and cannot be cached by the worker', async () => {
  await withServer(async (port) => {
    for (const method of ['GET', 'HEAD']) {
      const res = await fetchPath(port, LOCAL_SERVER_HEALTH_PATH, { method });
      assert.equal(res.status, 204, method);
      assert.equal(res.headers['cache-control'], 'no-store', method);
      assert.equal(
        res.headers[LOCAL_SERVER_HEADER_NAME.toLowerCase()],
        LOCAL_SERVER_HEADER_VALUE,
        method,
      );
      assert.equal(
        res.headers[LOCAL_SERVER_GENERATION_HEADER_NAME.toLowerCase()],
        PACKAGE_GENERATION,
        method,
      );
      assert.equal(
        res.headers[LOCAL_SERVER_PROCESS_HEADER_NAME.toLowerCase()],
        String(process.pid),
        method,
      );
      assert.equal(res.body.length, 0, method);
    }
  });
});

test('every application response carries the security headers', async () => {
  await withServer(async (port) => {
    const initial = await fetchPath(port, '/index.html');
    const cases = [
      ['200', initial],
      ['204', await fetchPath(port, LOCAL_SERVER_HEALTH_PATH)],
      ['304', await fetchPath(port, '/index.html', { headers: { 'if-none-match': initial.headers.etag } })],
      ['403', await fetchPath(port, '/%')],
      ['404', await fetchPath(port, '/does-not-exist.html')],
      ['405', await fetchPath(port, '/', { method: 'POST' })],
    ];
    for (const [status, res] of cases) {
      assert.equal(res.status, Number(status), status);
      assertSecurityHeaders(res, status);
    }
    assert.equal(cases[3][1].headers['content-type'], 'text/plain; charset=utf-8');
    assert.equal(cases[4][1].headers['content-type'], 'text/plain; charset=utf-8');
    assert.equal(cases[5][1].headers['content-type'], 'text/plain; charset=utf-8');
    assert.equal(cases[5][1].headers.allow, 'GET, HEAD');
  });

  const errors = [];
  const originalError = console.error;
  console.error = (message) => errors.push(message);
  try {
    await withServer(async (port) => {
      for (let requestNumber = 1; requestNumber <= 2; requestNumber += 1) {
        const res = await fetchPath(port, '/');
        assert.equal(res.status, 500, `request ${requestNumber}`);
        assertSecurityHeaders(res, `500 request ${requestNumber}`);
        assert.equal(res.headers['content-type'], 'text/plain; charset=utf-8');
        assert.equal(res.body.toString('utf8'), 'Internal error');
      }
    }, async () => {
      throw new Error('planned test failure');
    });
  } finally {
    console.error = originalError;
  }
  assert.equal(errors.length, 2);
  assert.ok(errors.every((message) => message.endsWith(': planned test failure')));
});

// ---------------------------------------------------------------- revalidation

test('an unchanged file answers a conditional request with 304 and no body', async () => {
  await withServer(async (port) => {
    const first = await fetchPath(port, '/index.html');
    assert.ok(first.headers.etag, 'a validator must be sent, or the browser can only re-fetch');
    const second = await fetchPath(port, '/index.html', { headers: { 'if-none-match': first.headers.etag } });
    assert.equal(second.status, 304);
    assert.equal(second.body.length, 0);
    assert.equal(second.headers['content-security-policy'], CSP, 'a 304 still carries the policy');
  });
});

test('a stale validator gets the file rather than a 304', async () => {
  await withServer(async (port) => {
    const res = await fetchPath(port, '/index.html', { headers: { 'if-none-match': '"0-0"' } });
    assert.equal(res.status, 200);
    assert.ok(res.body.length > 0);
  });
});

// The tag is built from size and modification time, so two different files must not share one. This
// is what stops a 304 from answering for the wrong file after an edit that keeps the length.
test('two different files do not share a validator', async () => {
  await withServer(async (port) => {
    const a = await fetchPath(port, '/index.html');
    const b = await fetchPath(port, '/styles.css');
    assert.equal(b.status, 200);
    assert.notEqual(a.headers.etag, b.headers.etag);
  });
});

// ---------------------------------------------------------------- types

test('each served extension gets the type the browser needs', async () => {
  await withServer(async (port) => {
    const cases = [
      ['/index.html', 'text/html; charset=utf-8'],
      ['/styles.css', 'text/css; charset=utf-8'],
      ['/js/main.js', 'text/javascript; charset=utf-8'],
      ['/data/catalog.json', 'application/json; charset=utf-8'],
    ];
    for (const [path, type] of cases) {
      const res = await fetchPath(port, path);
      assert.equal(res.status, 200, path);
      // A module served as anything but a JavaScript type is refused by the browser outright, and
      // a stylesheet served as text/plain is ignored under nosniff, so these are load-bearing.
      assert.equal(res.headers['content-type'], type, path);
    }
  });
});

test('an unknown extension is served as bytes rather than guessed at', async () => {
  await withServer(async (port) => {
    // package.json is not under src/, so this asks for something that cannot exist and reads the
    // 404 instead. The fallback itself is asserted from the table, which is where it is decided.
    assert.equal((await fetchPath(port, '/nothing.xyz')).status, 404);
    assert.match(source, /TYPES\[extname\(file\)\.toLowerCase\(\)\] \?\? 'application\/octet-stream'/);
  });
});

// ---------------------------------------------------------------- paths

test('a file that is not there is a 404, not a crash', async () => {
  await withServer(async (port) => {
    assert.equal((await fetchPath(port, '/does-not-exist.html')).status, 404);
    assert.equal((await fetchPath(port, '/js/does-not-exist.js')).status, 404);
  });
});

test('a directory with no index is a 404', async () => {
  await withServer(async (port) => {
    assert.equal((await fetchPath(port, '/js/')).status, 404);
    assert.equal((await fetchPath(port, '/data/')).status, 404);
  });
});

// normalize() clamps an absolute path at its own root, so the obvious traversal never leaves src/:
// "/../package.json" normalises to "/package.json" before the root check ever sees it, and answers
// 404 because src/package.json does not exist. That, and not the root check, is what actually stops
// traversal over HTTP, which is worth knowing before anyone simplifies either one away.
test('the obvious traversal is clamped before it is checked', () => {
  const clamped = safePath('/../package.json');
  assert.ok(clamped, 'normalize should have flattened this to a path inside the root');
  assert.match(clamped, /src[\\/]package\.json$/);
  assert.equal(safePath('/%2e%2e/%2e%2e/package.json'), clamped, 'encoding the dots changes nothing');
});

// The root check answers the shape normalize cannot clamp: a relative path, which has no root to be
// held at. Measured rather than assumed, Node's own parser answers 400 to a request line carrying
// one (see below), so today this is defence in depth rather than the live protection. It is asserted
// here at the function it lives in, because that is where it can be reached.
test('a path with no root to clamp against is refused', () => {
  for (const target of ['../package.json', '../../package.json', '..%2fpackage.json', '../']) {
    assert.equal(safePath(target), null, target);
  }
});

// A backslash is a separator on Windows and an ordinary character in a filename on everything else,
// so the two relative inputs below have two correct answers each: on Windows they are traversals and
// are refused, and on Linux they name files inside src/ that do not exist and are 404s. The third,
// with a leading slash, does not diverge, because normalize clamps an absolute path at its own root
// on both. Asserting a status literally would make this suite pass on one operating system and fail
// on the other, and asserting only the local answer would hide that. What every answer has in common
// is the property that matters, so that is what is asserted.
test('a separator that only some systems recognise still cannot reach outside', () => {
  const root = safePath('/');
  const srcDir = root.slice(0, root.lastIndexOf(sep));
  for (const target of ['..\\package.json', '..\\..\\package.json', '/..\\package.json']) {
    const resolved = safePath(target);
    if (resolved === null) continue;
    assert.ok(resolved.startsWith(srcDir + sep), `${target} resolved to ${resolved}`);
  }
});

// The claim that matters is not which of the two refuses a given shape, it is that no shape gets a
// file from outside src/. package.json is one directory above the root and is the file a traversal
// would be aiming at. The status assertion is a range rather than a value on purpose, and
// //../package.json is why: path.win32.normalize reads a leading // as a UNC root and refuses it, so
// Windows answers 403 where Linux answers 404. Both are refusals, which is the claim; only the
// choice of refusal moves.
test('no traversal shape serves a file from outside the served directory', async () => {
  await withServer(async (port) => {
    const targets = [
      '/../package.json',
      '/../../package.json',
      '/%2e%2e/package.json',
      '/%2e%2e%2fpackage.json',
      '/..%2f..%2fpackage.json',
      '/./../package.json',
      '/js/../../package.json',
      '/..\\package.json',
      '//../package.json',
    ];
    for (const target of targets) {
      const res = await rawRequest(port, `GET ${target}`);
      assert.ok([403, 404].includes(res.status), `${target} answered ${res.status}`);
      assert.equal(res.text.includes(`"name": "${packageName}"`), false, `${target} leaked package.json`);
    }
  });
});

// Written down because it is the reason the test above goes through raw sockets and still cannot
// reach the root check. If a future Node relaxes this, that check stops being a formality, so a
// change here is a signal rather than a nuisance.
test('a request line with a relative target is refused by the HTTP parser itself', async () => {
  await withServer(async (port) => {
    assert.equal((await rawRequest(port, 'GET ../package.json')).status, 400);
  });
});

test('a malformed escape is refused rather than taking the process down', async () => {
  await withServer(async (port) => {
    // decodeURIComponent throws URIError on each of these. Before the try inside safePath, that
    // threw out of the handler, and a page in any tab could have ended the session with one fetch.
    for (const target of ['/%', '/a%2', '/%zz', '/%e0%a4%a']) {
      assert.equal((await rawRequest(port, `GET ${target}`)).status, 403, target);
    }
    // The process is the thing under test here, so the server has to still answer afterwards.
    assert.equal((await fetchPath(port, '/')).status, 200, 'the server must survive a malformed path');
  });
});

test('a null byte in the path is refused rather than reaching the filesystem', async () => {
  await withServer(async (port) => {
    const res = await rawRequest(port, 'GET /index.html%00.txt');
    assert.ok([403, 404].includes(res.status), `expected a refusal, got ${res.status}`);
    assert.equal((await fetchPath(port, '/')).status, 200);
  });
});

test('a query string and a fragment are stripped before the file is looked up', async () => {
  await withServer(async (port) => {
    assert.equal((await fetchPath(port, '/index.html?v=2')).status, 200);
    assert.equal((await rawRequest(port, 'GET /index.html#top')).status, 200);
  });
});

// ---------------------------------------------------------------- shutdown

test('closing the server gives the port back', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, HOST, resolve));
  const { port } = server.address();
  let again = null;
  // Every other test here borrows withServer's finally. This one owns two listeners and cannot,
  // so it carries its own: without it an assertion failure below leaks a listening handle into a
  // run that is already red, and a leaked listener is a second, misleading failure on top of the
  // real one.
  try {
    assert.equal((await fetchPath(port, '/')).status, 200);

    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));

    // Refused rather than hanging: nothing is listening, so the connection is reset at once.
    await assert.rejects(() => fetchPath(port, '/'), (err) => ['ECONNREFUSED', 'ECONNRESET'].includes(err.code));

    // And the port really is free, which is what a developer restarting `npm start` depends on.
    again = createStaticServer();
    await new Promise((resolve, reject) => {
      again.once('error', reject);
      again.listen(port, HOST, resolve);
    });
    assert.equal((await fetchPath(port, '/')).status, 200);
  } finally {
    for (const s of [server, again]) {
      if (!s?.listening) continue;
      s.closeAllConnections();
      await new Promise((resolve) => s.close(resolve));
    }
  }
});
