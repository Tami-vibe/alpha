import { mkdtemp, mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const swapScript=resolve(dirname(fileURLToPath(import.meta.url)),'../../../../../scripts/atomic-directory-swap.py');
/** Validate a complete candidate, exchange directories in one OS operation, retain one rollback release. */
export async function atomicPublication(destination:string,prepare:(stage:string)=>Promise<void>,validate:(stage:string)=>Promise<void>,afterCommit?:()=>Promise<void>){
  await mkdir(dirname(destination),{recursive:true});
  const stage=await mkdtemp(resolve(dirname(destination),'.pulse-candidate-'));
  let exchanged=false,committed=false;
  try{
    await prepare(stage);await validate(stage);
    let exists=true;try{await stat(destination);}catch{exists=false;}
    if(exists){execFileSync('python3',[swapScript,stage,destination],{stdio:'pipe'});exchanged=true;}else{await rename(stage,destination);}
    committed=true;
    if(afterCommit)await afterCommit();
    if(exchanged){const backup=resolve(dirname(destination),'.pulse-previous');await rm(backup,{recursive:true,force:true});await rename(stage,backup);}
  }catch(error){
    if(committed&&exchanged){execFileSync('python3',[swapScript,stage,destination],{stdio:'pipe'});}
    else if(committed){await rm(destination,{recursive:true,force:true});}
    throw error;
  }finally{await rm(stage,{recursive:true,force:true});}
}
