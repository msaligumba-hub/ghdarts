/* Runs the dart network off the main thread. Messages are answered in the order sent. */
importScripts('ort/ort.webgpu.min.js');
ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;
let session;
let queue=Promise.resolve();
onmessage=({data})=>{queue=queue.then(async()=>{
  try{
    session||=await ort.InferenceSession.create('model/darts.onnx',{executionProviders:['webgpu','wasm']});
    if(!data.input)return postMessage({});
    const out=await session.run({picture:new ort.Tensor('float32',data.input,[1,3,640,640])});
    const logits=out.heat.data.slice(0,160*160);   // the dart map is the first of five
    postMessage({logits},[logits.buffer]);
  }catch(e){postMessage({error:String(e.message||e)})}
})};
