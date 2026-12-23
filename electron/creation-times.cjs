const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
async function creationTimes(client, paths) {
  const times = new Map();
  for (let i = 0; i < paths.length; i += 96) {
    const group = paths.slice(i, i + 96);
    if (group.join('').length > 60000) continue;
    const command = "LC_ALL=C stat --printf='%n\\0%W\\0' -- " + group.map(quote).join(' ');
    const output = await new Promise(resolve => {
      let stream, size=0, chunks=[], finished=false;
      const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);resolve(value);};
      const timer=setTimeout(()=>{stream?.destroy();finish('');},5000);timer.unref();
      client.exec(command,(error,channel)=>{
        if(error){finish('');return;}stream=channel;if(finished){channel.destroy();return;}
        channel.on('data',data=>{size+=data.length;if(size>8*1024*1024){channel.destroy();finish('');}else chunks.push(data);});
        channel.stderr.on('data',()=>{});channel.on('error',()=>finish(''));channel.on('close',()=>finish(Buffer.concat(chunks).toString('utf8')));
      });
    });
    const parts=output.split('\0');for(let j=0;j+1<parts.length;j+=2){const seconds=Number(parts[j+1]);if(group.includes(parts[j])&&Number.isFinite(seconds)&&seconds>0)times.set(parts[j],seconds);}
    // An SFTP-only account or a non-GNU stat cannot supply these timestamps.
    if(!output)break;
  }
  return times;
}
module.exports={creationTimes,quote};
