import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoApi} from '../dist/demo-api.js';

test('browser demo: catalogue, local profiles, progress, isolation and storage persistence', async()=>{
  const values=new Map(), storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const api=createDemoApi(storage);
  assert.equal((await api('courses')).courses.length,6);
  await assert.rejects(api('auth/me'),/profile/);
  await assert.rejects(api('auth/demo','POST',{username:'__proto__'}),/letters/);
  assert.equal((await api('auth/demo','POST',{username:'learner_a'})).username,'learner_a');
  await api('enrolments','POST',{courseId:'terraform'});
  await api('enrolments/progress','POST',{courseId:'terraform',lesson:0});
  await api('enrolments/progress','POST',{courseId:'terraform',lesson:0});
  await assert.rejects(api('enrolments/progress','POST',{courseId:'terraform',lesson:100}),/Invalid/);
  assert.deepEqual((await createDemoApi(storage)('enrolments')).enrolments[0].completed,[0]);
  await api('auth/logout','POST',{});
  await api('auth/demo','POST',{username:'learner_b'});
  assert.deepEqual((await api('enrolments')).enrolments,[]);
  await api('auth/demo','POST',{username:'learner_a'});
  assert.deepEqual((await api('enrolments')).enrolments[0].completed,[0]);
});
