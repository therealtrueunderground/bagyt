import test from 'node:test'
import assert from 'node:assert/strict'
import {courses} from '../src/learning-catalog.mjs'
import {learnerWork} from '../src/learning-model.mjs'
import {aiConversation,aiFailure,aiInstructions,aiPresets,aiTopic} from '../src/guide-ai-core.ts'

test('AI tutor: topic follows the visible route, three presets per topic and language',()=>{
  assert.equal(aiTopic('studio','#studio/engineering'),'engineering')
  assert.equal(aiTopic('studio','#studio/engineering/scene'),'engineering')
  assert.equal(aiTopic('lunar','#lunar'),'space')
  assert.equal(aiTopic('studio','#studio/space/observations'),'space')
  assert.equal(aiTopic('studio','#studio/intelligence'),'intelligence')
  assert.equal(aiTopic('reading','#reading'),'reading')
  assert.equal(aiTopic('lesson','#learn/virtual-circuit'),'lesson')
  assert.equal(aiTopic('home',''),'general')
  for(const locale of ['ru','kk'])for(const topic of ['engineering','space','intelligence','reading','lesson','general']){
    const list=aiPresets(locale,topic)
    assert.equal(list.length,3)
    assert.equal(new Set(list).size,3)
    assert(list.every(q=>q.length>8&&q.length<=120&&q.endsWith('?')),topic)
  }
})

test('AI tutor: instructions direct instead of solving and share only coarse context',()=>{
  const ru=aiInstructions({locale:'ru',section:'studio',selected:'Ключ',goal:'Собрать линию',issue:'Привод выключен',
    project:'Секретный проект',excerpt:'Длинный отрывок книги',lesson:'Урок 1'},'engineering')
  assert.match(ru,/Bagyt AI/)
  assert.match(ru,/направляешь ученика/)
  assert.match(ru,/Не давай готовый ответ/)
  assert.match(ru,/Не говори прямо «ты ошибся»/)
  assert.match(ru,/Отвечай на русском/)
  assert.match(ru,/Ученик выбрал: Ключ/)
  assert.match(ru,/Привод выключен/)
  for(const secret of ['Секретный проект','Длинный отрывок','Урок 1'])assert(!ru.includes(secret),secret)
  assert.match(aiInstructions({locale:'kk',section:'reading'},'reading'),/казахском/)
  assert(aiInstructions({locale:'ru',section:'x',goal:'я'.repeat(9000)},'general').length<=6000)
})

test('AI tutor: conversation is bounded and always starts and ends with the learner',()=>{
  assert.deepEqual(aiConversation([],'  Почему?  '),[{role:'user',text:'Почему?'}])
  const long=Array.from({length:20},(_,i)=>({role:i%2?'assistant':'user',text:'m'+i}))
  const out=aiConversation(long,'q')
  assert(out.length<=12)
  assert.equal(out[0].role,'user')
  assert.deepEqual(out.at(-1),{role:'user',text:'q'})
  assert.equal(aiConversation([],'я'.repeat(900))[0].text.length,500)
})

test('AI tutor: host error codes are recognised for logging',()=>{
  assert.equal(aiFailure('auth'),'auth')
  assert.equal(aiFailure(new Error('rate')),'rate')
  assert.equal(aiFailure({}),'unknown')
})

test('AI tutor: in a lesson it sees the task, the answer and the likely slip, but never the key',()=>{
  const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons)),task=(l,t)=>lessons.find(x=>x.id===l).tasks.find(x=>x.id===t)
  const find=task('choose-resistor','find-resistance')
  const work=learnerWork(find,{attempts:[{value:'100',status:'incorrect'},{value:'0,3',status:'incorrect'}]},'0,3','ru')
  assert.deepEqual([work.status,work.tries,work.earlier],['incorrect',2,['100']])
  const text=aiInstructions({locale:'ru',section:'lesson',work},'lesson')
  assert.match(text,/«0,3»/);assert.match(text,/разделил на миллиамперы/);assert.match(text,/Не называй верный ответ/)
  assert.equal(aiPresets('ru','lesson',work)[0],'Почему мой ответ не подошёл?')
  assert.equal(aiPresets('ru','lesson')[0],'С чего начать эту задачу?')
  assert.equal(learnerWork(task('sorter-observation','chain'),undefined,'["measure","act",""]','ru').answer,'Датчик → Измеряет коробку; Правило → Поворачивает коробку в лоток; Сортировщик → —')
  for(const l of lessons)for(const t of l.tasks)for(const locale of ['ru','kk']){
    const seen=JSON.stringify(learnerWork(t,undefined,'',locale))
    assert(!seen.includes(t.explanation[locale]),l.id+'/'+t.id)
    assert(aiInstructions({locale,section:'lesson',work:learnerWork(t,undefined,'я'.repeat(4000),locale)},'lesson').length<=6000)
  }
})
