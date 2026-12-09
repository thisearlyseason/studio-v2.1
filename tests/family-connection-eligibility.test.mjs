import test from 'node:test';
import assert from 'node:assert/strict';
import {canConnectYouth, canConnectParent} from '../src/lib/family-connection-eligibility.ts';

test('family connection eligibility changes on the eighteenth birthday', () => {
  const eighteenth = new Date();
  eighteenth.setUTCFullYear(eighteenth.getUTCFullYear()-18);
  const adult = eighteenth.toISOString().slice(0,10);
  eighteenth.setUTCDate(eighteenth.getUTCDate()+1);
  const minor = eighteenth.toISOString().slice(0,10);
  assert.equal(canConnectYouth({role:'youth_player',dateOfBirth:adult},minor),false);
  assert.equal(canConnectYouth({role:'youth_player'},minor),true);
  assert.equal(canConnectParent({role:'coach',dateOfBirth:minor}),false);
  assert.equal(canConnectParent({role:'coach',dateOfBirth:adult}),true);
});

test('existing youth roles and adult guardians work without a legacy birthdate; malformed dates and demo accounts do not qualify', () => {
  assert.equal(canConnectYouth({role:'youth_player'}),true);
  for (const date of ['2099-12-30','2012-02-31','invalid']) {
    assert.equal(canConnectYouth({role:'youth_player',dateOfBirth:date}),false);
    assert.equal(canConnectParent({role:'parent',dateOfBirth:date}),false);
  }
  assert.equal(canConnectParent({role:'youth_player'}),false);
  assert.equal(canConnectYouth({role:'adult_player'}),false);
  assert.equal(canConnectParent({role:'parent',isDemo:true}),false);
});
