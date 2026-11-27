import {Store} from '../../../lib/store.mjs';
import {createApi} from '../../../lib/api.mjs';
export const runtime='nodejs'; export const dynamic='force-dynamic';
function api(){
 if(!globalThis.__linkoApi){
  const key=process.env.OLLAMA_API_KEY||'';
  const rawDb=process.env.DATABASE_PATH||(process.env.VERCEL?'/tmp/linko.sqlite':'./data/linko.sqlite');
  const dbPath=process.env.VERCEL && !rawDb.startsWith('/tmp') ? '/tmp/linko.sqlite' : rawDb;
  const vercelOrigin=process.env.VERCEL_PROJECT_PRODUCTION_URL?`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`:(process.env.VERCEL_URL?`https://${process.env.VERCEL_URL}`:'http://localhost:3000');
  const origin=process.env.APP_ORIGIN||vercelOrigin;
  globalThis.__linkoApi=createApi(new Store(dbPath),{
   origin,
   base:process.env.OLLAMA_BASE_URL||'https://ai.linko.it.com',
   key,
   models:(process.env.ALLOWED_MODELS||'qwen2.5:0.5b,qwen2.5-coder:1.5b,draftly-fast').split(',').map(x=>x.trim()).filter(Boolean)
  });
 }
 return globalThis.__linkoApi;
}
async function handle(req,{params}){
 let handler;
 try{handler=api()}catch(e){console.error('API init failure:',e);return Response.json({error:'Server configuration incomplete: '+(e?.message||'unknown error')+'. On Vercel, use APP_ORIGIN=https://<domain> and DATABASE_PATH=/tmp/linko.sqlite.'},{status:503})}
 try{return await handler(req,(await params).path)}catch(e){console.error('API failure:',e);return Response.json({error:'Internal server error'},{status:500})}
}
export {handle as GET,handle as POST,handle as PATCH,handle as DELETE};
