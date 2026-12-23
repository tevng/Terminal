const {test}=require('node:test'),assert=require('node:assert/strict');
const {visibleEntries}=require('../src/file-sort.cjs');
test('file view filters dotfiles and sorts real creation timestamps with unknown dates last',()=>{
 const entries=[{name:'.hidden',directory:false,created:3},{name:'z10',directory:false,created:null},{name:'z2',directory:false,created:2},{name:'a',directory:true,created:1},{name:'b',directory:false,created:4}];
 assert.deepEqual(visibleEntries(entries).map(e=>e.name),['a','b','z2','z10']);
 assert.deepEqual(visibleEntries(entries,{sort:'created',descending:true}).map(e=>e.name),['a','b','z2','z10']);
 assert.equal(visibleEntries(entries,{hidden:true}).length,5);
 assert.equal(entries[0].name,'.hidden');
});
