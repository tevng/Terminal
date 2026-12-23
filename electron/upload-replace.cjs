const {randomUUID}=require('node:crypto');
const path=require('node:path').posix;
const call=(sftp,method,...args)=>new Promise((resolve,reject)=>sftp[method](...args,(error,value)=>error?reject(error):resolve(value)));
async function publishUpload(sftp,temp,target,replace){
 if(!replace)return call(sftp,'rename',temp,target);
 try {await call(sftp,'ext_openssh_rename',temp,target);return;}
 catch(error){if(error.code!==8&&!/not support|unsupported|is not a function/i.test(error.message))throw error;}
 // Standard SFTP v3 cannot rename over a file. Preserve the original until the
 // completed upload is published; retain the backup if rollback cannot succeed.
 const backup=path.join(path.dirname(target),'.terminal-backup-'+randomUUID());
 await call(sftp,'rename',target,backup);
 try {await call(sftp,'rename',temp,target);}
 catch(error){
   try{await call(sftp,'rename',backup,target);}
   catch(restore){throw new Error('Upload replacement failed; original file is preserved at '+backup+'. '+restore.message,{cause:error});}
   throw error;
 }
 await call(sftp,'unlink',backup);
}
module.exports={publishUpload};
