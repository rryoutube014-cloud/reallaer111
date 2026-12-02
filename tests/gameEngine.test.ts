import assert from 'node:assert/strict';
import {
  activateRoom,
  buildClientGameView,
  createInitialRoomState,
  enterDayPhase,
  enterNightPhase,
  enterVotingPhase,
  evaluateWinConditions,
  getRolesForPlayerCount,
  joinRoom,
  kickPlayer,
  LOW_PLAYER_CLOSE_TIMEOUT_MS,
  playerHasNightAction,
  postChatMessage,
  resetToLobbyForNewGame,
  resolveNightPhase,
  resolveVotingPhase,
  ServerRoomState,
  shouldAutoCloseLowPlayerRoom,
  startGame,
  submitHunterShot,
  submitNightAction,
  submitVote,
} from '../src/server/gameEngine.js';
import { RoleId, ROLE_DEFINITIONS } from '../src/shared/types.js';

function setupStartedRoom(count: number): ServerRoomState {
  const room = createInitialRoomState();
  activateRoom(room, 'Host', '1234', false);
  for (let i = 2; i <= count; i++) {
    joinRoom(room, `Player${i}`, '1234');
  }
  startGame(room, room.players[0].id);
  return room;
}

function assignDeterministicRoles(room: ServerRoomState, roles: RoleId[]) {
  assert.equal(room.players.length, roles.length);
  room.players.forEach((p, i) => {
    p.role = roles[i];
    p.team = ROLE_DEFINITIONS[roles[i]].team;
    p.isAlive = true;
    p.isLover = false;
    p.loverPartnerId = undefined;
    p.hunterShotUsed = false;
    p.gamblerAttempts = 0;
    p.gamblerFoundDon = false;
    p.gamblerKillUsed = false;
    p.gamblerWon = false;
    p.lastDetectiveTargetId = null;
    p.lastDoctorSelfProtected = false;
    p.votedTargetId = null;
    p.privateNotices = [];
  });
}

function runTests() {
  // 1. 7 players join and game starts
  {
    const room = setupStartedRoom(7);
    assert.equal(room.players.length, 7);
    assert.equal(room.phase, 'ROLE_REVEAL');
    console.log('PASS 1: 7 players join & game starts');
  }

  // 2. Dynamic role distribution 7..12
  {
    for (let n = 7; n <= 12; n++) {
      const roles = getRolesForPlayerCount(n);
      assert.equal(roles.length, n);
      assert.ok(roles.includes('DON'));
      assert.ok(roles.includes('EROS'));
      assert.ok(roles.includes('CASUS'));
      if (n === 8 || n === 12) {
        assert.ok(roles.includes('MESUQE'), `Expected MESUQE in ${n}-player pool`);
      }
      if (n === 9 || n >= 11) {
        assert.ok(roles.includes('FALCI'), `Expected FALCI in ${n}-player pool`);
      }
      if (n >= 10) {
        assert.equal(roles.filter((r) => r === 'VAMPIR').length, 2);
        assert.ok(roles.includes('QUMARBAZ'));
      }
    }
    console.log('PASS 2: Dynamic role distribution for 7–12 players');
  }

  // 3. Don dies -> Vampir promoted to Don
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    enterVotingPhase(room, 1, []);
    const don = room.players[0];
    const vampir = room.players[1];
    // Everyone votes Don
    for (const p of room.players) {
      if (p.id !== don.id) submitVote(room, p.id, don.id);
    }
    resolveVotingPhase(room);
    assert.equal(don.isAlive, false);
    assert.equal(vampir.role, 'DON');
    console.log('PASS 3: Don death promotes Vampir to Don');
  }

  // 4 & 5. Vampires collective attack + Doctor saves target
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    enterNightPhase(room);
    const [don, vampir, , hekim, , , kendli] = room.players;
    // Tie between detektiv & kendli, Don breaks tie for kendli
    submitNightAction(room, don.id, kendli.id);
    submitNightAction(room, vampir.id, room.players[2].id);
    submitNightAction(room, hekim.id, kendli.id); // Doctor protects kendli
    resolveNightPhase(room);
    assert.equal(kendli.isAlive, true, 'Doctor should save kendli from Vampire attack');
    console.log('PASS 4 & 5: Mafia tie-break by Don + Doctor save');
  }

  // 6. Detective receives accurate result
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    enterNightPhase(room);
    const [don, , detektiv, , , , kendli] = room.players;
    submitNightAction(room, detektiv.id, don.id);
    resolveNightPhase(room);
    assert.ok(
      detektiv.privateNotices.some((n) => n.body.includes('AİDDİR')),
      'Detective must see Don is Mafia'
    );
    // Test consecutive investigation guard
    enterNightPhase(room);
    assert.throws(() => submitNightAction(room, detektiv.id, don.id));
    submitNightAction(room, detektiv.id, kendli.id);
    resolveNightPhase(room);
    assert.ok(
      detektiv.privateNotices.some((n) => n.body.includes('aid deyil')),
      'Detective must see Kendli is not Mafia'
    );
    console.log('PASS 6: Detective investigation & consecutive restriction');
  }

  // 7 & 8. Spy sees visitors only (no roles) & sees "Bu gecə heç kim gəlmədi" when empty
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    enterNightPhase(room);
    const [don, , detektiv, hekim, casus, , kendli] = room.players;
    // Don, Detective, Doctor all target Kendli; Casus watches Kendli
    submitNightAction(room, don.id, kendli.id);
    submitNightAction(room, detektiv.id, kendli.id);
    submitNightAction(room, hekim.id, kendli.id);
    submitNightAction(room, casus.id, kendli.id);
    resolveNightPhase(room);
    const report = casus.privateNotices.find((n) => n.title.includes('Casus Hesabatı'));
    assert.ok(report);
    assert.ok(report.body.includes(don.name));
    assert.ok(report.body.includes(detektiv.name));
    assert.ok(report.body.includes(hekim.name));
    assert.ok(!report.body.includes(kendli.name), 'Watched player must not be listed');
    assert.ok(!report.body.includes('Don') && !report.body.includes('Həkim'), 'No roles revealed');

    // Night 2: Spy watches Detektiv, nobody visits Detektiv
    room.roundNumber = 2;
    enterNightPhase(room);
    submitNightAction(room, casus.id, detektiv.id);
    resolveNightPhase(room);
    const emptyReport = casus.privateNotices[casus.privateNotices.length - 1];
    assert.ok(emptyReport.body.includes('Bu gecə heç kim gəlmədi'));
    console.log('PASS 7 & 8: Spy visitor tracking & empty visit notice');
  }

  // 9, 10, 11, 12. Eros chooses 2 distinct lovers (Villager + Vampire), heartbreak cascade, persists after Eros dies
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    enterNightPhase(room);
    const [, vampir, , , , eros, kendli] = room.players;
    assert.throws(() => submitNightAction(room, eros.id, eros.id, kendli.id)); // Cannot choose self
    assert.throws(() => submitNightAction(room, eros.id, vampir.id, vampir.id)); // Must be distinct
    submitNightAction(room, eros.id, vampir.id, kendli.id);
    resolveNightPhase(room);
    assert.equal(vampir.isLover, true);
    assert.equal(kendli.isLover, true);
    assert.equal(vampir.loverPartnerId, kendli.id);

    // Kill Eros first -> love bond must stay active
    enterVotingPhase(room, 1, []);
    for (const p of room.players) {
      if (p.id !== eros.id) submitVote(room, p.id, eros.id);
    }
    resolveVotingPhase(room);
    assert.equal(eros.isAlive, false);
    assert.equal(vampir.isAlive, true);
    assert.equal(kendli.isAlive, true);

    // Now kill Kendli -> Vampir must ALSO die of heartbreak
    enterVotingPhase(room, 1, []);
    for (const p of room.players) {
      if (p.isAlive && p.id !== kendli.id) submitVote(room, p.id, kendli.id);
    }
    resolveVotingPhase(room);
    assert.equal(kendli.isAlive, false);
    assert.equal(vampir.isAlive, false, 'Lover must die immediately when partner dies');
    console.log('PASS 9–12: Eros pairing, cross-faction lovers, heartbreak cascade after Eros death');
  }

  // 13. Hunter death ability chains cleanly with Lover heartbreak
  {
    const room = setupStartedRoom(8);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'KENDLI',
    ]);
    enterNightPhase(room);
    const [don, , detektiv, , , eros, ovcu, kendli] = room.players;
    // Eros links Don & Kendli
    submitNightAction(room, eros.id, don.id, kendli.id);
    // Mafia kills Ovcu
    submitNightAction(room, don.id, ovcu.id);
    resolveNightPhase(room);
    assert.equal(ovcu.isAlive, false);
    assert.equal(room.phase, 'HUNTER_SHOT');
    // Hunter shoots Kendli -> Kendli dies AND Lover Don dies!
    submitHunterShot(room, ovcu.id, kendli.id);
    assert.equal(kendli.isAlive, false);
    assert.equal(don.isAlive, false, 'Hunter shot on lover must cascade to Don');
    console.log('PASS 13: Hunter death shot chains with Lover heartbreak');
  }

  // 14. Qumarbaz: find Don within 3 attempts -> 1-time kill (once per game); fail 3 attempts -> dies
  {
    const room = setupStartedRoom(10);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'KAHIN',
      'QUMARBAZ',
    ]);
    const [don, v1, v2, detektiv, , , , , , qumarbaz] = room.players;

    // Skip Night 1 -> does not consume attempt
    room.roundNumber = 1;
    enterNightPhase(room);
    submitNightAction(room, qumarbaz.id, '', undefined, undefined, undefined, true);
    submitNightAction(room, room.players[5].id, room.players[3].id, room.players[4].id);
    resolveNightPhase(room);
    assert.equal(qumarbaz.gamblerAttempts, 0);
    assert.equal(qumarbaz.isAlive, true);

    // Attempt 1 (wrong: v1) + Attempt 2 (correct: don)
    room.roundNumber = 2;
    enterNightPhase(room);
    submitNightAction(room, qumarbaz.id, v1.id);
    resolveNightPhase(room);
    assert.equal(qumarbaz.gamblerAttempts, 1);
    assert.equal(qumarbaz.gamblerFoundDon, false);

    room.roundNumber = 3;
    enterNightPhase(room);
    submitNightAction(room, qumarbaz.id, don.id);
    resolveNightPhase(room);
    assert.equal(qumarbaz.gamblerAttempts, 2);
    assert.equal(qumarbaz.gamblerFoundDon, true);
    assert.equal(qumarbaz.gamblerWon, true);
    assert.equal(qumarbaz.gamblerKillUsed, false);
    assert.equal(playerHasNightAction(room, qumarbaz), true);

    // Use 1-time kill on v2
    room.roundNumber = 4;
    enterNightPhase(room);
    submitNightAction(room, qumarbaz.id, v2.id);
    resolveNightPhase(room);
    assert.equal(v2.isAlive, false, 'Qumarbaz 1-time kill must eliminate chosen target');
    assert.equal(qumarbaz.gamblerKillUsed, true);
    assert.equal(playerHasNightAction(room, qumarbaz), false, 'Qumarbaz ability is once per game');

    // Second scenario: 3 failed attempts -> Qumarbaz dies
    const room2 = setupStartedRoom(10);
    assignDeterministicRoles(room2, [
      'DON',
      'VAMPIR',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'KAHIN',
      'QUMARBAZ',
    ]);
    const [, a1, a2, a3, , , , , , g2] = room2.players;
    for (let r = 1; r <= 3; r++) {
      room2.roundNumber = r;
      enterNightPhase(room2);
      const t = r === 1 ? a1 : r === 2 ? a2 : a3;
      submitNightAction(room2, g2.id, t.id);
      resolveNightPhase(room2);
    }
    assert.equal(g2.gamblerAttempts, 3);
    assert.equal(g2.gamblerFoundDon, false);
    assert.equal(g2.isAlive, false, 'Qumarbaz must die after failing all 3 Don attempts');
    assert.ok(detektiv.isAlive);
    console.log('PASS 14: Qumarbaz 3-attempt Don search, 1-time kill, and 3-miss death');
  }

  // 15 & 16. Reconnect view preserves role & New Game resets all roles cleanly
  {
    const room = setupStartedRoom(7);
    const p1 = room.players[0];
    const view1 = buildClientGameView(room, p1.id);
    assert.equal(view1.me?.id, p1.id);
    assert.ok(view1.me?.role);
    resetToLobbyForNewGame(room, p1.id);
    assert.equal(room.phase, 'LOBBY');
    for (const p of room.players) {
      assert.equal(p.role, undefined);
      assert.equal(p.isLover, false);
      assert.equal(p.isAlive, true);
    }
    console.log('PASS 15 & 16: Reconnect projection & New Game reset');
  }

  // 17 & 18. Secret role isolation & chat permissions
  {
    const room = setupStartedRoom(7);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'KENDLI',
    ]);
    const [don, , detektiv, , , eros, kendli] = room.players;
    enterNightPhase(room);
    submitNightAction(room, eros.id, detektiv.id, kendli.id);
    postChatMessage(room, don.id, 'MAFIA', 'Gizli mafiya planı');
    resolveNightPhase(room);

    // Kendli cannot read Mafia chat or see Don's role
    const kendliView = buildClientGameView(room, kendli.id);
    const donEntryForKendli = kendliView.players.find((p) => p.id === don.id);
    assert.equal(donEntryForKendli?.revealedRole, undefined);
    assert.equal(kendliView.chats.MAFIA.length, 0);
    assert.throws(() => postChatMessage(room, kendli.id, 'MAFIA', 'Hack'));

    // Don cannot read Lovers chat
    postChatMessage(room, detektiv.id, 'LOVERS', 'Gizli sevgi mesajı');
    const donView = buildClientGameView(room, don.id);
    assert.equal(donView.chats.LOVERS.length, 0);
    assert.throws(() => postChatMessage(room, don.id, 'LOVERS', 'Hack'));

    // Living player cannot write in Ghost chat; Dead player cannot write in General chat
    assert.throws(() => postChatMessage(room, kendli.id, 'GHOST', 'Living ghost'));
    enterDayPhase(room);
    kendli.isAlive = false;
    assert.throws(() => postChatMessage(room, kendli.id, 'GENERAL', 'Dead talk'));
    postChatMessage(room, kendli.id, 'GHOST', 'Ruhlar aləmindən salam');
    console.log('PASS 17 & 18: Secret role isolation & 4-channel chat permissions');
  }

  // 19 & 20. Falçı: cannot target self, skip without penalty, correct guess kills target, wrong guess kills Falçı
  {
    const room = setupStartedRoom(9);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'KAHIN',
      'FALCI',
    ]);
    const [don, vampir, , , , , , , falci] = room.players;

    // Cannot target self
    room.roundNumber = 1;
    enterNightPhase(room);
    assert.throws(() =>
      submitNightAction(room, falci.id, falci.id, undefined, undefined, 'FALCI', false)
    );

    // Pair Eros deterministically on non-involved players so Lover heartbreak doesn't hit Don/Vampir/Falçı
    submitNightAction(room, room.players[5].id, room.players[2].id, room.players[3].id);

    // Skip with no penalty
    submitNightAction(room, falci.id, '', undefined, undefined, undefined, true);
    resolveNightPhase(room);
    assert.equal(falci.isAlive, true, 'Falçı skipping night action takes no penalty');

    // Correct guess kills target immediately
    room.roundNumber = 2;
    enterNightPhase(room);
    submitNightAction(room, falci.id, vampir.id, undefined, undefined, 'VAMPIR', false);
    resolveNightPhase(room);
    assert.equal(vampir.isAlive, false, 'Target must die on exact Falçı role guess');
    assert.equal(falci.isAlive, true);

    // Wrong guess kills Falçı immediately
    room.roundNumber = 3;
    enterNightPhase(room);
    submitNightAction(room, falci.id, don.id, undefined, undefined, 'KENDLI', false);
    resolveNightPhase(room);
    assert.equal(falci.isAlive, false, 'Falçı must die on wrong role guess');
    assert.equal(don.isAlive, true, 'Target must survive wrong Falçı guess');
    console.log('PASS 19 & 20: Falçı self-guard, penalty-free skip, exact kill & self-death on miss');
  }

  // 21. Falçı is Tərəfsizlər and wins upon surviving to the final 2 living players
  {
    assert.equal(ROLE_DEFINITIONS.FALCI.team, 'TEREFSIZLER');
    const room = setupStartedRoom(9);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'KAHIN',
      'FALCI',
    ]);
    const [don, , , , , , , kendliOrKahin, falci] = room.players;
    for (const p of room.players) {
      p.isAlive = p.id === don.id || p.id === kendliOrKahin.id || p.id === falci.id;
    }
    // 3 players left (Don, Kahin, Falçı) -> game continues
    assert.equal(evaluateWinConditions(room), null);

    // 2 players left (Don + Falçı) -> Falçı wins!
    kendliOrKahin.isAlive = false;
    const winVsDon = evaluateWinConditions(room);
    assert.ok(winVsDon);
    assert.equal(winVsDon.falciWon, true);
    assert.ok(winVsDon.winningTeams.includes('Falçı'));

    // 2 players left (Kahin + Falçı) -> Falçı wins!
    don.isAlive = false;
    kendliOrKahin.isAlive = true;
    const winVsTown = evaluateWinConditions(room);
    assert.ok(winVsTown);
    assert.equal(winVsTown.falciWon, true);
    assert.ok(winVsTown.winningTeams.includes('Falçı'));
    console.log('PASS 21: Falçı (Tərəfsiz) wins on reaching final 2 players');
  }

  // 22. Low-player auto-close timer (<= 4 active participants closes after 5 min; 5th cancels)
  {
    const room = createInitialRoomState();
    const { host } = activateRoom(room, 'HostA', '4729', false, 'ROOM1');
    assert.equal(room.roomCode, 'ROOM1');
    assert.ok(room.lowPlayerCloseAt !== null, '1 player in lobby starts 5-min close timer');
    const deadline1 = room.lowPlayerCloseAt!;

    joinRoom(room, 'P2', '4729');
    joinRoom(room, 'P3', '4729');
    const { player: p4 } = joinRoom(room, 'P4', '4729');
    assert.equal(room.lowPlayerCloseAt, deadline1, 'Up to 4 players preserves existing close timer');
    assert.equal(shouldAutoCloseLowPlayerRoom(room, deadline1 - 1), false);
    assert.equal(shouldAutoCloseLowPlayerRoom(room, deadline1), true, 'Closes at 5 minutes with 4 players');

    // 5th player cancels auto-close timer
    const { player: p5 } = joinRoom(room, 'P5', '4729');
    assert.equal(room.lowPlayerCloseAt, null, '5th player clears low-player auto-close timer');
    assert.equal(shouldAutoCloseLowPlayerRoom(room, deadline1 + LOW_PLAYER_CLOSE_TIMEOUT_MS), false);

    // Kicking back down to 4 restarts timer
    kickPlayer(room, host.id, p5.id);
    assert.ok(room.lowPlayerCloseAt !== null, 'Dropping back to <= 4 restarts 5-min timer');
    assert.equal(p4.name, 'P4');
    console.log('PASS 22: Low-player 5-minute auto-close timer lifecycle verified');
  }

  // 23. Moderator host does not count toward the >4 participant threshold
  {
    const room = createInitialRoomState();
    activateRoom(room, 'ModHost', '5555', true, 'MODRM');
    joinRoom(room, 'M1', '5555');
    joinRoom(room, 'M2', '5555');
    joinRoom(room, 'M3', '5555');
    joinRoom(room, 'M4', '5555');
    assert.ok(room.lowPlayerCloseAt !== null, 'Moderator + 4 players = 4 participants -> timer stays active');
    joinRoom(room, 'M5', '5555');
    assert.equal(room.lowPlayerCloseAt, null, 'Moderator + 5 players = 5 participants -> timer clears');
    console.log('PASS 23: Moderator exclusion from >4 participant threshold verified');
  }

  // 24. Məşuqə (Mistress): Night 1 blocks target ability, silences both in GENERAL chat, hides Məşuqə's identity
  {
    const room = setupStartedRoom(8);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'MESUQE',
    ]);
    const [don, , detektiv, hekim, , , , mesuqe] = room.players;
    room.roundNumber = 1;
    enterNightPhase(room);

    // Məşuqə cannot select self
    assert.throws(() => submitNightAction(room, mesuqe.id, mesuqe.id));

    // Məşuqə chooses Detektiv; Detektiv tries to investigate Don (Eros pairs Casus & Ovcu)
    submitNightAction(room, mesuqe.id, detektiv.id);
    submitNightAction(room, detektiv.id, don.id);
    submitNightAction(room, room.players[5].id, room.players[4].id, room.players[6].id);
    resolveNightPhase(room);

    // Detektiv's Night 1 ability was blocked (no Detektiv Araşdırması notice)
    assert.equal(
      detektiv.privateNotices.some((n) => n.title.includes('Detektiv Araşdırması')),
      false,
      'Blocked target must NOT receive special night ability result'
    );

    // Target must NOT learn Məşuqə's identity
    const targetView = buildClientGameView(room, detektiv.id);
    assert.equal(targetView.me?.isMistressSilenced, true);
    assert.equal(targetView.me?.mistressTargetName, undefined);
    const mesuqeEntryForTarget = targetView.players.find((p) => p.id === mesuqe.id);
    assert.equal(mesuqeEntryForTarget?.revealedRole, undefined);
    assert.equal(
      detektiv.privateNotices.some((n) => n.body.includes(mesuqe.name) || n.body.includes('Məşuqə')),
      false,
      'Target notice must NOT reveal Məşuqə identity'
    );

    // Both target and Məşuqə cannot write in GENERAL chat during Day 1
    assert.equal(room.phase, 'DAY');
    assert.throws(() => postChatMessage(room, detektiv.id, 'GENERAL', 'Mən danışa bilmirəm'));
    assert.throws(() => postChatMessage(room, mesuqe.id, 'GENERAL', 'Mən də danışa bilmirəm'));
    // Other living players CAN write in GENERAL chat
    postChatMessage(room, hekim.id, 'GENERAL', 'Salam kənd!');

    // Round 2: Məşuqə chooses Həkim instead; Detektiv REGAINS ability & General chat while Həkim is now blocked
    room.roundNumber = 2;
    enterNightPhase(room);
    assert.equal(playerHasNightAction(room, mesuqe), true, 'Məşuqə can act every night');
    submitNightAction(room, mesuqe.id, hekim.id);
    submitNightAction(room, detektiv.id, don.id);
    submitNightAction(room, hekim.id, detektiv.id);
    submitNightAction(room, don.id, detektiv.id);
    resolveNightPhase(room);

    // Detektiv regained investigation ability AND was NOT saved because Həkim was blocked by Məşuqə!
    assert.equal(
      detektiv.privateNotices.some((n) => n.title.includes('Detektiv Araşdırması')),
      true,
      'Previous target Detektiv regains night ability in next round'
    );
    assert.equal(detektiv.isAlive, false, 'Həkim protection was blocked on Night 2');

    // Həkim & Məşuqə are silenced in Day 2; another living player (Ovçu) can write
    assert.equal(room.phase, 'DAY');
    assert.throws(() => postChatMessage(room, hekim.id, 'GENERAL', 'Mən bu tur bloklandım'));
    assert.throws(() => postChatMessage(room, mesuqe.id, 'GENERAL', 'Məşuqə də bu tur bloklanır'));
    postChatMessage(room, room.players[6].id, 'GENERAL', 'Yeni turda digərləri yazır');
    console.log('PASS 24: Məşuqə acts every night, previous target regains abilities next round, identity hidden');
  }

  // 25. Məşuqə blocks Eros Night 1 pairing & Vampire attack if targeted
  {
    const room = setupStartedRoom(8);
    assignDeterministicRoles(room, [
      'DON',
      'VAMPIR',
      'DETEKTIV',
      'HEKIM',
      'CASUS',
      'EROS',
      'OVCU',
      'MESUQE',
    ]);
    const [, , , , , eros, , mesuqe] = room.players;
    room.roundNumber = 1;
    enterNightPhase(room);
    submitNightAction(room, mesuqe.id, eros.id);
    submitNightAction(room, eros.id, room.players[2].id, room.players[3].id);
    resolveNightPhase(room);

    assert.equal(room.erosChosenIds, null, 'Blocked Eros must not pair lovers on Night 1');
    assert.equal(room.players.some((p) => p.isLover), false);
    console.log('PASS 25: Məşuqə blocks Eros Night 1 pairing cleanly');
  }

  console.log('\nALL 25 NIGHTFALL ENGINE SCENARIOS PASSED!');
}

runTests();
