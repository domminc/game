const COOKIE='__Host-orchard_session';
const bytes=(value:string)=>new TextEncoder().encode(value);
const b64=(value:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
async function key(secret:string){return crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function signSession(id:string,secret:string,now=Date.now()):Promise<string>{const body=`${id}.${Math.floor(now/1000)}`;return body+'.'+b64(await crypto.subtle.sign('HMAC',await key(secret),bytes(body)));}
export async function verifySession(token:string|undefined,secret:string,now=Date.now()):Promise<string|null>{
 if(!token)return null;const [id,time,sig,...extra]=token.split('.');
 if(extra.length||!id||!/^[a-f0-9-]{36}$/.test(id)||!/^\d{10,12}$/.test(time??'')||!/^[\w-]{43}$/.test(sig??''))return null;
 const age=Math.floor(now/1000)-Number(time);if(age< -60||age>365*86400)return null;
 try{const normalized=sig.replaceAll('-','+').replaceAll('_','/');const signature=Uint8Array.from(atob(normalized+'='.repeat((4-normalized.length%4)%4)),c=>c.charCodeAt(0));return await crypto.subtle.verify('HMAC',await key(secret),signature,bytes(`${id}.${time}`))?id:null;}catch{return null;}
}
export function sessionCookie(token:string){return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;}
export function cookieToken(request:Request){return request.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);}
