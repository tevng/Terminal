const {test}=require('node:test'),assert=require('node:assert/strict');
const {PassThrough}=require('node:stream');
const {creationTimes,quote}=require('../electron/creation-times.cjs');
test('creation metadata safely quotes arbitrary Linux names and parses birthtime without using ctime',async()=>{
 const paths=["/a/quote'$(touch bad)",'/a/new\nline'];let command;
 const client={exec:(value,cb)=>{command=value;const channel=new PassThrough();channel.stderr=new PassThrough();cb(null,channel);setImmediate(()=>{channel.write(paths[0]+'\0'+'1234\0'+paths[1]+'\0'+'0\0');channel.emit('close');});}};
 const result=await creationTimes(client,paths);assert.equal(result.get(paths[0]),1234);assert.equal(result.has(paths[1]),false);assert.ok(command.endsWith(paths.map(quote).join(' ')));assert.ok(command.includes("--printf='%n\\0%W\\0' -- "));
});
test('SFTP-only servers gracefully omit creation timestamps',async()=>{assert.equal((await creationTimes({exec:(_cmd,cb)=>cb(Error('Not allowed'))},['/a'])).size,0);});
