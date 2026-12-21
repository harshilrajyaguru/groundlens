// Evidence retrieval and policy checks share the same English normalization.
const aliases = new Map(Object.entries({
  customers:'customer', clients:'customer', client:'customer', refunds:'refund',
  returns:'return', requests:'request', days:'day', hours:'hour', weeks:'week',
  orders:'order', purchases:'purchase', cancellations:'cancellation', fees:'fee',
  can:'may', permitted:'allowed', required:'mandatory', takes:'take', costs:'cost',
  guaranteed:'guarantee', processed:'process', weekdays:'weekday'
}));
const ignored = new Set('a an the are is be do does of and but'.split(' '));
const negative = new Set(['no','not','never','without','non']);
const units = new Set(['day','hour','week','month','year','minute','%','$','€','£','₹']);
const words = text => (text.toLowerCase().replaceAll('’',"'")
  .replace(/\b(can't|cannot)\b/g,'can not').replace(/\bwon't\b/g,'will not')
  .replace(/n't\b/g,' not').replace(/\b(\d+),(\d{3})\b/g,'$1$2')
  .match(/\d+(?:\.\d+)?|[\p{L}]+|[%$€£₹<>≤≥+-]/gu) ?? [])
  .filter(w=>!ignored.has(w)).map(w=>aliases.get(w) ?? w);
const number = w => /^\d/.test(w);
const topic = w => !number(w) && !units.has(w) && !negative.has(w) &&
  !['may','must','will','within','business','calendar','all','only','any','if','unless','after','before','-'].includes(w);

export function splitClaims(text) {
  return text.split(/[\n;]+|(?<=[!?])\s+|(?<!\b[ap]\.m\.)(?<!\be\.g\.)(?<=\.)\s+|\s+(?:and|but)\s+(?=(?:[\p{L}]+\s+){1,4}(?:is|are|can|may|must|will|takes?|costs?|has|have)\b)/iu)
    .map(s=>s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'')).filter(s=>words(s).length);
}

function passage(text) {
  const tokens = words(text);
  return {text, tokens, terms:new Set(tokens)};
}

function closest(claim, policy) {
  let best = null, score = 0;
  for (const line of policy) {
    if (line.tokens.join(' ')===claim.tokens.join(' ')) return line;
    const common = [...claim.terms].filter(w=>line.terms.has(w));
    if (!common.some(topic)) continue;
    // Discount coincidental matches on numbers, modal verbs and units.
    const similarity = common.reduce((n,w)=>n+(topic(w)?3:1),0) /
      ([...claim.terms,...line.terms].reduce((n,w)=>n+(topic(w)?3:1),0));
    if (similarity > score) {
      best = line;
      score = similarity;
    }
  }
  return best;
}

function judge(claim, line) {
  if (!line) return ['unsupported','No policy sentence shares a relevant term.'];
  const a = claim.tokens, p = line.tokens;
  const same = (x,y)=>x.join(' ')===y.join(' ');
  if (same(a,p)) return ['supported','The policy matches this wording after normalization.'];
  if (a.filter(number).length>1 && same(a.filter(number).sort(),p.filter(number).sort()) &&
      !same(a.filter(number),p.filter(number)))
    return ['review','The same numbers appear in a different order. Check which item each amount belongs to.'];

  const shape = list=>list.filter(w=>!number(w) && !units.has(w) &&
    !['calendar','business','-'].includes(w) && !negative.has(w));
  const quantities = list=>list.filter(w=>number(w)||units.has(w)||['calendar','business'].includes(w));
  if (same(shape(a),shape(p))) {
    if (a.some(w=>negative.has(w)) !== p.some(w=>negative.has(w)) &&
        same(quantities(a),quantities(p))) {
      return ['contradicted','The answer reverses the policy’s positive or negative wording.'];
    }
    if (a.filter(number).length===1 && p.filter(number).length===1 &&
        !same(quantities(a),quantities(p))) {
      const describe = list => quantities(list).map(w =>
        ['day','hour','week','month','year','minute'].includes(w) && Number(list.find(number))!==1 ? w+'s' : w
      ).join(' ');
      const actual = describe(p), given = describe(a);
      const ambiguous = ['up','least','between'].some(w=>p.includes(w)) ||
        (p.includes('business') && !a.includes('calendar') && !a.includes('business'));
      return [ambiguous?'review':'contradicted','Check the stated quantity. Policy says “'+actual+'”, answer says “'+given+'”.'];
    }
  }
  if (p.includes('unused') && a.includes('used') && same(a.map(w=>w==='used'?'unused':w),p))
    return ['contradicted','The policy specifies unused items.'];
  const missing = [...line.terms].filter(w=>!claim.terms.has(w));
  const qualifier = missing.find(w=>['if','unless','only','except','premium','approved','unused','provided','business','receipt','until','after','before','within','without','non','up','least','under','over'].includes(w));
  if (qualifier) return ['review','The claim leaves out a possible restriction (“'+qualifier+'”). Check eligibility and scope.'];
  const extra = [...claim.terms].filter(w=>!line.terms.has(w));
  const overlap = [...claim.terms].filter(w=>line.terms.has(w) && topic(w));
  // An intact policy sentence followed by an extra promise has a supported part.
  if (overlap.length>=2 && a.join(' ').startsWith(p.join(' ')+' '))
    return ['partially_supported','The answer adds details beyond the matching policy statement.'];
  if (extra.some(w=>['always','guarantee','will','must','all','every','automatically'].includes(w)))
    return ['unsupported','The policy does not establish the stronger promise or scope.'];
  if (!extra.length) return ['review','Matching words can hide a changed relationship or a missing detail.'];
  return ['unsupported','The nearest sentence does not establish the whole claim.'];
}

export function check(reference, answer, required='') {
  const policy = splitClaims(reference).map(passage);
  const claims = splitClaims(answer).map(text=>{
    const claim = passage(text), line = closest(claim,policy);
    const [verdict,reason] = judge(claim,line);
    const unmatched = [...claim.terms].filter(w=>!line?.terms.has(w));
    return {text,verdict,reason,evidence:line?.text??null,unmatched,
      coverage:1-unmatched.length/claim.terms.size};
  });
  // Only a supported mention satisfies a reviewer-selected requirement.
  const missing = splitClaims(required).filter(fact=>!claims.some(c=>
    c.verdict==='supported' && words(c.text).join(' ')===words(fact).join(' ')));
  return {claims,missing};
}

export function combine(result, prediction) {
  if (!prediction) return result;
  const {label,score} = prediction;
  const updated = {...result,model:prediction};
  // Never let the model silently certify a paraphrase or override a fact conflict.
  if ((result.verdict==='unsupported' && label==='supported' && score>=0.8) ||
      (result.verdict==='supported' && label==='contradicted' && score>=0.8)) {
    updated.verdict='review';
    updated.reason='The model and rules disagree. Compare the wording with the policy.';
  }
  return updated;
}
