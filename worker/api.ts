import pg from 'pg';
import { freshSave, readSave } from '../src/save.ts';
import { transition, CommandError, type Envelope } from '../src/protocol.ts';
import { cookieToken, signSession, verifySession, sessionCookie } from './session.ts';
export interface ApiEnv { HYPERDRIVE?: Hyperdrive; SESSION_SECRET?: string; API_RATE_LIMITER?: RateLimit; MEDIA?: R2Bucket }
export function configured(env:ApiEnv){return !!(env.HYPERDRIVE&&env.SESSION_SECRET&&env.SESSION_SECRET.length>=32&&env.API_RATE_LIMITER&&env.MEDIA);}
export async function api(request:Request,env:ApiEnv):Promise<Response>{
 const path=new URL(request.url).pathname;
 if(!configured(env))return Response.json({error:'계정 저장 연결을 준비하고 있어요.'},{status:503});
 if(!['/api/state','/api/action','/api/garden-file'].includes(path))return Response.json({error:'Not found'},{status:404});
 if((path!=='/api/action'&&request.method!=='GET')||(path==='/api/action'&&request.method!=='POST'))return Response.json({error:'Method not allowed'},{status:405});
 if(request.method==='POST'&&(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Sec-Fetch-Site')==='cross-site'))return Response.json({error:'요청 출처를 확인할 수 없어요.'},{status:403});
 const rate=await env.API_RATE_LIMITER!.limit({key:'orchard:'+ (request.headers.get('CF-Connecting-IP')??'local')});
 if(!rate.success)return Response.json({error:'잠깐 쉬었다 다시 해주세요.'},{status:429,headers:{'Retry-After':'60'}});
 const verified=await verifySession(cookieToken(request),env.SESSION_SECRET!);
 if((request.method==='POST'||path==='/api/garden-file')&&!verified)return Response.json({error:'저장 상태를 먼저 불러와 주세요.'},{status:401});
 const player=verified??crypto.randomUUID(),headers=new Headers({'Cache-Control':'no-store'});
 if(!verified)headers.set('Set-Cookie',sessionCookie(await signSession(player,env.SESSION_SECRET!)));
 let body:{revision:number;requestId:string;command:unknown}|null=null;
 if(request.method==='POST'){
  if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return Response.json({error:'JSON 요청이 필요해요.'},{status:415});
  const reader=request.body?.getReader();let text='',length=0;const decoder=new TextDecoder();
  if(reader){while(true){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.byteLength;if(length>16000){await reader.cancel();return Response.json({error:'요청이 너무 커요.'},{status:413});}text+=decoder.decode(chunk.value,{stream:true});}text+=decoder.decode();}
  try{body=JSON.parse(text);}catch{return Response.json({error:'요청을 확인해 주세요.'},{status:400});}
  if(!body||!Number.isSafeInteger(body.revision)||body.revision<0||typeof body.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(body.requestId))return Response.json({error:'요청 상태를 확인해 주세요.'},{status:400});
 }
 const client=new pg.Client({connectionString:env.HYPERDRIVE!.connectionString,query_timeout:10000,connectionTimeoutMillis:8000});
 try{
  await client.connect();await client.query('BEGIN');
  await client.query('INSERT INTO orchard_players(id,state) VALUES($1,$2::jsonb) ON CONFLICT(id) DO NOTHING',[player,JSON.stringify(freshSave())]);
  const row=(await client.query('SELECT state,revision,last_request_id,last_result,garden_key FROM orchard_players WHERE id=$1 FOR UPDATE',[player])).rows[0];
  const state=readSave(JSON.stringify(row.state));
  if(path==='/api/garden-file'){await client.query('COMMIT');if(!row.garden_key)return Response.json({error:'정원 배치를 먼저 저장해 주세요.'},{status:404,headers});const file=await env.MEDIA!.get(row.garden_key);if(!file)return Response.json({error:'백업을 찾을 수 없어요.'},{status:404,headers});headers.set('Content-Type','application/json');headers.set('Content-Disposition','attachment; filename="little-orchard-garden.json"');return new Response(file.body,{headers});}
  if(!body){await client.query('COMMIT');return Response.json({state,revision:row.revision} satisfies Envelope,{headers});}
  if(row.last_request_id===body.requestId&&row.last_result){await client.query('COMMIT');return Response.json(row.last_result,{headers});}
  if(row.revision!==body.revision){await client.query('COMMIT');return Response.json({error:'다른 창의 진행을 불러왔어요. 다시 눌러 주세요.',state,revision:row.revision},{status:409,headers});}
  let result;
  try{result=transition(state,body.command,()=>crypto.randomUUID());}catch(e){await client.query('ROLLBACK');if(e instanceof CommandError)return Response.json({error:e.message,state,revision:row.revision},{status:e.status,headers});throw e;}
  const envelope:Envelope={...result,revision:row.revision+1};
  let gardenKey=row.garden_key;
  if((body.command as {type?:string})?.type==='layout'){gardenKey=`gardens/${player}/${envelope.revision}.json`;await env.MEDIA!.put(gardenKey,JSON.stringify({version:1,theme:result.state.theme,placements:result.state.placements}),{httpMetadata:{contentType:'application/json'}});}
  if(result.award?.first)await client.query('INSERT INTO orchard_completions(player_id,level,coins,stars) VALUES($1,$2,$3,3)',[player,result.award.level,30+result.award.level*5]);
  await client.query('UPDATE orchard_players SET state=$2::jsonb,revision=$3,last_request_id=$4,last_result=$5::jsonb,garden_key=$6,updated_at=now() WHERE id=$1',[player,JSON.stringify(result.state),envelope.revision,body.requestId,JSON.stringify(envelope),gardenKey]);
  await client.query('COMMIT');return Response.json(envelope,{headers});
 }catch{
  try{await client.query('ROLLBACK');}catch{/* Connection may not exist. */}
  return Response.json({error:'저장 연결이 잠시 어려워요. 잠시 후 다시 확인해 주세요.'},{status:503,headers:{'Cache-Control':'no-store'}});
 }finally{try{await client.end();}catch{/* No credential details in logs or responses. */}}
}
