import {Store} from '../../../lib/store.mjs';
import {createApi} from '../../../lib/api.mjs';
export const runtime='nodejs'; export const dynamic='force-dynamic';
function api(){if(!globalThis.__linkoApi){const key=process.env.OLLAMA_API_KEY;if(!key||key.length<32)throw Error('Configure OLLAMA_API_KEY');const dbPath=process.env.DATABASE_PATH||(process.env.VERCEL?'/tmp/linko.sqlite':'./data/linko.sqlite');globalThis.__linkoApi=createApi(new Store(dbPath),{origin:process.env.APP_ORIGIN||'http://localhost:3000',base:process.env.OLLAMA_BASE_URL||'https://ai.linko.it.com',key,models:(process.env.ALLOWED_MODELS||'qwen2.5:0.5b,qwen2.5-coder:1.5b,draftly-fast').split(',').map(x=>x.trim()).filter(Boolean)})}return globalThis.__linkoApi}
async function handle(req,{params}){try{return await api()(req,(await params).path)}catch{return Response.json({error:'Server configuration incomplete'},{status:503})}}
export {handle as GET,handle as POST,handle as PATCH,handle as DELETE};
