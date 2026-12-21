import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
let assets=readdirSync('dist/assets').map(x=>'./assets/'+x);
let version=createHash('sha256').update(assets.join('|')).digest('hex').slice(0,12);
let sw=readFileSync('dist/sw.js','utf8').replace("'mecanica-shell-v1'",JSON.stringify('mecanica-shell-'+version)).replace("['./','./icon.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png']",JSON.stringify(['./','./icon.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png',...assets]));
writeFileSync('dist/sw.js',sw);
