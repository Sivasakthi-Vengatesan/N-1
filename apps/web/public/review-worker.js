// One worker per investigation. Only this site's pinned files can supply weights.
import { env, pipeline } from './review-model/transformers.min.js';
const root = new URL('./review-model/', import.meta.url).href;
env.allowRemoteModels = false;
env.localModelPath = root;
env.backends.onnx.wasm.wasmPaths = root;
env.backends.onnx.wasm.numThreads = 1;
let encoder;

self.onmessage = async ({data: {context, choices}}) => {
  try {
    encoder ??= await pipeline('feature-extraction', 'minilm', {
      quantized: true,
      progress_callback(event) {
        if (event.status === 'progress' && event.file.endsWith('.onnx') && Number.isFinite(event.progress)) {
          self.postMessage({progress:Math.round(event.progress)});
        }
      },
    });
    // Mean-pooled, normalized MiniLM embeddings. Dot product equals cosine similarity.
    const vectors = await encoder([context, ...Object.values(choices)], { pooling:'mean', normalize:true });
    const [query,...options] = vectors.tolist();
    const scores = options.map(v=>v.reduce((sum,value,i)=>sum+value*query[i],0));
    if (!scores.length || !scores.every(Number.isFinite)) throw Error('Invalid model output');
    const index = scores.indexOf(Math.max(...scores));
    self.postMessage({code:Object.keys(choices)[index]});
  } catch (error) {
    self.postMessage({error:String(error)});
  }
};
