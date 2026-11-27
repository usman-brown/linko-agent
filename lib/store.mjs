import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync,chmodSync} from 'node:fs';
import {dirname} from 'node:path';
import {digest,token} from './security.mjs';
const now=()=>Date.now();
export class Store{
 constructor(path){if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});this.db=new DatabaseSync(path);if(path!==':memory:')chmodSync(path,0o600);this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','user')),active INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,model TEXT NOT NULL,updated INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,chat_id TEXT REFERENCES chats(id) ON DELETE CASCADE,role TEXT NOT NULL,content TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT,event TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS chat_user ON chats(user_id,updated); CREATE INDEX IF NOT EXISTS msg_chat ON messages(chat_id,id); CREATE INDEX IF NOT EXISTS session_user ON sessions(user_id);`)}
 close(){this.db.close()}
 addUser(email,password,role='user'){const id=randomUUID();this.db.prepare('INSERT INTO users(id,email,password,role,created) VALUES(?,?,?,?,?)').run(id,email.toLowerCase(),password,role,now());return this.user(id)}
 user(id){return this.db.prepare('SELECT id,email,role,active,created FROM users WHERE id=?').get(id)}
 credentials(email){return this.db.prepare('SELECT * FROM users WHERE email=?').get(email.toLowerCase())}
 users(){return this.db.prepare('SELECT id,email,role,active,created FROM users ORDER BY created LIMIT 500').all()}
 setActive(id,active){this.db.prepare('UPDATE users SET active=? WHERE id=?').run(+active,id);if(!active)this.db.prepare('DELETE FROM sessions WHERE user_id=?').run(id)}
 session(id){const t=token();this.db.prepare('DELETE FROM sessions WHERE expires<=?').run(now());this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(t),id,now()+7*86400000);return t}
 userForToken(t){if(!t)return undefined;return this.db.prepare('SELECT u.id,u.email,u.role,u.active FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.hash=? AND s.expires>? AND u.active=1').get(digest(t),now())}
 revoke(t){if(t)this.db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(t))}
 createChat(uid,model){const id=randomUUID();this.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?)').run(id,uid,'New chat',model,now());return this.chat(uid,id)}
 chats(uid){return this.db.prepare('SELECT id,title,model,updated FROM chats WHERE user_id=? ORDER BY updated DESC LIMIT 200').all(uid)}
 chat(uid,id){return this.db.prepare('SELECT id,title,model,updated FROM chats WHERE user_id=? AND id=?').get(uid,id)}
 deleteChat(uid,id){return Number(this.db.prepare('DELETE FROM chats WHERE user_id=? AND id=?').run(uid,id).changes)}
 rename(uid,id,title){return Number(this.db.prepare('UPDATE chats SET title=?,updated=? WHERE user_id=? AND id=?').run(title,now(),uid,id).changes)}
 messages(uid,id){if(!this.chat(uid,id))return undefined;return this.db.prepare('SELECT * FROM (SELECT id,role,content,created FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT 500) ORDER BY id').all(id)}
 addMessage(uid,id,role,content,model){if(!this.chat(uid,id))throw Error('Chat not found');this.db.exec('BEGIN');try{this.db.prepare('INSERT INTO messages(chat_id,role,content,created) VALUES(?,?,?,?)').run(id,role,content,now());this.db.prepare("UPDATE chats SET updated=?,model=?,title=CASE WHEN title='New chat' AND ?='user' THEN ? ELSE title END WHERE id=?").run(now(),model,role,content.slice(0,65),id);this.db.exec('COMMIT')}catch(e){this.db.exec('ROLLBACK');throw e}}
 config(key,fallback){const r=this.db.prepare('SELECT value FROM config WHERE key=?').get(key);return r?JSON.parse(r.value):fallback}
 setConfig(key,value){this.db.prepare('INSERT INTO config VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value))}
 audit(actor,event){this.db.prepare('INSERT INTO audit(actor,event,created) VALUES(?,?,?)').run(actor,event,now())}
 stats(){return {users:this.db.prepare('SELECT count(*) n FROM users').get().n,chats:this.db.prepare('SELECT count(*) n FROM chats').get().n,messages:this.db.prepare('SELECT count(*) n FROM messages').get().n,audit:this.db.prepare('SELECT actor,event,created FROM audit ORDER BY id DESC LIMIT 50').all()}}
}
