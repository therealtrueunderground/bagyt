import test from 'node:test';
import assert from 'node:assert/strict';
import { freeReply, lessonsAbout, moreReply, quickQuestions, quickReply } from '../packages/workspace/src/guide-phone-core.ts';
import { dictate } from '../packages/workspace/src/guide-voice.ts';

const moon = (locale, more = {}) => ({ locale, section: 'lesson', taskId: 'moon-phases', lesson: 'x', assessed: true, attempts: 0, ...more });
const ids = (question, locale) => lessonsAbout(question, locale).map(lesson => lesson.id);

test('a whole question finds its lesson in both languages', () => {
  for (const [locale, question, id] of [
    ['ru', 'почему луна иногда бывает тонкой', 'moon-phases'], ['ru', 'Почему вес на Луне меньше?', 'moon-weight'], ['ru', 'как выбрать резистор', 'choose-resistor'],
    ['ru', 'сколько раз повторяется цикл', 'loop-total'], ['kk', 'ай неге кейде жіңішке болады', 'moon-phases'], ['kk', 'салмақ айда неге аз', 'moon-weight'], ['kk', 'тұз қайда кетті', 'evaporate-salt'],
  ]) assert.equal(ids(question, locale)[0], id, question);
  assert.deepEqual(ids('как работает датчик', 'ru').sort(), ['sensor-sampling', 'sensor-threshold'], 'two that fit equally are both offered');
});

test('a question about nothing here names no lesson', () => {
  for (const question of ['', '???', 'привет', 'кто такой Пушкин', 'какая завтра погода', 'почему', 'помоги мне это сделать']) assert.deepEqual(ids(question, 'ru'), [], question);
});

test('quick questions follow the screen and do not repeat one answer', () => {
  for (const locale of ['ru', 'kk']) {
    const reading = moon(locale), answers = quickQuestions(reading).map(q => quickReply(reading, q).text);
    assert.equal(new Set(answers).size, answers.length);
    const wrong = moon(locale, { work: { task: 't', answer: '2', status: 'incorrect', tries: 1, earlier: [], slip: 'Проверь единицу.' } });
    assert.equal(quickQuestions(wrong)[0].id, 'slip');
    assert.equal(quickReply(wrong, quickQuestions(wrong)[0]).text, 'Проверь единицу.');
  }
});

test('a hint has three steps and then stops', () => {
  const context = moon('ru');
  let reply = quickReply(context, quickQuestions(context)[0]);
  const seen = [reply.text];
  while ((reply = moreReply(context, reply.turn))) seen.push(reply.text);
  assert.equal(new Set(seen).size, 3);
});

test('another lesson is offered as a card, an unknown question is called unknown', () => {
  const context = moon('ru');
  const other = freeReply(context, 'почему вес на луне меньше');
  assert.equal(other.lessons[0].id, 'moon-weight');
  assert.equal(other.turn, undefined);
  assert.match(freeReply(context, 'кто такой Пушкин').text, /^Готового ответа на этот вопрос у меня нет/);
  assert.doesNotMatch(freeReply(context, 'почему луна бывает тонкой').text, /Готового ответа/);
});

test('dictation gives words on the way, keeps them after a sudden end and stays one-shot without a listener', () => {
  let speech;
  class Engine { constructor() { speech = this; } start() {} abort() {} get processLocally() { return true; } set processLocally(_) {} }
  const row = (transcript, isFinal) => Object.assign([{ transcript }], { isFinal }), log = [];
  dictate(Engine, 'ru-RU', text => log.push(['done', text]), reason => log.push(['fail', reason]), text => log.push(['part', text]));
  assert.equal(speech.interimResults, true);
  speech.onresult({ results: [row('почему', false)] });
  speech.onresult({ results: [row('почему луна', false)] });
  speech.onend();
  assert.deepEqual(log, [['part', 'почему'], ['part', 'почему луна'], ['done', 'почему луна']]);
  log.length = 0;
  dictate(Engine, 'ru-RU', text => log.push(['done', text]), reason => log.push(['fail', reason]));
  assert.equal(speech.interimResults, false);
  speech.onend();
  assert.deepEqual(log, [['fail', 'empty']]);
});
