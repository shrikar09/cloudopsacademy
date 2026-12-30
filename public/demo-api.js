import {courses} from './catalog.js';

const KEY = 'cloudopsacademy-demo-v1';
const normalise = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const empty = () => ({active:null,profiles:{}});
export function createDemoApi(storage) {
  const load = () => {
    try {
      const value = JSON.parse(storage.getItem(KEY) || 'null');
      return value && typeof value.profiles === 'object' && value.profiles ? value : empty();
    } catch { return empty(); }
  };
  const save = value => {
    try { storage.setItem(KEY,JSON.stringify(value)); }
    catch { throw new Error('Browser storage is unavailable. Enable local storage to save demo progress.'); }
  };
  return async (path, method='GET', data={}) => {
    if(path==='courses' && method==='GET') return {courses};
    const value=load();
    if(path==='auth/demo' && method==='POST'){
      const username=normalise(data.username);
      if(!/^[a-z0-9_]{3,24}$/.test(username)||['constructor','prototype','__proto__'].includes(username))throw new Error('Use 3–24 letters, numbers or underscores.');
      if(!Object.hasOwn(value.profiles,username))value.profiles[username]={enrolments:[]};
      value.active=username;
      save(value);
      return {username};
    }
    if(path==='auth/logout' && method==='POST') {value.active=null;save(value);return {ok:true};}
    const profile=typeof value.active==='string' && Object.hasOwn(value.profiles,value.active) ? value.profiles[value.active] : null;
    if(!profile)throw new Error('Open a local demo profile first.');
    if(path==='auth/me' && method==='GET')return {username:value.active};
    if(path==='enrolments' && method==='GET')return {enrolments:profile.enrolments};
    const course=courses.find(c=>c.id===data.courseId);
    if(!course)throw new Error('Course not found.');
    let enrolment=profile.enrolments.find(e=>e.courseId===course.id);
    if(path==='enrolments' && method==='POST'){
      if(!enrolment){enrolment={courseId:course.id,completed:[]};profile.enrolments.push(enrolment);save(value);}
      return {enrolment};
    }
    if(path==='enrolments/progress' && method==='POST'){
      if(!enrolment)throw new Error('Enrol before starting.');
      if(!Number.isInteger(data.lesson)||data.lesson<0||data.lesson>=course.lessons.length)throw new Error('Invalid lesson.');
      enrolment.completed=[...new Set([...enrolment.completed,data.lesson])];
      save(value);
      return {enrolment};
    }
    throw new Error('Unknown demo operation.');
  };
}
