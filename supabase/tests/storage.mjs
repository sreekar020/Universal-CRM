import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const api={};
new Function('exports',ts.transpileModule(readFileSync('src/lib/secureStorage.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText)(api);
const map=new Map();
let fail=false;
const storage=api.createChunkedSecureStorage({
  getItemAsync:async key=>map.get(key) ?? null,
  setItemAsync:async (key,value)=>{
    assert.match(key,/^[a-zA-Z0-9_.-]+$/);
    assert.ok(Buffer.byteLength(value)<=1500);
    if(fail && key.endsWith('.meta')) throw new Error('write failure');
    map.set(key,value);
  },
  deleteItemAsync:async key=>map.delete(key),
});
const key='unsafe/key:1';
const large='A\u20ac\u{1F600}'.repeat(5000);
await Promise.all([storage.setItem(key,'first'),storage.setItem(key,large)]);
assert.equal(await storage.getItem(key),large);
fail=true;
await assert.rejects(storage.setItem(key,'next'));
assert.equal(await storage.getItem(key),large);
fail=false;
map.delete([...map.keys()].find(k=>!k.endsWith('.meta')));
assert.equal(await storage.getItem(key),null);
await storage.removeItem(key);
assert.equal(map.size,0);
console.log('PASS storage adapter');
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
assert.equal(url,'https://eglqwoptqbposjmljdah.supabase.co');
for(const [apikey,expected] of [[process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,200],['invalid',401]]){
  const response=await fetch(url+'/auth/v1/settings',{headers:{apikey},signal:AbortSignal.timeout(10000)});
  assert.equal(response.status,expected);
  console.log('PASS hosted connectivity',expected);
}
