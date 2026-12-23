const {test}=require('node:test'),assert=require('node:assert/strict');
const {readerLink}=require('../electron/reader-links.cjs');
test('reader links accept web and remote paths while excluding executable protocols and local Windows paths',()=>{
 assert.equal(readerLink('https://example.com/a').kind,'web');assert.equal(readerLink('../folder/file.txt').path,'../folder/file.txt');assert.equal(readerLink('/a%20b/%E4%B8%AD%E6%96%87').path,'/a b/中文');assert.equal(readerLink('file://server/path').host,'server');assert.equal(readerLink('~/file').path,'~/file');
 for(const value of ['javascript:alert(1)','data:text/html,test','vscode://file/a','C:\\file','//host/path','file://server/a%00b','https://name:secret@server','/x\0'])assert.equal(readerLink(value),null,value);
});
