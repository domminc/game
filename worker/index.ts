import { api, configured, type ApiEnv } from './api';
interface Env extends ApiEnv { ASSETS: Fetcher }
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src 'self' https://cdn.jsdelivr.net; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    let response: Response;
    if (['/api/state','/api/action','/api/garden-file'].includes(url.pathname)) {
      response = await api(request,env);
    } else if (request.method !== 'GET' && request.method !== 'HEAD') {
      response = Response.json({error:'Method not allowed'}, {status:405,headers:{Allow:'GET, HEAD'}});
    } else if (url.pathname === '/api/health') {
      response = Response.json({status:'ok',storage:configured(env)?'server':'device',accountSync:false,payments:false},{headers:{'Cache-Control':'no-store'}});
    } else if (url.pathname.startsWith('/api/')) {
      response = Response.json({error:'Not found'}, {status:404});
    } else if (url.pathname.startsWith('/media/')) {
      // Only pre-published, public artwork is exposed; user files are never served by this route.
      const key=url.pathname.slice('/media/'.length);
      if(!env.MEDIA || !/^public\/[a-zA-Z0-9/_-]+\.(png|webp|avif)$/.test(key)) response=new Response('Not found',{status:404});
      else {
        const object=await env.MEDIA.get(key);
        if(!object) response=new Response('Not found',{status:404});
        else response=new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':key.endsWith('.png')?'image/png':key.endsWith('.avif')?'image/avif':'image/webp','Cache-Control':'public, max-age=3600','ETag':object.httpEtag}});
      }
    } else response = await env.ASSETS.fetch(request);
    const secured=new Response(request.method==='HEAD'?null:response.body,response);
    for(const [name,value] of Object.entries(securityHeaders)) secured.headers.set(name,value);
    return secured;
  }
} satisfies ExportedHandler<Env>;
