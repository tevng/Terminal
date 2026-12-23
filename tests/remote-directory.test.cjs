const {test}=require('node:test'),assert=require('node:assert/strict');
const {reportedDirectory}=require('../src/remote-directory.cjs');
test('remote cwd reports decode OSC 7 and OSC 1337 paths and reject malformed hints',()=>{
 assert.equal(reportedDirectory('file://server/a%20space/%E4%B8%AD%E6%96%87'),'/a space/中文');
 assert.equal(reportedDirectory('CurrentDir=/test dir',1337),'/test dir');
 for(const hint of ['http://host/path','file://host/a%00b','file://host/%xx','file://user@host/path'])assert.equal(reportedDirectory(hint),null);
 assert.equal(reportedDirectory('CurrentDir=relative',1337),null);
});
