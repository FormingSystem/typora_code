'use strict';
const child_process=require('node:child_process'),path=require('node:path'),tls=require('node:tls');
const {promisify}=require('node:util');
const {parse_proxy}=require('./workspace_network_configuration.cjs');

async function read_windows_proxy(signal){
 const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','reg.exe');
 const key='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
 const {stdout}=await promisify(child_process.execFile)(exe,['query',key],{windowsHide:true,timeout:8000,signal});
 const values={};
 for(const row of stdout.split(/\r?\n/)){
  const hit=/^\s*(ProxyEnable|ProxyServer|ProxyOverride)\s+REG_(?:DWORD|SZ)\s+(.+?)\s*$/i.exec(row);
  if(hit)values[hit[1].toLowerCase()]=hit[2];
 }
 return Number(values.proxyenable)===1?{server:values.proxyserver,bypass:values.proxyoverride}:{};
}

async function windows_roots(node_path,signal){
 if(typeof tls.getCACertificates==='function')return tls.getCACertificates('system');
 // Older Electron hosts use the same pinned Node runtime as the terminal.
 if(!node_path)return [];
 const script="process.stdout.write(JSON.stringify(require('node:tls').getCACertificates('system')))";
 const {stdout}=await promisify(child_process.execFile)(node_path,['-e',script],{
  windowsHide:true,timeout:15000,maxBuffer:16*1024*1024,signal,
  env:{SystemRoot:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE}
 });
 return JSON.parse(stdout);
}

function proxy_url(value,allow_auth){
 if(!value)return '';
 const address=value.includes('://')?value:'http://'+value;
 parse_proxy(address,allow_auth);
 return address;
}
function static_proxy(server=''){
 const result={http:'',https:''};
 for(const token of server.split(/[;\s]+/).filter(Boolean)){
  const split=token.indexOf('=');
  if(split===-1)result.http=result.https=proxy_url(token,false);
  else{
   const name=token.slice(0,split).toLowerCase();
   if(name==='http'||name==='https')result[name]=proxy_url(token.slice(split+1),false);
  }
 }
 return result;
}

function bypasses(rule,url,windows){
 const port=url.port||(url.protocol==='https:'?'443':'80');
 const match=/^(.+):(\d+)$/.exec(rule);
 if(match&&match[2]!==port)return false;
 const host=url.hostname;
 const pattern=match?match[1]:rule;
 if(pattern==='*')return true;
 if(!windows)return /^[*.]/.test(pattern)?host.endsWith(pattern.replace(/^\*/,'')):host===pattern;
 if(pattern==='<local>')return !/[.:]/.test(host);
 // Compare glob fragments literally. Proxy exceptions are not regular expressions.
 const parts=pattern.split('*');
 if(parts.length===1)return pattern===host;
 const first=parts.shift(),last=parts.pop();
 if(!host.startsWith(first)||!host.endsWith(last))return false;
 let offset=first.length;
 for(const part of parts){
  const index=host.indexOf(part,offset);
  if(index<0)return false;
  offset=index+part.length;
 }
 return offset<=host.length-last.length;
}

async function plugin_proxy(configuration,{signal,env=process.env,platform=process.platform,read_proxy=read_windows_proxy}){
 const mode=configuration.proxy_mode;
 let http='',https='',exceptions=[],windows_exceptions=[];
 if(mode==='manual'){
  http=configuration.http_proxy_url;https=configuration.https_proxy_url;
 }else if(mode==='environment'){
  const get=name=>(env[name]||env[name.toUpperCase()]||'').trim();
  const all=get('npm_config_proxy')||get('all_proxy');
  const plain=get('npm_config_http_proxy')||get('http_proxy');
  const secure=get('npm_config_https_proxy')||get('https_proxy');
  exceptions=(get('npm_config_no_proxy')||get('no_proxy')).toLowerCase().split(/[,\s]+/).filter(Boolean);
  if(plain||secure||all){
   http=proxy_url(plain||all,true);
   https=proxy_url(secure||all||plain,true);
  }else if(platform==='win32'){
   const {server,bypass}=await read_proxy(signal);
   ({http,https}=static_proxy(server));
   if(server&&bypass)windows_exceptions=bypass.toLowerCase().split(/[;\s]+/).filter(Boolean);
  }
 }
 const select=address=>{
  const url=new URL(address);
  if(exceptions.some(rule=>bypasses(rule,url,false))||windows_exceptions.some(rule=>bypasses(rule,url,true)))return '';
  return url.protocol==='https:'?https:http;
 };
 const no_proxy=[...exceptions,...windows_exceptions.filter(item=>item!=='<local>').map(item=>item.replace(/^\*\./,'.'))].join(',');
 return {select,http,https,no_proxy};
}
module.exports={plugin_proxy,windows_roots};
