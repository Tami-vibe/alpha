// This worker has its own restrictive connect-src. No project data or session is sent.
const byteLimit=8*1024*1024
async function download(link){
  let url
  try{url=new URL(link)}catch{throw Error('Enter a complete HTTPS image link.')}
  if(!['https://raw.githubusercontent.com','https://upload.wikimedia.org'].includes(url.origin)||url.username||url.password)
    throw Error('Use a direct link from GitHub Raw or Wikimedia Uploads, or choose a file.')
  const response=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',mode:'cors',cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!response.ok)throw Error('The host could not provide this image. Try a file instead.')
  if(Number(response.headers.get('content-length'))>byteLimit)throw Error('Choose an image under 8 MiB.')
  const reader=response.body.getReader(),chunks=[]
  let length=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    length+=value.length
    if(length>byteLimit){await reader.cancel();throw Error('Choose an image under 8 MiB.')}
    chunks.push(value)
  }
  return new Blob(chunks)
}
function identify(bytes){
  const view=new DataView(bytes.buffer),n=bytes.length
  const check=(type,w,h)=>{
    if(!w||!h||w>8192||h>8192||w*h>12000000)throw Error('Choose a logo up to 12 megapixels and 8192 pixels per side.')
    return type
  }
  if(n>=33 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a && view.getUint32(8)===13 && view.getUint32(12)===0x49484452){
    for(let i=8;i+12<=n;i+=view.getUint32(i)+12){
      if(view.getUint32(i+4)===0x6163544c)throw Error('Choose a still PNG or JPEG logo.')
      if(view.getUint32(i+4)===0x49444154)break
    }
    return check('image/png',view.getUint32(16),view.getUint32(20))
  }
  if(n>4&&view.getUint16(0)===0xffd8){
    let i=2
    while(i+4<=n && bytes[i]===255){
      while(bytes[i]===255)i++
      const marker=bytes[i++]
      if(marker===0xda || marker===0xd9 || i+2>n)break
      const size=view.getUint16(i)
      if(size<2 || i+size>n)break
      if([0xc0,0xc1,0xc2].includes(marker)&&size>=8)return check('image/jpeg',view.getUint16(i+5),view.getUint16(i+3))
      i+=size
    }
  }
  throw Error('Choose a valid still PNG or JPEG image.')
}
function removeMatte(image){
  const {data,width:w,height:h}=image,total=w*h
  const matches=i=>data[4*i+3]===255 && [0,1,2].every(k=>Math.abs(data[4*i+k]-data[k])<=12)
  if(![0,w-1,total-w,total-1].every(matches))return false
  // Only remove matching pixels connected to the border. Enclosed lettering stays intact.
  const stack=new Int32Array(total)
  let end=0
  const add=i=>{if(matches(i)){data[i*4+3]=0;stack[end++]=i}}
  for(let x=0;x<w;x++){add(x);add(total-w+x)}
  for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
  for(let j=0;j<end;j++){
    const i=stack[j]
    if(i%w)add(i-1)
    if(i%w<w-1)add(i+1)
    if(i>=w)add(i-w)
    if(i+w<total)add(i+w)
  }
  return end>0 && end<total
}
async function fitted(source,pixels){
  const {width:w,height:h,data}=pixels
  let left=w,right=-1,top=h,bottom=-1
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!data[(y*w+x)*4+3])continue
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  if(right<left)throw Error('This image is completely transparent.')
  const width=right-left+1,height=bottom-top+1
  for(let scale=Math.min(1,432/width,192/height);;scale*=0.75){
    const out=new OffscreenCanvas(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)))
    const ctx=out.getContext('2d');ctx.imageSmoothingQuality='high'
    ctx.drawImage(source,left,top,width,height,0,0,out.width,out.height)
    const blob=await out.convertToBlob({type:'image/png'})
    if(blob.size<=96000)return new FileReaderSync().readAsDataURL(blob)
  }
}
self.onmessage=async({data})=>{
  try{
    const file=data.file||await download(data.url)
    if(!file.size||file.size>byteLimit)throw Error('Choose a nonempty image under 8 MiB.')
    const bytes=new Uint8Array(await file.arrayBuffer()),type=identify(bytes)
    const bitmap=await createImageBitmap(new Blob([bytes],{type}))
    const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height))
    const canvas=new OffscreenCanvas(Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale)))
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const original=await fitted(canvas,pixels)
    let clean=''
    if(removeMatte(pixels)){ctx.putImageData(pixels,0,0);clean=await fitted(canvas,pixels)}
    self.postMessage({original,clean})
  }catch(e){
    self.postMessage({error:e instanceof TypeError?'The host could not share this image. Choose a file or another direct link.':e.message})
  }
}
