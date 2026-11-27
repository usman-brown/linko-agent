import test from 'node:test'; import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,secureEqual,limit,contextWindow,calculate} from '../lib/security.mjs';
import {Store} from '../lib/store.mjs';
test('password hash verifies and rejects wrong password',async()=>{const h=await hashPassword('long-password-123');assert.notEqual(h,'long-password-123');assert(await verifyPassword('long-password-123',h));assert.equal(await verifyPassword('wrong',h),false)});
test('constant time key comparison rejects different lengths',()=>{assert(secureEqual('abc','abc'));assert(!secureEqual('abc','ab'))});
test('rate limiter bounds repeated requests',()=>{const f=limit(2,1000);assert(f('a'));assert(f('a'));assert(!f('a'));assert(f('b'))});
test('context preserves latest input within budget',()=>{const m=contextWindow([{role:'user',content:'a'.repeat(10000)},{role:'assistant',content:'old'},{role:'user',content:'latest'}],100);assert.equal(m.at(-1).content,'latest');assert(m.reduce((a,b)=>a+b.content.length,0)<=100)});
test('calculator rejects code execution',()=>{assert.equal(calculate('6*(2+3)'),30);assert.throws(()=>calculate('process.exit()'));assert.throws(()=>calculate('1/0'))});
test('chat ownership and session revocation enforced',()=>{const s=new Store(':memory:');const a=s.addUser('a@example.com','hash','admin');const b=s.addUser('b@example.com','hash','user');const c=s.createChat(a.id,'model');assert.equal(s.chat(b.id,c.id),undefined);assert.equal(s.deleteChat(b.id,c.id),0);const t=s.session(b.id);assert.equal(s.userForToken(t).id,b.id);s.setActive(b.id,false);assert.equal(s.userForToken(t),undefined);s.close()});
