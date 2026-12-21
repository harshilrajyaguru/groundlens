import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {check, splitClaims, combine} from '../dist/check.mjs';
import {cases,scenarios} from '../dist/cases.mjs';
import {refundExample,revisedExample} from '../dist/demo.mjs';
import {tokenize} from '../dist/model.mjs';

const results=JSON.parse(readFileSync(new URL('../dist/results.json',import.meta.url)));
test('the original policy examples work in both implementations',()=>{
  const policy=readFileSync('examples/policy.txt','utf8');
  for(const [name,expected] of Object.entries({
    supported:['supported','supported'],unsupported:['unsupported'],
    in_between:['partially_supported'],contradicted:['contradicted'],off_topic:['unsupported']
  })){
    const answer=readFileSync('examples/answers/'+name+'.txt','utf8');
    assert.deepEqual(check(policy,answer).claims.map(c=>c.verdict),expected);
  }
});
test('saved evaluation matches the current policies, labels and rule predictions',()=>{
  assert.equal(cases.length,results.length);
  cases.forEach((item,i)=>{
    const [claim,...rest]=check(item.reference,item.answer).claims;
    assert.equal(rest.length,0);
    assert.equal(claim.verdict,results[i].rules);
    for(const key of Object.keys(item)) assert.equal(item[key],results[i][key]);
  });
});

test('known paraphrase misses stay visible',()=>{
  assert.deepEqual(results.filter(r=>r.rules!==r.expected).map(r=>r.answer),
    ['You need a receipt to return goods.','Orders ship within two days.']);
});

test('mixed answer cites the right policy and reports only the missing requirement',()=>{
  const {reference,answer,required}=scenarios[0];
  const {claims,missing}=check(reference,answer,required+' Shipping fees are not refundable.');
  assert.deepEqual(claims.map(c=>c.verdict),['supported','contradicted','partially_supported','unsupported']);
  assert.equal(claims[1].evidence,'Shipping fees are not refundable.');
  assert.deepEqual(missing,[required,'Shipping fees are not refundable.']);
  assert.deepEqual(check(reference,answer+' '+required,required).missing,[]);
});

test('negation stays local and adjacent deadlines cannot donate numbers',()=>{
  const policy='Returns take 5 days. Shipping takes 8 days. Shipping is not free.';
  const [a,b]=check(policy,'Returns take 8 days. Shipping takes 8 days.').claims;
  assert.equal(a.verdict,'contradicted');
  assert.equal(a.evidence,'Returns take 5 days.');
  assert.equal(b.verdict,'supported');
});

test('numeric order and changed subjects require inspection',()=>{
  for(const [source,answer] of [
    ['A plan costs $9 for 3 days.','A plan costs $3 for 9 days.'],
    ['Vendors pay customers.','Customers pay vendors.']
  ]) assert.equal(check(source,answer).claims[0].verdict,'review');
});

test('no fabricated citations for empty or irrelevant sources',()=>{
  assert.deepEqual(check('Anything.','  ').claims,[]);
  for(const policy of ['','Shipping takes 5 days.']){
    const [result]=check(policy,'Mars has moons.').claims;
    assert.equal(result.verdict,'unsupported');
    assert.equal(result.evidence,null);
  }
});

test('split independent clauses and preserve decimals and office hours',()=>{
  assert.deepEqual(splitClaims('Support runs 9 a.m. to 5 p.m. Eastern Time. Fees cost $1.50 and trials are free.'),
    ['Support runs 9 a.m. to 5 p.m. Eastern Time.','Fees cost $1.50','trials are free.']);
});

test('model disagreement triggers review without overruling a hard conflict',()=>{
  const prediction={label:'supported',score:0.95};
  assert.equal(combine({verdict:'unsupported'},prediction).verdict,'review');
  assert.equal(combine({verdict:'contradicted'},prediction).verdict,'contradicted');
  assert.equal(combine({verdict:'unsupported'},null).verdict,'unsupported');
});

test('WordPiece handles subwords and unknown tokens',()=>{
  assert.deepEqual(tokenize('Fees!',new Map([['fee',1],['##s',2]])),[1,2,100]);
});

test('default CLI returns usable JSON',()=>{
  const result=JSON.parse(execFileSync(process.execPath,['cli.mjs']));
  assert.deepEqual(result.claims.map(c=>c.verdict),['supported','contradicted','unsupported']);
});

test('the quick demo runs both replies against the same refund policy',()=>{
  assert.equal(refundExample.reference,revisedExample.reference);
  const {claims}=check(refundExample.reference,refundExample.answer);
  assert.deepEqual(claims.map(c=>c.verdict),['contradicted','supported','unsupported']);
  assert.match(claims[0].reason,/30 days/);
  assert.equal(claims[2].evidence,null);
  const revised=check(revisedExample.reference,revisedExample.answer);
  assert.deepEqual(revised.claims.map(c=>c.verdict),['supported','supported']);
});
