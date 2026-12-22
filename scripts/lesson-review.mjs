// A sheet for the people who check lessons: a Kazakh speaker and a subject teacher.
//   node scripts/lesson-review.mjs engineering > engineering.csv
// Every text a learner can see, in both languages, with two empty columns for remarks.
import { courses } from '../packages/workspace/src/learning-catalog.mjs';

const course = courses.find(c => c.id === process.argv[2]);
if (!course) { console.error('Курсы: ' + courses.map(c => c.id).join(', ')); process.exit(64); }
const rows = [['Урок', 'Место', 'Русский', 'Қазақша', 'Язык: замечание', 'Предмет: замечание']];
const add = (lesson, place, text) => { if (text?.ru || text?.kk) rows.push([lesson.id, place, text.ru ?? '', text.kk ?? '', '', '']); };
for (const module of course.modules) for (const lesson of module.lessons) {
  add(lesson, 'Название', lesson.title); add(lesson, 'Зачем', lesson.why); add(lesson, 'Цель', lesson.goal);
  lesson.theory.forEach((text, i) => add(lesson, 'Объяснение ' + (i + 1), text));
  lesson.tasks.forEach((task, i) => [task, ...(task.variants ?? [])].forEach((version, v) => {
    const at = `Задание ${i + 1}${v ? `, повторение ${v}` : ''}: `;
    add(lesson, at + 'вопрос', version.prompt); add(lesson, at + 'подсказка', version.hint); add(lesson, at + 'разбор', version.explanation);
    if (!v) {
      for (const pair of task.pairs ?? []) add(lesson, at + 'пара ' + pair.id, pair.label);
      for (const o of task.options ?? []) { add(lesson, `${at}вариант ${o.id}${o.id === task.expected ? ' (верный)' : ''}`, o.label); add(lesson, `${at}вариант ${o.id}, почему нет`, o.why); }
    }
    for (const trap of version.traps ?? []) add(lesson, `${at}если ответ ${+trap.value.toFixed(4)}`, trap.hint);
  }));
  for (let i = 0; i < (lesson.coach?.ru.length ?? 0); i++) add(lesson, 'Помощник ' + (i + 1), { ru: lesson.coach.ru[i], kk: lesson.coach.kk[i] });
}
const cell = text => /[",;\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
process.stdout.write('\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n');
