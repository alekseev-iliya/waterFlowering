let database;
function openPhotos() {
  database ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open('waterflowering-photos',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  }).catch(error=>{database=undefined;throw error;});
  return database;
}

async function photoRequest(mode, operation) {
  const db=await openPhotos();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('photos',mode);
    const request=operation(transaction.objectStore('photos'));
    transaction.oncomplete=()=>resolve(request.result);
    transaction.onabort=()=>reject(transaction.error);
  });
}

export const getPhoto=id=>photoRequest('readonly',store=>store.get(id));
export const savePhoto=(id,blob)=>photoRequest('readwrite',store=>store.put(blob,id));
export const deletePhoto=id=>photoRequest('readwrite',store=>store.delete(id));

export async function compressPhoto(file) {
  if(file.size>20*1024*1024) throw new Error('Файл больше 20 МБ');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    const scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const jpeg=quality=>new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    const photo=await jpeg(.78);
    if(!photo) throw new Error('Не удалось обработать фото');
    return photo;
  } finally { URL.revokeObjectURL(url); }
}

export function photoDataUrl(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
