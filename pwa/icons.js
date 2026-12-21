import {deflateSync} from 'node:zlib';
import {writeFileSync,mkdirSync} from 'node:fs';
const crc=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
const chunk=(t,b)=>{let n=Buffer.alloc(4),z=Buffer.alloc(4),k=Buffer.from(t);n.writeUInt32BE(b.length);z.writeUInt32BE(crc(Buffer.concat([k,b])));return Buffer.concat([n,k,b,z]);};
const poly=[[38,140],[38,52],[60,52],[96,104],[132,52],[154,52],[154,140],[131,140],[131,91],[96,138],[61,91],[61,140]];
function inside(x,y){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){let [a,b]=poly[i],[d,e]=poly[j];if((b>y)!=(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c;}return c;}
mkdirSync('public',{recursive:true});
for(let n of [192,512]){let raw=Buffer.alloc(n*(n*4+1));for(let y=0;y<n;y++)for(let x=0;x<n;x++){let p=y*(n*4+1)+1+x*4;let c=inside(x*192/n,y*192/n)?[89,201,199]:[19,56,75];raw[p]=c[0];raw[p+1]=c[1];raw[p+2]=c[2];raw[p+3]=255;}let h=Buffer.alloc(13);h.writeUInt32BE(n);h.writeUInt32BE(n,4);h[8]=8;h[9]=6;writeFileSync('public/icon-'+n+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));}
