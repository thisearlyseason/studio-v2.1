import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligibleAdult,parentRow,validTeamRole} from '../src/lib/team-roles.ts';
test('adult eligibility honors account type and both profile and roster birth dates',()=>{
 const today=new Date('2026-12-09T12:00:00Z'),adult={role:'parent'};
 assert.equal(eligibleAdult(adult,{dateOfBirth:'2008-12-09'},today),true);
 for(const data of [{dob:'2008-12-10'},{birthDate:'invalid'},{isMinor:true}])assert.equal(eligibleAdult(adult,data,today),false);
 assert.equal(eligibleAdult({...adult,isMinor:true},{},today),false);
 assert.equal(eligibleAdult({role:'youth_player'},{position:'Parent'},today),false);
});
test('only active parent rows can hold named duties',()=>{
 assert.equal(parentRow({position:'Guardian'}),true);
 for(const data of [{position:'Athlete'},{position:'Parent',status:'removed'},{enrollmentRole:'parent',isDeleted:true}])assert.equal(parentRow(data),false);
 for(const key of ['coach','owner','toString','__proto__'])assert.equal(validTeamRole(key),false);
});
