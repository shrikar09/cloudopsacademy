const collections = ['users','sessions','enrolments'];
export async function createStore(uri = process.env.MONGODB_URI) {
  if (!uri) {
    const maps = Object.fromEntries(collections.map(c => [c,new Map()]));
    return {
      kind:'memory',
      async get(c,id){return maps[c].get(id) || null},
      async insert(c,doc){if(maps[c].has(doc._id)) return false; maps[c].set(doc._id,structuredClone(doc)); return true},
      async remove(c,id){maps[c].delete(id)},
      async list(c,query){return [...maps[c].values()].filter(x=>Object.entries(query).every(([k,v])=>x[k]===v))},
      async addLesson(id,lesson){const doc=maps.enrolments.get(id); if(!doc)return null; doc.completed=[...new Set([...doc.completed,lesson])]; return structuredClone(doc)},
      async close(){}
    };
  }
  const {MongoClient}=await import('mongodb');
  const client=new MongoClient(uri,{serverSelectionTimeoutMS:5000});
  await client.connect();
  const db=client.db(process.env.MONGODB_DB || 'cloudopsacademy');
  await db.collection('sessions').createIndex({expiresAt:1},{expireAfterSeconds:0});
  await db.collection('enrolments').createIndex({user:1});
  return {
    kind:'mongodb',
    get:(c,id)=>db.collection(c).findOne({_id:id}),
    async insert(c,d){try{await db.collection(c).insertOne(d); return true}catch(e){if(e.code===11000)return false;throw e}},
    remove:(c,id)=>db.collection(c).deleteOne({_id:id}),
    list:(c,q)=>db.collection(c).find(q).toArray(),
    addLesson:(id,lesson)=>db.collection('enrolments').findOneAndUpdate({_id:id},{$addToSet:{completed:lesson}},{returnDocument:'after'}),
    close:()=>client.close()
  };
}
