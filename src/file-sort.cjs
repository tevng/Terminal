function visibleEntries(entries,{hidden=false,sort='name',descending=false}={}) {
  const direction=descending?-1:1;
  return entries.filter(e=>hidden||!e.name.startsWith('.')).sort((a,b)=>{
    if(a.directory!==b.directory)return Number(b.directory)-Number(a.directory);
    let value=0;
    if(['created','modified','size'].includes(sort)) {
      const av=a[sort],bv=b[sort];if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;value=(av??0)-(bv??0);
    } else if(sort==='type') value=(a.name.includes('.')?a.name.split('.').pop():'').localeCompare(b.name.includes('.')?b.name.split('.').pop():'');
    return direction*(value||a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
  });
}
module.exports={visibleEntries};
