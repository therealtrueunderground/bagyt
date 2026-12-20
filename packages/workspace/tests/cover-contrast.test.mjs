import assert from 'node:assert/strict';
import test from 'node:test';
import {contrastRatio, emptyPrint, isPrint, paper} from '../src/print-model.ts';

test('contrast matches opaque sRGB endpoints and is symmetric', () => {
  assert.equal(contrastRatio('#ffffff','#000000'),21);
  assert.equal(contrastRatio('#abcdef','#abcdef'),1);
  const dark=contrastRatio('#183e54',paper);
  const light=contrastRatio(paper,'#d0baa3');
  assert.equal(dark,contrastRatio(paper,'#183e54'));
  assert(dark>8 && light>1 && light<2);
});

test('observation and document version stay within the existing print schema', () => {
  const original={...emptyPrint(), title:'Жарық',note:'Кішкентай атау анық көрінді.'};
  assert.equal(isPrint(JSON.parse(JSON.stringify(original))),true);
  for(const value of [{...original,v:2},{...original,note:'А\nБ'},{...original,tiles:[1]},{...original,extra:true}]){
    assert.equal(isPrint(value),false);
  }
});
