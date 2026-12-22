import test from 'node:test';
import assert from 'node:assert/strict';
import {searchProducts,compactText,editsWithin} from '../lib/pos-search.js';

const list=[
 {id:'rb',name:'Red Bull',category:'Drinks'},
 {id:'rbs',name:'Red Bull Sugar Free',category:'Drinks'},
 {id:'kb',name:'Kinder Bueno',category:'Chocolate'},
 {id:'nc',name:'Nescafe/Coffee/Tea/Hot Chocolate',category:'Coffee'},
 {id:'w',name:'Water 0.5 L',category:'Drinks'},
 {id:'el',name:'Gatorade',category:'Electrolytes'}
];
const ids=q=>searchProducts(list,q).items.map(p=>p.id);

test('ignores capitals, spaces and punctuation',()=>{
 assert.equal(compactText(' Red-Bull '),'redbull');
 for(const q of ['RedBull','redbull','red bull','RED BULL','Red-Bull'])assert.deepEqual(ids(q),['rb','rbs'],q);
 assert.equal(searchProducts(list,'RedBull').close,false);
 assert.deepEqual(ids('bull sugar'),['rbs']);
 assert.deepEqual(ids('nescafe'),['nc']);
 assert.deepEqual(ids('electrolytes'),['el'],'category still searches');
});

test('half-typed names still match exactly',()=>{
 for(const [q,want] of [['redbul','rb'],['red bul','rb'],['buen','kb'],['gatorad','el']])assert.equal(searchProducts(list,q).items[0]?.id,want,q);
});

test('small typos show the closest products',()=>{
 for(const [q,want] of [['kindr','kb'],['nescafee','nc'],['Kinder Beuno','kb'],['redbulll','rb'],['gatoraid','el']]){
  const r=searchProducts(list,q);
  assert.equal(r.close,true,q);
  assert.equal(r.items[0]?.id,want,q);
 }
 assert.equal(editsWithin('redbul','redbullsugarfree'),0);
});

test('short or unrelated text does not guess',()=>{
 assert.deepEqual(ids('xyz'),[]);
 assert.deepEqual(ids('pizza'),[]);
 assert.deepEqual(ids(''),[]);
});
