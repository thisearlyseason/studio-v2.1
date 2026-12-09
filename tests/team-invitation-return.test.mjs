import assert from 'node:assert/strict';
import test from 'node:test';
import { teamInvitationPath } from '../src/lib/team-invitation-path.ts';

test('verification retains only a canonical team invitation destination', () => {
  assert.equal(teamInvitationPath('/teams/join?code=team123'), '/teams/join?code=TEAM123');
  assert.equal(teamInvitationPath('/register/squad/Team_A?code=abcd'), '/register/squad/Team_A?code=ABCD');
  for (const path of [null, {}, '//example.org/teams/join?code=abcd', '/teams/join?code=abcd&next=/admin', '/register/squad/../login?code=abcd', '/teams/join?code=ab']) {
    assert.equal(teamInvitationPath(path), null);
  }
});
