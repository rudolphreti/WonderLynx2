import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reconcile, saveExisting } from '../admin/activity-save.js';

const { createClient } = createRequire(new URL('../admin/package.json',import.meta.url))('@supabase/supabase-js');
const base = {id:'a',title:'ANTON-Lernfenster',description:'Original',visibility:'published',
  tags:['Digitales Lernen','Selbständigkeit','1. Klasse'],edit_version:1};

test('a stale ANTON form accepts an already saved title and only updates new edits', () => {
  const current = {...base,title:'ANTON',app_ids:['app'],steps:'Neu',edit_version:2};
  assert.deepEqual(reconcile(base,current,{title:'ANTON'}),{changes:{},conflicts:[]});
  assert.deepEqual(reconcile(base,current,{title:'ANTON',description:'Edit'}),
    {changes:{description:'Edit'},conflicts:[]});
  assert.deepEqual(reconcile(base,current,{title:'Mein ANTON'}).conflicts,['title']);
});

test('grade changes coexist with text tags, but incompatible selections need review', () => {
  const tags = ['Digitales Lernen','2. Klasse'];
  const current = {...base,tags};
  assert.deepEqual(reconcile(base,current,{tags:[...base.tags.slice(0,2),'3. Klasse']}).conflicts,['tags']);
  assert.deepEqual(reconcile(base,{...base,tags:[...base.tags,'App']},{tags:[...base.tags,'2. Klasse']}),
    {changes:{tags:['Digitales Lernen','Selbständigkeit','App','1. Klasse','2. Klasse']},conflicts:[]});
});

test('publishing an unseen revision or saving across a visibility change requires review', () => {
  const draft = {...base,visibility:'draft'};
  assert.deepEqual(reconcile(draft,{...draft,steps:'Unreviewed'},{visibility:'published'}).conflicts,['steps']);
  assert.deepEqual(reconcile(draft,base,{description:'Edit'}).conflicts,['visibility']);
});

test('a race between read and write retries only compatible edits and never leaks prose into URLs', async () => {
  for (const clash of [false,true]) {
    let count = 0, current = {...base};
    const client = createClient('https://example.test','test',{auth:{persistSession:false,autoRefreshToken:false},
      global:{fetch:async(url,request)=>{
        const endpoint = new URL(url);
        assert.equal(endpoint.hostname,'example.test');
        assert.equal(endpoint.searchParams.get('id'),'eq.a');
        assert.ok(!endpoint.href.includes('Original') && !endpoint.href.includes('Edit'));
        if (request.method==='GET') return Response.json(current);
        assert.equal(request.method,'PATCH');
        assert.equal(endpoint.searchParams.get('edit_version'),'eq.'+current.edit_version);
        assert.deepEqual(JSON.parse(request.body),{description:'Edit'});
        count++;
        if (count === 1) {
          current = {...current,edit_version:2,[clash?'description':'title']:'Concurrent'};
          return Response.json({code:'PGRST116',message:'no match'},{status:406});
        }
        return Response.json({...current,description:'Edit',edit_version:3});
      }}});
    const save = saveExisting(client,base,{description:'Edit'});
    if (clash) {
      await assert.rejects(save,err=>err.code==='WL_CONFLICT' && err.current.description==='Concurrent');
      assert.equal(count,1);
    } else {
      const row = await save;
      assert.equal(row.title,'Concurrent');
      assert.equal(row.description,'Edit');
      assert.equal(count,2);
    }
  }
});

test('trip updates require review when publishing or editing a changed route', () => {
  const old = {...base,visibility:'draft',trip:{km:3}};
  const current = {...old,trip:{km:4}};
  assert.deepEqual(reconcile(old,current,{visibility:'published'}).conflicts,['trip']);
  assert.deepEqual(reconcile(old,current,{trip:{km:5}}).conflicts,['trip']);
  assert.deepEqual(reconcile(old,current,{title:'Ausflug'}).changes,{title:'Ausflug'});
});
