import test from 'node:test'
import assert from 'node:assert/strict'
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
