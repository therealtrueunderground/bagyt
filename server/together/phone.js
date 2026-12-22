// The page on a phone in the room. Plain script: it must open at once on any phone, over plain http.
(function () {
  'use strict';
  const kk = new URLSearchParams(location.search).get('lang') === 'kk', t = (ru, kaz) => kk ? kaz : ru, $ = id => document.getElementById(id);
  const cm = t('см', 'см'), store = { get: () => { try { return sessionStorage.getItem('id'); } catch { return null; } }, set: v => { try { sessionStorage.setItem('id', v); } catch { /* private mode */ } } };
  document.documentElement.lang = kk ? 'kk' : 'ru';
  document.title = 'BAĞYT · ' + t('Почини линию', 'Желіні жөнде');
  $('title').textContent = t('Почини линию', 'Желіні жөнде');
  $('task').textContent = t('Коробки от 60 см должны ехать в зелёный лоток, остальные в оранжевый. Найди порог датчика.', '60 см және одан үлкен қораптар жасыл науаға, қалғаны қызғылт сарыға түсуі керек. Датчик шегін тап.');
  $('label').textContent = t('Порог датчика', 'Датчик шегі');
  $('less').setAttribute('aria-label', t('Меньше', 'Азайту')); $('more').setAttribute('aria-label', t('Больше', 'Көбейту'));
  let state = null, sending = false, lost = false, id = null, stream = null, shown = '';

  const say = (tone, title, text) => {
    const box = $('say'); box.dataset.tone = tone; box.replaceChildren();
    if (title) { const b = document.createElement('b'); b.textContent = title; box.append(b); }
    box.append(text);
  };
  const pose = name => { const img = $('bars'), src = name + '.webp'; if (img.getAttribute('src') === src) return; const next = img.cloneNode(); next.src = src; img.replaceWith(next); };
  function draw() {
    const waits = state && state.place !== 'own', last = state && state.last;
    $('value').textContent = $('range').value + ' ' + cm;
    $('me').textContent = state ? t('Ты — ', 'Сен — ') + (kk ? state.name.kk : state.name.ru) : '';
    $('go').disabled = !state || waits || sending || lost;
    $('go').textContent = waits ? t('Смотри на экран', 'Экранға қара') : t('Запустить линию', 'Желіні іске қосу');
    const key = JSON.stringify([lost, state]); if (key === shown) return; shown = key;
    if (lost) { pose('oops'); say('', t('Связь пропала', 'Байланыс үзілді'), t('Проверь, что телефон в той же сети Wi-Fi. Подключусь сам.', 'Телефон сол Wi-Fi желісінде екенін тексер. Өзім қосыламын.')); }
    else if (!state) say('', '', t('Подключаюсь…', 'Қосылып жатырмын…'));
    else if (state.place === 'screen') { pose('point'); say('', t('Твой запуск на экране', 'Сенің іске қосуың экранда'), t('Следи за коробками.', 'Қораптарды бақыла.')); }
    else if (state.place === 'next') { pose('point'); say('', t('Ты следующий', 'Келесі кезек сенікі'), t('Сейчас твой запуск появится на экране.', 'Қазір сенің іске қосуың экранға шығады.')); }
    else if (!last) { pose('engineer'); say('', '', t('Сдвинь порог и запусти. Ошибиться можно сколько угодно раз.', 'Шекті жылжытып, іске қос. Қанша рет қателессең де болады.')); }
    else if (last.hint === null) { pose('joy'); say('ok', t('Линия работает!', 'Желі жұмыс істеп тұр!'), t('Так работает инженер по автоматизации: меняет одну настройку и проверяет.', 'Автоматтандыру инженері осылай жұмыс істейді: бір баптауды өзгертіп, тексереді.')); }
    else { pose('think'); say('no', t('Верно ' + last.right + ' из ' + last.total, last.total + ' қораптың ' + last.right + '-і дұрыс'), last.hint === 'high' ? t('Крупная коробка попала в оранжевый лоток. Порог высокий.', 'Үлкен қорап қызғылт сары науаға түсті. Шек жоғары.') : t('Маленькая коробка попала в зелёный лоток. Порог низкий.', 'Кіші қорап жасыл науаға түсті. Шек төмен.')); }
    $('boxes').replaceChildren(...(last && !waits ? last.boxes : [70, 30, 60, 40, 75, 25].map(size => ({ cm: size }))).map((box, n) => {
      const li = document.createElement('li'), i = document.createElement('i'); li.style.setProperty('--cm', box.cm); li.style.setProperty('--n', n);
      if (box.tray) { li.dataset.tray = box.tray; if (!box.right) li.dataset.wrong = ''; li.setAttribute('aria-label', box.cm + ' ' + cm + ', ' + (box.tray === 'A' ? t('зелёный лоток', 'жасыл науа') : t('оранжевый лоток', 'қызғылт сары науа')) + (box.right ? '' : ', ' + t('не туда', 'қате'))); }
      li.append(i, String(box.cm)); return li;
    }));
  }
  const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  async function enter() {
    if (stream) stream.close();
    id = store.get();
    try {
      if (!id) { const response = await post('join'); if (!response.ok) throw new Error(); id = (await response.json()).id; store.set(id); }
    } catch { lost = true; draw(); setTimeout(enter, 2000); return; }
    stream = new EventSource('events?id=' + encodeURIComponent(id));
    stream.onmessage = event => { state = JSON.parse(event.data); lost = false; draw(); };
    // The program was started again and does not know this phone any more.
    stream.addEventListener('unknown', () => { store.set(''); state = null; stream.close(); setTimeout(enter, 300); });
    stream.onerror = () => { lost = true; draw(); if (stream.readyState === 2) setTimeout(enter, 2000); };
  }
  const move = by => { const range = $('range'); range.value = Number(range.value) + by; draw(); };
  $('range').addEventListener('input', draw); $('less').addEventListener('click', () => move(-5)); $('more').addEventListener('click', () => move(5));
  $('go').addEventListener('click', async () => {
    if (sending) return; sending = true; draw();
    try { const response = await post('try', { id, threshold: Number($('range').value) }); if (response.status === 404) { store.set(''); enter(); } } catch { lost = true; }
    setTimeout(() => { sending = false; draw(); }, 700);
  });
  draw(); enter();
})();
