import React from 'react';
import {boundaryBudget,boundaryCases} from './learning-code.mjs';

export function CodePractice({locale,value,onChange,running,outcome,last,prompt}){
 const tr=(ru,kk)=>locale==='kk'?kk:ru;
 const result=outcome?.cases??(last?.value===value?last.rule?.cases:null);
 const boolean=b=>b?'true':'false';
 const runtime=running?'running':outcome?.status;
 const labels={
  running:tr('Проверяем выражение…','Өрнек тексеріліп жатыр…'),
  limit:tr('Проверка остановлена: превышен предел длины или числа шагов. Сократи выражение и запусти снова.','Өрнек ұзындығы не қадам саны шектен асты. Өрнекті қысқартып, қайта іске қос.'),
  timeout:tr('Проверка остановлена по времени. Черновик не сброшен, предыдущая попытка не заменена. Можно запустить снова.','Тексеру уақыт шегіне жетіп тоқтады. Жазған өрнегің мен алдыңғы талпынысың өзгерген жоқ. Қайта іске қоса аласың.'),
  unavailable:tr('Не удалось запустить отдельную проверку. Можно повторить; результат не записан.','Бөлек тексеруді іске қосу мүмкін болмады. Қайта байқап көр; нәтиже жазылмады.'),
 };
 const keepLast=last&&(last.value!==value||Object.hasOwn(labels,runtime));
 return <div className="lesson-code">
  <p>{tr('Вход: целое число x. Выход: true, если число не меньше 5; иначе false.','Кіріс: бүтін x саны. Шығыс: сан 5-тен кем болмаса true, әйтпесе false.')}</p>
  <p id="lesson-code-syntax">{tr('Одно сравнение: x, оператор и целое число. Например, x > 2. Это учебный язык выражений, не Python или JavaScript.',
   'Бір салыстыру жаз: x, оператор және бүтін сан. Мысалы, x > 2. Бұл оқу өрнектерінің тілі, Python немесе JavaScript емес.')}</p>
  <label htmlFor="lesson-code-editor">{prompt}</label>
  <textarea id="lesson-code-editor" data-learning-code aria-describedby="lesson-code-syntax lesson-code-limit" rows={4}
   spellCheck={false} autoCapitalize="off" autoCorrect="off" maxLength={boundaryBudget.draftChars} dir="ltr"
   value={value} onChange={event=>onChange(event.target.value)}/>
  <p id="lesson-code-limit" data-learning-code-length={value.length}>{tr('Длина выражения для запуска','Іске қосылатын өрнек ұзындығы')}: {value.length}/{boundaryBudget.sourceChars}</p>
  {labels[runtime]&&<p role={runtime==='running'?'status':'alert'} data-learning-runtime-status={runtime}>{labels[runtime]}</p>}
  <table className="lesson-code__cases">
   <caption>{tr('Примеры проверки','Тексеру мысалдары')}</caption>
   <thead><tr><th scope="col">{tr('Вход','Кіріс')}</th><th scope="col">{tr('Ожидается','Күтіледі')}</th>{!!result?.length&&<th scope="col">{tr('Получилось','Нәтиже')}</th>}</tr></thead>
   <tbody>{(result?.length?result:boundaryCases).map(row=><tr key={row.input}>
    <th scope="row">{row.input}</th><td>{boolean(row.expected)}</td>{'actual' in row&&<td>{boolean(row.actual)} {row.actual!==row.expected&&<strong>{tr('Не совпало','Сәйкес емес')}</strong>}</td>}
   </tr>)}</tbody>
  </table>
  {outcome?.status==='format'&&<p>{tr('Формат: после x укажи >, >=, <, <=, ==, != и целое число до шести цифр.',
   'Пішім: x таңбасынан кейін >, >=, <, <=, ==, != белгілерінің бірін және алты цифрға дейінгі бүтін санды жаз.')}</p>}
  {keepLast&&<details data-learning-last-rule={last.status}><summary>{tr('Предыдущая попытка','Алдыңғы талпыныс')}</summary><code>{last.value}</code></details>}
 </div>;
}
