import {openapiSpec} from '../../../lib/openapi.mjs';
export const dynamic='force-dynamic';
export function GET(){
 return Response.json(openapiSpec(process.env.APP_ORIGIN||'http://localhost:3000'),{headers:{'Cache-Control':'no-store'}});
}
