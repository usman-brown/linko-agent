'use client';
import dynamic from 'next/dynamic';
import 'swagger-ui-react/swagger-ui.css';
const SwaggerUI=dynamic(()=>import('swagger-ui-react'),{ssr:false,loading:()=> <div style={{padding:24}}>Loading API documentation…</div>});
export default function ApiDocs(){
 return <main style={{background:'#fff',minHeight:'100vh'}}><SwaggerUI url="/api/openapi" docExpansion="list" defaultModelsExpandDepth={1} persistAuthorization/></main>;
}
