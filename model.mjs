// Small English WordPiece tokenizer for the uncased MobileBERT vocabulary.
export function tokenize(text, vocab) {
  const normalized = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  const tokens = normalized.match(/[a-z0-9]+|[^\s]/gu) ?? [];
  return tokens.flatMap(token=>{
    if (token.length>100) return [100];
    const pieces=[];
    for (let start=0;start<token.length;) {
      let end=token.length;
      while (end>start && !vocab.has((start?'##':'')+token.slice(start,end))) end--;
      if (end===start) return [100];
      pieces.push(vocab.get((start?'##':'')+token.slice(start,end)));
      start=end;
    }
    return pieces;
  });
}

export async function createModel(ort, bytes, vocabulary) {
  const vocab=new Map(vocabulary.split(/\r?\n/).map((w,i)=>[w,i]));
  ort.env.wasm.numThreads=1;
  const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  return async (premise,hypothesis)=>{
    if (!premise) return null;
    const left=[101,...tokenize(premise,vocab),102];
    const ids=[...left,...tokenize(hypothesis,vocab),102];
    if (ids.length>512) return null;
    const tensor=data=>new ort.Tensor('int64',BigInt64Array.from(data,BigInt),[1,ids.length]);
    const feeds={
      input_ids:tensor(ids),
      token_type_ids:tensor(ids.map((_,i)=>Number(i>=left.length))),
      attention_mask:tensor(ids.map(()=>1))
    };
    const outputs=await session.run(Object.fromEntries(session.inputNames.map(k=>[k,feeds[k]])));
    const logits=Array.from(outputs[session.outputNames[0]].data);
    const peak=Math.max(...logits);
    const score=1/logits.reduce((sum,x)=>sum+Math.exp(x-peak),0);
    return {label:['supported','unsupported','contradicted'][logits.indexOf(peak)],score};
  };
}

export async function loadModel(progress) {
  const base='https://huggingface.co/Xenova/mobilebert-uncased-mnli/resolve/main/';
  const cdn='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  const fetchFile=async (path,expected)=>{
    const response=await fetch(base+path,{signal:AbortSignal.timeout(300000)});
    if (!response.ok) throw new Error('Model download failed');
    const reader=response.body.getReader();
    const chunks=[];
    let length=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      chunks.push(value);
      length+=value.length;
      if(path.endsWith('.onnx'))progress(Math.floor(100*length/26967165));
    }
    const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==expected)
      throw new Error('Model file changed');
    return bytes;
  };
  const [ort,bytes,vocab]=await Promise.all([
    import(cdn+'ort.wasm.min.mjs'),
    fetchFile('onnx/model_quantized.onnx','1dc36bc1f41b1d1da9e8f28f69f8dc6fa316410b2cde057756ddfb7083a48021'),
    fetchFile('vocab.txt','07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3')
  ]);
  ort.env.wasm.wasmPaths=cdn;
  return createModel(ort,bytes,new TextDecoder().decode(vocab));
}
