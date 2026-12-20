// Authored examples, independent of package answer keys and runtime calculations.
module.exports = [
 {
  subject:'water-changes', search:['Химия','Химия'], notebook:'poster-lab',
  compare:{lesson:'water-ledger',kind:'mass',a:0,b:20,row:1,values:['100 г','80 г']},
  tasks:[
   [['phase-order',['melt','condense','evaporate'],['condense','melt','evaporate']]],
   [['compare-mix',['pure'],['same','different']]],
   [['ledger','water','solution']],
  ],
  writing:'exhibit',
  text:['В модели 80 г раствора и 20 г пара. Вместе по-прежнему 100 г, соль осталась в растворе.',
   'Үлгіде 80 г ерітінді мен 20 г бу бар. Барлығы әлі де 100 г, тұз ерітіндіде қалды.'],
  headline:['Что осталось в растворе?','Ерітіндіде не қалды?'],
 },
 {
  subject:'season-signals', search:['Биология','Биология'], notebook:'poster-lab',
  compare:{lesson:'season-overlap',kind:'overlap',a:5,b:12,row:2,values:['3','0']},
  tasks:[
   [['possible-days',['four','five'],['seven','six','five']]],
   [['windows','full','shared']],
   [['scope','bloom','valid']],
  ],
  writing:'caption',
  text:['В апреле зелёных клеток 25 из 100, в мае 60 из 100. День первого цветка неизвестен.',
   'Сәуірде 100 тордың 25-і, мамырда 60-ы жасыл. Алғашқы гүлдің қай күні ашылғаны белгісіз.'],
  headline:['В мае больше зелёных клеток','Мамырда жасыл торлар көп'],
 },
 {
  subject:'clear-writing', search:['Языки и редактура','Тілдер және мәтін өңдеу'], notebook:'poster-lab',
  compare:{lesson:'clear-actor',kind:'notice',a:0,b:2,row:0,values:['Она откроет зал.','Зал откроет Дана.']},
  tasks:[
   [['facts',['repair','hour'],['hour','hall']]],
   [['editor',['vague','clear','changed'],['clear','vague','changed']]],
   [['audit','hour','entry']],
  ],
  writing:'poster',
  text:Array(2).fill('Встреча иллюстраторов в выставочном зале\nВо вторник в 16:30, по записи.\nСуретшілермен кездесу көрме залында өтеді\nСейсенбі күні 16:30-да, алдын ала жазылу қажет.'),
  headline:['Встреча в выставочном зале','Кездесу көрме залында өтеді'],
 },
 {
  subject:'city-geography', search:['География','География'], notebook:'fair-route',
  compare:{lesson:'route-length',kind:'scale',a:1000,b:5000,row:1,values:['30 см','6 см']},
  tasks:[
   [['ground','300 см²','30000 см','unit']],
   [['plans',['fifteen','thirty','six'],['six','thirty','fifteen']]],
   [['access','c','b']],
  ],
  writing:'route-note',
  text:['Из путей без ступеней B короче D на 60 м. Если на C нет ступеней, 250 м короче 300 м.',
   'Баспалдақсыз B жолы D жолынан 60 м қысқа. C жолында да баспалдақ болмаса, 250 м жол 300 м жолдан қысқа.'],
 },
 {
  subject:'time-economics', search:['Экономика','Экономика'], notebook:'fair-route',
  compare:{lesson:'last-half-hour',kind:'allocation',a:30,b:60,row:2,values:['6','9']},
  tasks:[
   [['hours','0,5 м','30 мин','unit'],['feasible','b','a']],
   [['alternative','stand','rehearsal']],
   [['limit','sixty','thirty']],
  ],
  writing:'schedule',
  text:['За 90 минут возможны 6 подписей и 4 встречи или 9 подписей и 2 встречи. Выбираю больше подписей: двух встреч достаточно.',
   '90 минутта 6 жазба мен 4 кездесу немесе 9 жазба мен 2 кездесу дайындауға болады. Екі кездесу жеткілікті, сондықтан 9 жазбаны таңдаймын.'],
 },
];
