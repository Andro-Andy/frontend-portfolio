// Source download links work even before connecting a remote repository.
// Minimal standards-compliant store-mode ZIP, implemented using Node built-ins.
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const files=[];
const ignore=new Set(['node_modules','dist','.git','source.zip','cv.pdf','portfolio-source.zip']);
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){if(ignore.has(item.name)||(item.name.startsWith('.')&&!['.github','.gitignore','.env.example'].includes(item.name)))continue;const path=resolve(dir,item.name);if(item.isDirectory())await walk(path);else if(item.isFile())files.push(path);}}
await walk(root);
const table=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(data){let c=0xffffffff;for(const byte of data)c=table[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const chunks=[],central=[];let offset=0,centralSize=0;
for(const path of files.sort()){const data=await readFile(path);const name=Buffer.from(relative(root,path).replaceAll('\\','/'));const crc=crc32(data);const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(33,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);chunks.push(local,name,data);
const cd=Buffer.alloc(46);cd.writeUInt32LE(0x02014b50);cd.writeUInt16LE(20,4);cd.writeUInt16LE(20,6);cd.writeUInt16LE(0x800,8);cd.writeUInt16LE(33,14);cd.writeUInt32LE(crc,16);cd.writeUInt32LE(data.length,20);cd.writeUInt32LE(data.length,24);cd.writeUInt16LE(name.length,28);cd.writeUInt32LE(offset,42);central.push(cd,name);centralSize+=cd.length+name.length;offset+=local.length+name.length+data.length;}
const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);await mkdir(resolve(root,'public'),{recursive:true});await writeFile(resolve(root,'public/source.zip'),Buffer.concat([...chunks,...central,end]));console.log('Source archive:',files.length,'files');
