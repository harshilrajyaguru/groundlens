import {readFileSync} from 'node:fs';
import {check} from './dist/check.mjs';

const paths = process.argv.slice(2);
if (paths.length>3 || paths.length===1) {
  console.error('Usage: node cli.mjs [policy.txt answer.txt [required.txt]]');
  process.exitCode=1;
} else {
  try {
    const files = paths.length ? paths : ['examples/policy.txt','examples/answers/mixed.txt'];
    console.log(JSON.stringify(check(...files.map(path=>readFileSync(path,'utf8'))),null,2));
  } catch(error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
