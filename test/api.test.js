import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.js';
test('catalogue, registration, login, isolation and progress',async t=>{
  const {server,store}=await createApp({secure:false});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>server.close(r));await store.close()});
  const url='http://127.0.0.1:'+server.address().port;
  async function call(path,method='GET',body,cookie){const r=await fetch(url+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
  assert.equal((await call('/healthz')).data.status,'ok');
  assert.equal((await call('/api/courses')).data.courses.length,6);
  assert.equal((await call('/api/enrolments')).status,401);
  assert.equal((await call('/api/auth/register','POST',{username:'a',password:'bad'})).status,400);
  const first=await call('/api/auth/register','POST',{username:'learner_one',password:'test-passphrase-1'});
  assert.equal(first.status,201);
  assert.equal((await call('/api/auth/register','POST',{username:'learner_one',password:'test-passphrase-2'})).status,409);
  assert.equal((await call('/api/auth/login','POST',{username:'learner_one',password:'wrong'})).status,401);
  const login=await call('/api/auth/login','POST',{username:'learner_one',password:'test-passphrase-1'});assert.equal(login.status,200);
  assert.equal((await call('/api/auth/me','GET',null,login.cookie)).data.username,'learner_one');
  assert.equal((await call('/api/enrolments','POST',{courseId:'bad'},login.cookie)).status,404);
  assert.equal((await call('/api/enrolments','POST',{courseId:'terraform'},login.cookie)).status,201);
  const progress=await call('/api/enrolments/progress','POST',{courseId:'terraform',lesson:0},login.cookie);
  assert.deepEqual(progress.data.enrolment.completed,[0]);
  assert.deepEqual((await call('/api/enrolments/progress','POST',{courseId:'terraform',lesson:0},login.cookie)).data.enrolment.completed,[0]);
  assert.equal((await call('/api/enrolments/progress','POST',{courseId:'terraform',lesson:99},login.cookie)).status,400);
  const second=await call('/api/auth/register','POST',{username:'learner_two',password:'test-passphrase-2'});
  assert.deepEqual((await call('/api/enrolments','GET',null,second.cookie)).data.enrolments,[]);
  assert.equal((await call('/api/auth/logout','POST',null,login.cookie)).status,200);
  assert.equal((await call('/api/auth/me','GET',null,login.cookie)).status,401);
});
