import {workspace_text} from "./workspace_i18n";
import {detect_binary_bytes} from "./file_language";

export type local_history_entry={id:string;timestamp:number;source:string;hash:string;size:number;file_path:string};
export type local_history_options={enabled:boolean;max_entries:number;merge_window:number;exclude:Record<string,boolean>;workspace_root?:string};
type history_modules={fs:any;path_api:any;crypto:any};
const identifier=/^[a-f0-9]{32}$/u;
/** Supports VS Code common glob: *, **, ?, character groups and flower brackets as alternatives. Paths always use slashes. */
export function history_glob_matches(pattern:string,path:string):boolean{
  let source="";
  for(let i=0;i<pattern.length;i++){
    const char=pattern[i];
    if(char==="*"){if(pattern[i+1]==="*"){i++;if(pattern[i+1]==="/"){i++;source+="(?:.*/)?";}else source+=".*";}else source+="[^/]*";}
    else if(char==="?")source+="[^/]";
    else if(char==="{"){const end=pattern.indexOf("}",i+1);if(end<0)source+="\\{";else{source+="(?:"+pattern.slice(i+1,end).split(",").map(part=>part.replace(/[.*+?^${}()|[\]\\]/gu,"\\$&")).join("|")+")";i=end;}}
    else if(char==="["){const end=pattern.indexOf("]",i+1);if(end<0)source+="\\[";else{source+="["+pattern.slice(i+1,end).replace(/^!/u,"^")+ "]";i=end;}}
    else source+=char.replace(/[.*+?^${}()|[\]\\]/gu,"\\$&");
  }
  try{return new RegExp("^"+source+"$","u").test(path.replaceAll("\\","/"));}catch{return false;}
}
/** Each record is independently atomic published; multiple windows do not share global index or the same snapshot file. */
export function create_local_history_store(modules:history_modules,directory:string,read_options:()=>local_history_options){
  const {path_api,crypto}=modules,fs=modules.fs.promises;
  const queues=new Map<string,Promise<unknown>>();
  const hash=(bytes:Uint8Array|string)=>crypto.createHash("sha256").update(bytes).digest("hex");
  const key=(path:string)=>{const value=path_api.resolve(path);return path_api.sep==="\\"?value.toLowerCase():value;};
  const bucket=(path:string)=>path_api.join(directory,hash(key(path)));
  const id=()=>crypto.randomBytes(16).toString("hex");
  async function read_snapshot(path:string){
    const handle=await fs.open(path,"r");try{
      const before=await handle.stat();if(!before.isFile())throw new Error(workspace_text("local_history_history_target_is_not_a_regular_file"));
      const buffer=new Uint8Array(before.size+1);let length=0;
      while(length<buffer.length){const read=await handle.read(buffer,length,buffer.length-length,length);if(!read.bytesRead)break;length+=read.bytesRead;}
      const after=await handle.stat();if(length!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs)throw new Error(workspace_text("local_history_file_changes_while_reading"));
      return buffer.slice(0,length);
    }finally{await handle.close();}
  }
  async function atomic_write(path:string,bytes:string|Uint8Array){
    const temporary=path+"."+id()+".tmp";let created=false;
    try{const handle=await fs.open(temporary,"wx",0o600);created=true;try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}await fs.rename(temporary,path);created=false;}
    finally{if(created)await fs.unlink(temporary).catch(()=>{});}
  }
  const json=async(path:string)=>JSON.parse(new TextDecoder().decode(await read_snapshot(path)));
  async function list(file_path:string):Promise<local_history_entry[]>{
    const dir=bucket(file_path);let names:string[];
    try{names=await fs.readdir(dir);}catch(error){if((error as any).code==="ENOENT")return [];throw error;}
    const result:local_history_entry[]=[];
    for(const name of names){if(!/^[a-f0-9]{32}\.json$/u.test(name))continue;
      try{const item=await json(path_api.join(dir,name));if(item.id+".json"!==name||!Number.isFinite(item.timestamp)||typeof item.source!=="string"||!Number.isSafeInteger(item.size)||item.size<0||!/^[a-f0-9]{64}$/u.test(item.hash))throw new Error(workspace_text("local_history_local_history_index_is_invalid"));result.push({...item,file_path});}
      catch(error){if((error as any).code!=="ENOENT")throw error;}
    }
    return result.sort((a,b)=>b.timestamp-a.timestamp||b.id.localeCompare(a.id));
  }
  const serialize=<T>(file_path:string,action:()=>Promise<T>):Promise<T>=>{
    const resource=key(file_path),previous=queues.get(resource)||Promise.resolve();
    const result=previous.catch(()=>{}).then(action);queues.set(resource,result);
    void result.finally(()=>{if(queues.get(resource)===result)queues.delete(resource);}).catch(()=>{});return result;
  };
  const excluded=(file_path:string,options:local_history_options)=>Object.entries(options.exclude).some(([pattern,enabled])=>enabled&&[
    file_path.replaceAll("\\","/"),options.workspace_root?path_api.relative(options.workspace_root,file_path).replaceAll("\\","/"):path_api.basename(file_path),
  ].some(path=>history_glob_matches(pattern,path)));
  async function remove(entry:local_history_entry){if(!identifier.test(entry.id))throw new Error(workspace_text("local_history_history_entry_is_invalid"));const dir=bucket(entry.file_path);await fs.unlink(path_api.join(dir,entry.id+".json")).catch((error:any)=>{if(error.code!=="ENOENT")throw error;});await fs.unlink(path_api.join(dir,entry.id+".data")).catch((error:any)=>{if(error.code!=="ENOENT")throw error;});}
  const record=(file_path:string,input:Uint8Array,source="File Saved",force=false)=>{
    if(!path_api.isAbsolute(file_path))return Promise.resolve(undefined);
    const options=read_options();if(!options.enabled||excluded(file_path,options)||detect_binary_bytes(input))return Promise.resolve(undefined);
    const bytes=input.slice();
    return serialize(file_path,async()=>{
      const entries=await list(file_path),digest=hash(bytes),previous=entries[0];
      if(previous?.hash===digest)return previous;
      const dir=bucket(file_path);await fs.mkdir(dir,{recursive:true});
      const entry:local_history_entry={id:id(),timestamp:Math.max(Date.now(),(previous?.timestamp||0)+1),source,hash:digest,size:bytes.byteLength,file_path};
      const resource = path_api.join(dir, "resource.json");
      const metadata = JSON.stringify({file_path: path_api.resolve(file_path)});
      try {
        await atomic_write(resource, metadata);
      } catch (error) {
        // Another window can publish this exact index while Windows denies our replacement.
        const failure = error as {code?: string; syscall?: string};
        if (failure.syscall !== "rename" || !["EPERM", "EBUSY"].includes(failure.code ?? "")) throw error;
        const published = await read_snapshot(resource).catch(() => undefined);
        if (!published || hash(published) !== hash(metadata)) throw error;
      }
      await atomic_write(path_api.join(dir,entry.id+".data"),bytes);
      try{await atomic_write(path_api.join(dir,entry.id+".json"),JSON.stringify(entry));}catch(error){await fs.unlink(path_api.join(dir,entry.id+".data")).catch(()=>{});throw error;}
      if(!force&&previous?.source===source&&entry.timestamp-previous.timestamp<options.merge_window*1000){await remove(previous);entries.shift();}
      for(const item of entries.slice(Math.max(0,options.max_entries-1)))await remove(item);
      return entry;
    });
  };
  async function read(entry:local_history_entry){
    if(!identifier.test(entry.id))throw new Error(workspace_text("local_history_history_entry_is_invalid"));
    const current=(await list(entry.file_path)).find(item=>item.id===entry.id);if(!current)throw new Error(workspace_text("local_history_history_entry_has_been_deleted_or_merged_please_refresh_and"));
    const bytes=await read_snapshot(path_api.join(bucket(entry.file_path),entry.id+".data"));
    if(bytes.length!==current.size||hash(bytes)!==current.hash)throw new Error(workspace_text("local_history_history_content_verification_failed"));return bytes;
  }
  async function resources(){
    let names:string[];try{names=await fs.readdir(directory);}catch(error){if((error as any).code==="ENOENT")return [];throw error;}
    const result:{file_path:string;timestamp:number}[]=[];
    for(const name of names){if(!/^[a-f0-9]{64}$/u.test(name))continue;try{
      const resource=await json(path_api.join(directory,name,"resource.json"));if(typeof resource.file_path!=="string"||!path_api.isAbsolute(resource.file_path)||hash(key(resource.file_path))!==name)throw new Error(workspace_text("local_history_local_history_file_identity_is_invalid"));
      const entries=await list(resource.file_path);if(entries.length)result.push({file_path:resource.file_path,timestamp:entries[0].timestamp});
    }catch(error){if((error as any).code!=="ENOENT")throw error;}}
    return result.sort((a,b)=>b.timestamp-a.timestamp);
  }
  async function capture(file_path:string,source="File Saved",force=false){
    const options=read_options();if(!options.enabled||excluded(file_path,options))return;
    const stat=await fs.stat(file_path);if(!stat.isFile())return;
    return record(file_path,await read_snapshot(file_path),source,force);
  }
  async function move(old_path:string,new_path:string,directory_move=false){
    if(!path_api.isAbsolute(old_path)||!path_api.isAbsolute(new_path))throw new Error(workspace_text("local_history_history_migration_path_is_invalid"));
    await Promise.all([...queues.values()]);
    const candidates=directory_move?(await resources()).map(item=>item.file_path):[old_path];
    for(const source of candidates){
      const relative=path_api.relative(old_path,source);if(directory_move&&(path_api.isAbsolute(relative)||relative===".."||relative.startsWith(".."+path_api.sep)))continue;
      const target=directory_move?path_api.join(new_path,relative):new_path;
      if(key(source)===key(target)){if((await list(source)).length)await atomic_write(path_api.join(bucket(source),"resource.json"),JSON.stringify({file_path:target}));continue;}
      await serialize(source,()=>serialize(target,async()=>{
        const entries=await list(source);if(!entries.length)return;
        const dir=bucket(target);await fs.mkdir(dir,{recursive:true});
        await atomic_write(path_api.join(dir,"resource.json"),JSON.stringify({file_path:target}));
        for(const entry of entries){const bytes=await read(entry);await atomic_write(path_api.join(dir,entry.id+".data"),bytes);await atomic_write(path_api.join(dir,entry.id+".json"),JSON.stringify({...entry,file_path:target}));await remove(entry);}
      }));
    }
  }
  return {record,list,read,resources,capture,remove,move,hash,read_snapshot,flush:()=>Promise.all([...queues.values()])};
}
export type local_history_store=ReturnType<typeof create_local_history_store>;
