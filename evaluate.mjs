import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {cases} from './dist/cases.mjs';
import {check,combine} from './dist/check.mjs';
import {createModel} from './dist/model.mjs';

const [folder]=process.argv.slice(2);
if (!folder) throw Error('Provide the model directory as described in README.md');
const ort=await import('onnxruntime-web');
const predict=await createModel(ort,readFileSync(folder+'/mobilebert.onnx'),readFileSync(folder+'/vocab.txt','utf8'));
const script=`import json,sys
from grounded_checker import check_answer
print(json.dumps([check_answer(c['reference'],c['answer'])[0].verdict for c in json.load(sys.stdin)]))`;
const baseline=JSON.parse(execFileSync('python',['-c',script],{input:JSON.stringify(cases)}));
const results=[];
for (const [i,item] of cases.entries()) {
  const [r]=check(item.reference,item.answer).claims;
  const model=await predict(r.evidence,r.text);
  results.push({...item,baseline:baseline[i],rules:r.verdict,neural:model?.label??'unsupported',
    hybrid:combine(r,model).verdict});
}
for (const method of ['baseline','rules','neural','hybrid'])
  console.log(method,results.filter(r=>r[method]===r.expected).length,'/',cases.length);
writeFileSync('dist/results.json',JSON.stringify(results,null,2)+'\n');
