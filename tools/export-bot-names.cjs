const fs=require('node:fs'),path=require('node:path');
const {NAME_COUNT,nameAt}=require('../bot-names.cjs');
const target=path.resolve(__dirname,'../BOT-NAMES.txt');
fs.writeFileSync(target,Array.from({length:NAME_COUNT},(_,index)=>nameAt(index)).join('\n')+'\n');
console.log(`Exported ${NAME_COUNT.toLocaleString('en-US')} bot names to BOT-NAMES.txt`);
