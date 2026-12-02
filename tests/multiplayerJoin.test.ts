import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { ClientGameView, ROLE_DEFINITIONS, RoleId } from '../src/shared/types.js';

const LIVE_HTTP = 'http://127.0.0.1:3000';
const LIVE_WS = 'ws://127.0.0.1:3000';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Could not acquire free port'));
        return;
      }
      const port = addr.port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

interface SimPhone {
  name: string;
  playerId: string;
  sessionToken: string;
  reconnectCode: string;
  ws: WebSocket;
  latestState: ClientGameView | null;
  waiters: Array<() => void>;
}

async function postJson<T>(
  baseHttp: string,
  endpoint: string,
  body: Record<string, unknown>,
  token?: string
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'NightfallClient',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseHttp}${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

function connectPhoneWs(
  baseWs: string,
  name: string,
  playerId: string,
  sessionToken: string,
  reconnectCode: string
): Promise<SimPhone> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${baseWs}/ws`);
    const phone: SimPhone = {
      name,
      playerId,
      sessionToken,
      reconnectCode,
      ws,
      latestState: null,
      waiters: [],
    };

    const timer = setTimeout(() => {
      reject(new Error(`WS timeout connecting ${name}`));
    }, 5000);

    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; data?: ClientGameView };
      if (msg.type === 'state' && msg.data) {
        phone.latestState = msg.data;
        const waiters = phone.waiters.splice(0);
        for (const w of waiters) w();
      }
    });

    ws.on('open', () => {
      clearTimeout(timer);
      ws.send(JSON.stringify({ type: 'auth', token: sessionToken }));
      resolve(phone);
    });
  });
}

async function waitForCondition(
  phone: SimPhone,
  predicate: (state: ClientGameView) => boolean,
  label: string,
  timeoutMs = 6000
): Promise<ClientGameView> {
  if (phone.latestState && predicate(phone.latestState)) {
    return phone.latestState;
  }
  return new Promise((resolve, reject) => {
    const deadline = setTimeout(() => {
      reject(new Error(`Timed out waiting for [${label}] on ${phone.name}`));
    }, timeoutMs);

    const check = () => {
      if (phone.latestState && predicate(phone.latestState)) {
        clearTimeout(deadline);
        resolve(phone.latestState);
      } else {
        phone.waiters.push(check);
      }
    };
    phone.waiters.push(check);
  });
}

async function verifyLivePort3000ReadOnly(): Promise<void> {
  const htmlRes = await fetch(`${LIVE_HTTP}/`);
  assert.equal(htmlRes.status, 200, 'Live port 3000 root / should return HTTP 200');

  const pubRes = await fetch(`${LIVE_HTTP}/api/room/public`);
  assert.equal(pubRes.status, 200, 'Live port 3000 /api/room/public should return HTTP 200');
  const pubData = (await pubRes.json()) as ClientGameView;
  assert.ok(typeof pubData.serverNow === 'number', 'Public view must include serverNow');

  // Verify /ws on port 3000 sends initial public snapshot
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${LIVE_WS}/ws`);
    const t = setTimeout(() => reject(new Error('Live port 3000 /ws timeout')), 5000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; data?: ClientGameView };
      if (msg.type === 'state' && msg.data) {
        clearTimeout(t);
        ws.close();
        resolve();
      }
    });
    ws.on('error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  // Verify /vite-hmr on port 3000 upgrades cleanly
  await new Promise<void>((resolve, reject) => {
    const hmr = new WebSocket(`${LIVE_WS}/vite-hmr`, 'vite-hmr');
    const t = setTimeout(() => reject(new Error('Live port 3000 /vite-hmr timeout')), 5000);
    hmr.on('open', () => {
      clearTimeout(t);
      hmr.close();
      resolve();
    });
    hmr.on('error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  console.log('PASS 0: Live dev server on port 3000 (/, /api/room/public, /ws, /vite-hmr) verified');
}

async function startIsolatedServer(
  port: number,
  testHttp: string,
  tmpDir: string
): Promise<ReturnType<typeof spawn>> {
  const tsxBin = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  const child = spawn(process.execPath, [tsxBin, 'server.ts'], {
    cwd: process.cwd(),
    detached: true,
    env: {
      ...process.env,
      PORT: String(port),
      NIGHTFALL_DATA_DIR: tmpDir,
      NODE_ENV: 'production', // avoid spawning a second Vite dev instance
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${testHttp}/api/room/public`);
      if (res.ok) return child;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  if (child.pid) {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // ignore
    }
  }
  throw new Error('Isolated test server failed to start in time');
}

async function run(): Promise<void> {
  await verifyLivePort3000ReadOnly();

  const port = await getFreePort();
  const TEST_HTTP = `http://127.0.0.1:${port}`;
  const TEST_WS = `ws://127.0.0.1:${port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightfall-mp-'));
  const serverProc = await startIsolatedServer(port, TEST_HTTP, tmpDir);
  const phones: SimPhone[] = [];

  try {
    const pubRes = await fetch(`${TEST_HTTP}/api/room/public`);
    assert.equal(pubRes.status, 200);
    const pubData = (await pubRes.json()) as ClientGameView;
    assert.equal(pubData.phase, 'INACTIVE');

    const PIN = '4829';

    // 1. Host activates Room 1
    const hostResp = await postJson<{
      sessionToken: string;
      playerId: string;
      roomCode: string;
      state: ClientGameView;
    }>(TEST_HTTP, '/api/host/activate', {
      name: 'HostAdil',
      pin: PIN,
      isModerator: false,
    });
    assert.equal(hostResp.status, 200, 'Host activate should succeed');
    assert.equal(hostResp.data.state.phase, 'LOBBY');
    assert.ok(hostResp.data.roomCode, 'Host should receive roomCode');
    assert.ok(hostResp.data.state.lowPlayerCloseAt !== null, 'Room with 1 player sets 5-min close timer');
    assert.ok(hostResp.data.state.me?.reconnectCode, 'Host should receive reconnectCode');
    const room1Code = hostResp.data.roomCode;

    // 1b. Second host activates concurrent Room 2 with the SAME PIN
    const host2Resp = await postJson<{
      sessionToken: string;
      playerId: string;
      roomCode: string;
      state: ClientGameView;
    }>(TEST_HTTP, '/api/host/activate', {
      name: 'HostLeyla',
      pin: PIN,
      isModerator: false,
    });
    assert.equal(host2Resp.status, 200, 'Second concurrent room activation must succeed');
    assert.notEqual(host2Resp.data.roomCode, room1Code, 'Rooms must get distinct roomCodes');
    assert.equal(host2Resp.data.state.activeRoomCount, 2, 'Active room count should be 2');
    const room2Code = host2Resp.data.roomCode;

    const host2Phone = await connectPhoneWs(
      TEST_WS,
      'HostLeyla',
      host2Resp.data.playerId,
      host2Resp.data.sessionToken,
      host2Resp.data.state.me!.reconnectCode!
    );
    phones.push(host2Phone);

    // Joining without roomCode when 2 rooms share the same PIN must prompt for roomCode
    const ambiguousResp = await postJson<{ error: string }>(TEST_HTTP, '/api/join', {
      name: 'Ambiguous',
      pin: PIN,
    });
    assert.equal(ambiguousResp.status, 400, 'Same-PIN multi-room join without roomCode must ask for roomCode');

    // Joining Room 2 with room2Code isolates player inside Room 2 only
    const r2Guest = await postJson<{
      sessionToken: string;
      playerId: string;
      roomCode: string;
      state: ClientGameView;
    }>(TEST_HTTP, '/api/join', {
      name: 'QonaqR2',
      pin: PIN,
      roomCode: room2Code,
    });
    assert.equal(r2Guest.status, 200);
    assert.equal(r2Guest.data.state.players.length, 2, 'Room 2 should have 2 players');

    const hostPhone = await connectPhoneWs(
      TEST_WS,
      'HostAdil',
      hostResp.data.playerId,
      hostResp.data.sessionToken,
      hostResp.data.state.me!.reconnectCode!
    );
    phones.push(hostPhone);
    await waitForCondition(
      hostPhone,
      (s) => s.me?.id === hostPhone.playerId && s.players.length === 1,
      'Host authenticated in lobby'
    );
    console.log('PASS A: Multiple concurrent rooms created, roomCode disambiguation & isolation verified');

    // 2. Wrong PIN rejected (with roomCode)
    const wrongPinResp = await postJson<{ error: string }>(TEST_HTTP, '/api/join', {
      name: 'Intruder',
      pin: '0000',
      roomCode: room1Code,
    });
    assert.equal(wrongPinResp.status, 400, 'Wrong PIN must be rejected with 400');
    console.log('PASS B: Wrong PIN rejected');

    // 3. 11 more players join Room 1 with Name + PIN + room1Code (total 12 separate mobile clients)
    const room1Phones: SimPhone[] = [hostPhone];
    for (let i = 2; i <= 12; i++) {
      const playerName = `Telefon${i}`;
      const joinResp = await postJson<{
        sessionToken: string;
        playerId: string;
        state: ClientGameView;
      }>(TEST_HTTP, '/api/join', {
        name: playerName,
        pin: PIN,
        roomCode: room1Code,
      });
      assert.equal(joinResp.status, 200, `${playerName} join should return 200`);
      assert.ok(joinResp.data.state.me?.reconnectCode, `${playerName} gets reconnectCode`);
      assert.equal(
        joinResp.data.state.hostPin,
        undefined,
        'Non-host player must NOT receive hostPin'
      );
      if (i >= 5) {
        assert.equal(
          joinResp.data.state.lowPlayerCloseAt,
          null,
          '5+ players in Room 1 clears lowPlayerCloseAt'
        );
      }

      const phone = await connectPhoneWs(
        TEST_WS,
        playerName,
        joinResp.data.playerId,
        joinResp.data.sessionToken,
        joinResp.data.state.me!.reconnectCode!
      );
      phones.push(phone);
      room1Phones.push(phone);
    }

    // 4. 13th player must be rejected (max 12)
    const extraResp = await postJson<{ error: string }>(TEST_HTTP, '/api/join', {
      name: 'Telefon13',
      pin: PIN,
      roomCode: room1Code,
    });
    assert.equal(extraResp.status, 400, '13th player must be rejected (max 12)');

    // 5. All 12 phones in Room 1 must see identical 12-player connected Lobby state in real time
    await Promise.all(
      room1Phones.map((p) =>
        waitForCondition(
          p,
          (s) =>
            s.phase === 'LOBBY' &&
            s.players.length === 12 &&
            s.players.every((pl) => pl.connected),
          '12 players connected in lobby'
        )
      )
    );
    assert.equal(
      host2Phone.latestState?.players.length,
      2,
      'Room 2 host must still see only Room 2 (2 players)'
    );
    console.log('PASS C: All 12 mobile clients joined Room 1 cleanly without leaking into Room 2');

    // 6. Host starts Room 1
    hostPhone.ws.send(JSON.stringify({ type: 'start_game', payload: {} }));

    const revealViews = await Promise.all(
      room1Phones.map((p) =>
        waitForCondition(
          p,
          (s) => s.phase === 'ROLE_REVEAL' && Boolean(s.me?.role),
          'ROLE_REVEAL with secret role'
        )
      )
    );

    // 7. Verify secret role isolation across all 12 phones
    const assignedRoles: RoleId[] = [];
    for (let i = 0; i < room1Phones.length; i++) {
      const view = revealViews[i];
      const myRole = view.me?.role;
      assert.ok(myRole, `${room1Phones[i].name} must receive its own role`);
      assignedRoles.push(myRole);

      const myTeam = ROLE_DEFINITIONS[myRole].team;
      const others = view.players.filter((pl) => pl.id !== room1Phones[i].playerId);

      if (myTeam === 'VAMPIR_MAFIYASI') {
        assert.ok(
          view.allowedChannels.includes('MAFIA'),
          'Mafia must have access to MAFIA channel'
        );
        for (const other of others) {
          if (other.isKnownMafiaTeammate) {
            assert.equal(other.revealedTeam, 'VAMPIR_MAFIYASI');
          } else {
            assert.equal(other.revealedRole, undefined, 'Mafia cannot see non-Mafia roles');
          }
        }
      } else {
        assert.ok(
          !view.allowedChannels.includes('MAFIA'),
          'Non-mafia must NOT access MAFIA channel'
        );
        for (const other of others) {
          assert.equal(
            other.revealedRole,
            undefined,
            `${room1Phones[i].name} (${myRole}) must NOT see ${other.name}'s secret role`
          );
          assert.equal(
            Boolean(other.isKnownMafiaTeammate),
            false,
            `${room1Phones[i].name} must not see Mafia teammate flag for ${other.name}`
          );
        }
      }
    }
    assert.equal(assignedRoles.length, 12);
    console.log('PASS D: All 12 phones received ONLY their own secret roles in real time');

    // 8. Verify mid-game mobile reconnect with Name + PIN + Reconnect Code + roomCode
    const targetPhone = room1Phones[4]; // Telefon5
    const originalRole = targetPhone.latestState?.me?.role;
    const originalId = targetPhone.playerId;

    targetPhone.ws.close();
    await waitForCondition(
      hostPhone,
      (s) => s.players.find((pl) => pl.id === originalId)?.connected === false,
      'Host sees Telefon5 disconnected'
    );

    const rejoinResp = await postJson<{
      sessionToken: string;
      playerId: string;
      state: ClientGameView;
    }>(TEST_HTTP, '/api/rejoin', {
      name: targetPhone.name,
      pin: PIN,
      reconnectCode: targetPhone.reconnectCode,
      roomCode: room1Code,
    });
    assert.equal(rejoinResp.status, 200, 'Rejoin with Name + PIN + ReconnectCode must succeed');
    assert.equal(rejoinResp.data.playerId, originalId, 'Must reclaim exact same playerId');
    assert.equal(rejoinResp.data.state.me?.role, originalRole, 'Must preserve exact same role');

    const reconnectedWs = await connectPhoneWs(
      TEST_WS,
      targetPhone.name,
      rejoinResp.data.playerId,
      rejoinResp.data.sessionToken,
      targetPhone.reconnectCode
    );
    phones.push(reconnectedWs);
    room1Phones[4] = reconnectedWs;

    await waitForCondition(
      hostPhone,
      (s) => s.players.find((pl) => pl.id === originalId)?.connected === true,
      'Host sees Telefon5 back online'
    );
    console.log('PASS E: Mid-game mobile session recovery (/api/rejoin) preserved role & reconnected');

    // 9. Clean up Room 1 without affecting Room 2
    hostPhone.ws.send(JSON.stringify({ type: 'close_room', payload: {} }));
    await waitForCondition(
      hostPhone,
      (s) => s.phase === 'INACTIVE' && s.players.length === 0,
      'Room 1 closed cleanly'
    );
    assert.equal(host2Phone.latestState?.phase, 'LOBBY', 'Room 2 must stay active in LOBBY');

    host2Phone.ws.send(JSON.stringify({ type: 'close_room', payload: {} }));
    await waitForCondition(
      host2Phone,
      (s) => s.phase === 'INACTIVE' && s.players.length === 0,
      'Room 2 closed cleanly'
    );
    console.log('PASS F: Both rooms closed cleanly back to INACTIVE');
    console.log('\nALL MULTI-ROOM & 12-PLAYER MOBILE MULTIPLAYER TESTS PASSED!');
  } finally {
    for (const p of phones) {
      try {
        p.ws.close();
      } catch {
        // ignore
      }
    }
    if (serverProc.pid) {
      try {
        process.kill(-serverProc.pid, 'SIGKILL');
      } catch {
        // ignore
      }
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('MULTIPLAYER TEST FAILED:', err);
  process.exit(1);
});
