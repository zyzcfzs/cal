(() => {
  'use strict';
  const A = window.Almanac;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const setHTML = (id, html) => {
    $(id).hidden = !html;
    $(id).innerHTML = html;
  };
  const storageKey = 'suixu.v1.';
  const temporary = new Map();
  let memoryOnly = false;
  function read(key) {
    if (temporary.has(key)) return temporary.get(key);
    try { return localStorage.getItem(storageKey + key); }
    catch (_) { memoryOnly = true; return null; }
  }
  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(storageKey + key);
      else localStorage.setItem(storageKey + key, value);
      temporary.delete(key);
      return true;
    } catch (_) {
      temporary.set(key, value);
      return false;
    }
  }
  function preferences() {
    let p = {};
    try { p = JSON.parse(read('settings')) || {}; } catch (_) { /* 忽略损坏的设置 */ }
    return { dark: p.dark === true, marks: p.marks !== false, lunar: p.lunar !== false, week: p.week === 0 ? 0 : 1 };
  }
  const getNote = iso => read('note.' + iso) || '';
  const nowHour = () => Math.floor((new Date().getHours() + 1) / 2);
  let settings = preferences(), today = A.today();
  let selected = A.inRange(today) ? today : A.key(A.MIN, 1, 1);
  let hour = nowHour(), hourOpen = false, hourManual = false;
  let detail, loading = true, toastTimer, searchJob = 0;
  const expanded = new Set();

  function toast(message) {
    clearTimeout(toastTimer);
    const el = $('toast');
    (document.querySelector('dialog[open]') || document.body).append(el);
    el.textContent = message;
    el.hidden = false;
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }
  function applySettings(persist = false) {
    document.documentElement.dataset.theme = settings.dark ? 'ink' : 'paper';
    document.querySelector('meta[name="theme-color"]').content = settings.dark ? '#181f20' : '#f6f3ec';
    $('theme').innerHTML = icon(settings.dark ? 'sun' : 'moon');
    $('theme').title = settings.dark ? '切换至晨光主题' : '切换至墨韵主题';
    $('theme').setAttribute('aria-label', $('theme').title);
    for (const name of ['dark', 'marks', 'lunar']) $('set-' + name).checked = settings[name];
    $('set-week').value = $('week-start').value = settings.week;
    $('week-text').textContent = settings.week ? '周一开始' : '周日开始';
    if (persist && !save('settings', JSON.stringify(settings))) toast('本机存储不可用，设置仅在本页有效');
    renderMonth();
  }
  function holidayText(d) {
    return d.holiday ? (d.holiday.name || '') + (d.holiday.work ? '调休上班' : '放假') : '';
  }
  function dayButton(iso) {
    const d = A.readDate(iso);
    const day = A.parts(iso)[2], chosen = selected === iso, current = today === iso;
    const lunar = settings.lunar ? (d.day === '初一' ? d.monthName : d.day) : '';
    const hasNote = !!getNote(iso);
    const mark = settings.marks && d.holiday;
    const outside = iso.slice(0, 7) !== selected.slice(0, 7);
    const weekend = [0, 6].includes(A.week(iso));
    const labels = [current && '今天', A.fullDate(iso), A.weekday(iso), settings.lunar && d.monthName + d.day,
      d.term, ...d.main, mark && holidayText(d), hasNote && '有便笺'].filter(Boolean);
    const cls = ['day', outside && 'outside', weekend && 'weekend', chosen && 'selected',
      current && 'current', d.badge && 'has-badge', !lunar && 'no-lunar'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-date="${iso}" aria-label="${esc(labels.join('，'))}"
      aria-pressed="${chosen}" ${current ? 'aria-current="date"' : ''} tabindex="${chosen ? 0 : -1}"
      ${A.inRange(iso) ? '' : 'disabled'} title="${esc(labels.join(' · '))}">
      ${mark ? `<span class="mark ${mark.work ? 'work' : 'off'}">${mark.work ? '班' : '休'}</span>` : ''}
      ${current ? '<span class="today-mark">今</span>' : ''}
      <span class="num">${day}</span>
      <span class="annotations">${lunar ? `<span class="lunar">${esc(lunar)}</span>` : ''}
      ${d.badge ? `<span class="badge ${d.term === d.badge ? 'season' : ''}">${esc(d.badge)}</span>` : ''}
      </span>
      ${hasNote ? '<i class="note-dot"></i>' : ''}
    </button>`;
  }
  function renderMonth(direction = 0) {
    const [y, m] = A.parts(selected);
    $('year-text').textContent = $('year').value = y;
    $('month-text').textContent = $('month').value = m;
    $('prev').disabled = y === A.MIN && m === 1;
    $('next').disabled = y === A.MAX && m === 12;
    $('weekdays').innerHTML = Array.from({ length: 7 }, (_, i) => {
      const w = (settings.week + i) % 7;
      return `<span class="${w === 0 || w === 6 ? 'weekend' : ''}">周${'日一二三四五六'[w]}</span>`;
    }).join('');
    const days = A.monthGrid(selected, settings.week);
    $('days').style.setProperty('--rows', days.length / 7);
    $('days').classList.toggle('six-rows', days.length === 42);
    const focused = $('days').contains(document.activeElement);
    $('days').innerHTML = days.map(dayButton).join('');
    if (focused) document.querySelector('.selected')?.focus({ preventScroll: true });
    if (direction && $('days').animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('days').animate([{ opacity: 0.45, transform: 'translateX(' + Math.sign(direction) * 12 + 'px)' },
        { opacity: 1, transform: 'translateX(0)' }], { duration: 190, easing: 'ease-out' });
    }
    document.querySelectorAll('.holiday-key').forEach(el => { el.hidden = !settings.marks || !A.ready; });
  }
  function renderNote() {
    const note = getNote(selected);
    $('note-preview').textContent = note;
    $('note-action').innerHTML = note ? '编辑' : icon('plus') + '添加';
  }
  function eventNames(d) {
    const holiday = holidayText(d);
    const events = [...d.main, ...d.extra].filter(n => !holiday.startsWith(n));
    if (holiday) events.unshift(holiday);
    return events;
  }
  function renderHero(d) {
    const events = eventNames(d);
    const tag = events.length ? `<button id="festivals" title="查看本日节日">${icon('flag')}<span>${esc(events[0])}</span>${events.length > 1 ? ' +' + (events.length - 1) : ''}</button>` : '';
    const top = `<div class="full-date">${A.fullDate(selected)}　${A.weekday(selected)}</div>`;
    if (!d.available) {
      $('hero').innerHTML = top + `<h2>${A.parts(selected)[2]}日</h2>`;
      return;
    }
    const [year, month, day] = d.gz;
    const pillars = [year && year + d.animal + '年', month && month + '月', day && day + '日'].filter(Boolean);
    $('hero').innerHTML = top + `<h2>${esc(d.monthName + d.day)}</h2>
      <div class="pillars">${esc(pillars.join('　'))}</div>
      <div class="events">${d.zodiac ? `<span>${esc(d.zodiac)}</span>` : ''}${tag}</div>`;
    if ($('festivals')) $('festivals').onclick = showMore;
  }
  function renderTerms(d) {
    const t = d.term || d.prev?.name;
    const current = t ? `<span class="term-current">${icon('leaf')}<strong>${esc(t)}</strong>${d.prev ? '第 ' + (d.prev.days + 1) + ' 天' : ''}</span>` : '';
    const next = d.next ? `<span class="term-next">距${esc(d.next.name)}还有 <b>${d.next.days}</b> 天 ${icon('right')}</span>` : '';
    setHTML('term', current + next);
  }
  function renderAdvice() {
    const makeRow = (label, values, type) => {
      if (!values?.length) return '';
      const open = expanded.has(type);
      const shown = open ? values : values.slice(0, 5);
      const toggle = values.length > 5 ? `<button class="icon-btn reveal" data-kind="${type}"
        aria-expanded="${open}" aria-label="${open ? '收起' : '展开'}${label}项">${icon('down')}</button>` : '';
      return `<div class="advice-line ${type}"><b>${label}</b><div class="tags">${shown.map(t => `<span>${esc(t)}</span>`).join('')}</div>${toggle}</div>`;
    };
    setHTML('advice', makeRow('宜', detail.yi, 'yi') + makeRow('忌', detail.ji, 'ji'));
  }
  function factRows(rows, more = '') {
    return rows.map(([k, v], i) => {
      const wide = k === '冲煞' || k === '胎神' || i === rows.length - 1;
      return `<div class="${wide ? 'wide' : ''}"><dt>${esc(k)}</dt><dd>${esc(v)}${i === rows.length - 1 ? more : ''}</dd></div>`;
    }).join('');
  }
  function showMore() {
    const d = detail;
    const events = eventNames(d);
    const rows = [...d.more];
    if (events.length) rows.splice(1, 0, ['节日纪念', events.join('、')]);
    if (d.prev) rows.push(['当前节气', d.prev.name + '　' + d.prev.date]);
    if (d.next) rows.push(['下个节气', d.next.name + '　' + d.next.date]);
    $('more-body').innerHTML = `<p>${A.fullDate(selected)}　${A.weekday(selected)}　${esc(d.zodiac)}</p><dl>${factRows(rows)}</dl>`;
    $('more-dialog').showModal();
    $('more-dialog').scrollTop = 0;
  }
  function renderDetails() {
    detail = A.details(selected);
    renderHero(detail);
    renderTerms(detail);
    renderAdvice();
    const facts = detail.facts || [];
    const more = `<button id="more" class="text-btn">更多黄历${icon('right')}</button>`;
    setHTML('facts', detail.available ? (facts.length ? `<dl>${factRows(facts, more)}</dl>` : more) : '');
    if ($('more')) $('more').onclick = showMore;
    setHTML('no-data', detail.available ? '' : loading ? '正在载入农历与黄历…' :
      '此日期的农历数据暂不可用，仍可选择公历日期和记录便笺。');
    renderNote();
    renderHours();
  }
  function renderHours() {
    const data = detail.hours;
    const active = data[hour];
    $('hours').hidden = !active || !data.some(t => t.ganzhi || t.luck || t.yi.length || t.ji.length);
    if ($('hours').hidden) return;
    const current = selected === today && hour === nowHour();
    const prefix = current ? '当前' : '已选';
    $('hour-summary').textContent = prefix + ' · ' + (active.ganzhi || active.branch) + '时 ' + active.range;
    const html = data.slice(0, 12).map((item, i) => {
      const selectedHour = hour % 12 === i;
      const t = i === 0 && hour === 12 ? data[12] : item;
      const range = i === 0 ? '23–01' : A.pad(t.from) + '–' + A.pad(t.to);
      const luck = t.luck ? `<em class="${t.luck === '吉' ? 'good' : ''}">${esc(t.luck)}</em>` : '';
      return `<button data-hour="${i}" class="hour ${selectedHour ? 'active' : ''}" aria-pressed="${selectedHour}" aria-controls="hour-info">
        <strong>${esc(t.branch)}时</strong><span class="hour-range">${range}</span><span>${esc(t.ganzhi)}${luck}</span></button>`;
    }).join('');
    $('clock').innerHTML = html;
    $('show-hour').innerHTML = (hourOpen ? '收起宜忌' : '时辰宜忌') + icon('down');
    $('show-hour').setAttribute('aria-expanded', String(hourOpen));
    $('hour-info').hidden = !hourOpen;
    if (hourOpen) {
      const split = hour % 12 !== 0 ? '' : `<div class="split">
        <button data-part="0" aria-pressed="${hour === 0}">早子 00:00–00:59</button>
        <button data-part="12" aria-pressed="${hour === 12}">晚子 23:00–23:59</button></div>`;
      const title = [active.ganzhi || active.branch, active.range, active.spirit, active.luck].filter(Boolean);
      $('hour-info').innerHTML = `${split}<h3>${esc(title.join('　'))}</h3>
        <p><b>宜</b>${esc(active.yi.join('、') || '暂无记录')}</p><p><b>忌</b>${esc(active.ji.join('、') || '暂无记录')}</p>`;
    }
  }

  function selectDate(iso, focus = false) {
    if (!A.inRange(iso)) return;
    const changedMonth = selected.slice(0, 7) !== iso.slice(0, 7);
    const direction = changedMonth ? (iso > selected ? 1 : -1) : 0;
    selected = iso;
    expanded.clear();
    renderMonth(direction);
    renderDetails();
    if (focus) document.querySelector('.selected')?.focus({ preventScroll: true });
  }
  function moveMonth(delta) { selectDate(A.changeMonth(selected, delta)); }
  function bindCalendar() {
    const options = (start, end, label) => Array.from({ length: end - start + 1 },
      (_, i) => `<option value="${i + start}">${i + start}${label}</option>`).join('');
    $('year').innerHTML = $('search-year').innerHTML = options(A.MIN, A.MAX, '年');
    $('month').innerHTML = options(1, 12, '月');
    $('year').onchange = () => moveMonth((Number($('year').value) - A.parts(selected)[0]) * 12);
    $('month').onchange = () => moveMonth(Number($('month').value) - A.parts(selected)[1]);
    $('prev').onclick = () => moveMonth(-1);
    $('next').onclick = () => moveMonth(1);
    $('today').onclick = () => {
      today = A.today();
      hour = nowHour();
      hourManual = false;
      selectDate(today);
    };
    $('open-date').onclick = () => {
      $('date-input').value = selected;
      $('date-dialog').showModal();
    };
    $('date-form').onsubmit = e => {
      e.preventDefault();
      const iso = $('date-input').value;
      if (!A.inRange(iso)) return;
      $('date-dialog').close();
      selectDate(iso, true);
    };
    let start, suppressUntil = 0;
    $('days').addEventListener('touchstart', e => {
      start = e.touches.length === 1 ? e.touches[0] : null;
      suppressUntil = 0;
    }, { passive: true });
    $('days').addEventListener('touchend', e => {
      if (!start || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        suppressUntil = performance.now() + 400;
        moveMonth(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    $('days').addEventListener('touchcancel', () => { start = null; });
    $('days').onclick = e => {
      const button = e.target.closest('[data-date]');
      if (button && performance.now() > suppressUntil) selectDate(button.dataset.date, e.detail === 0);
    };
    $('days').onkeydown = e => {
      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (Object.hasOwn(offsets, e.key)) {
        e.preventDefault();
        selectDate(A.shift(selected, offsets[e.key]), true);
      }
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        selectDate(A.changeMonth(selected, e.key === 'PageUp' ? -1 : 1), true);
      }
    };
  }
  function bindDetails() {
    $('advice').onclick = e => {
      const toggle = e.target.closest('[data-kind]');
      if (!toggle) return;
      const type = toggle.dataset.kind;
      if (expanded.has(type)) expanded.delete(type); else expanded.add(type);
      renderAdvice();
      $('advice').querySelector('[data-kind="' + type + '"]').focus({ preventScroll: true });
    };
    $('clock').onclick = e => {
      const button = e.target.closest('[data-hour]');
      if (!button) return;
      const i = Number(button.dataset.hour);
      hour = i === 0 && (hour === 12 || (selected === today && nowHour() === 12)) ? 12 : i;
      hourManual = true;
      hourOpen = true;
      renderHours();
      $('clock').children[i].focus({ preventScroll: true });
      $('hour-info').scrollIntoView({ block: 'nearest' });
    };
    $('show-hour').onclick = () => {
      hourOpen = !hourOpen;
      renderHours();
      if (hourOpen) $('hour-info').scrollIntoView({ block: 'nearest' });
    };
    $('hour-info').onclick = e => {
      const part = e.target.closest('[data-part]');
      if (!part) return;
      hour = Number(part.dataset.part);
      hourManual = true;
      renderHours();
      $('hour-info').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    };
  }

  function bindNotes() {
    const input = $('note-input');
    let confirmDelete = false, original = '';
    const sync = () => {
      confirmDelete = false;
      $('delete-note').textContent = '删除';
      $('note-count').textContent = input.value.length + ' / 1000';
      $('save-note').disabled = !input.value.trim();
    };
    $('note').onclick = () => {
      original = getNote(selected);
      input.value = original;
      $('delete-note').hidden = !original;
      $('note-date').textContent = A.fullDate(selected) + '　' + A.weekday(selected);
      sync();
      $('note-dialog').showModal();
    };
    input.oninput = sync;
    function commit(value) {
      if (original !== getNote(selected)) {
        original = getNote(selected);
        toast('便笺已在其他页面更改。再次确认会覆盖最新内容。');
        return;
      }
      const ok = save('note.' + selected, value);
      $('note-dialog').close();
      renderMonth();
      renderNote();
      toast(ok ? (value ? '便笺已保存' : '便笺已删除') : '本机存储不可用，本次修改仅在本页有效');
    }
    $('note-form').onsubmit = e => {
      e.preventDefault();
      if (input.value.trim()) commit(input.value.trim());
    };
    $('delete-note').onclick = () => {
      if (confirmDelete) commit(null);
      else { confirmDelete = true; $('delete-note').textContent = '确认删除'; }
    };
    input.onkeydown = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') $('note-form').requestSubmit();
    };
  }
  function bindSettings() {
    $('theme').onclick = () => { settings.dark = !settings.dark; applySettings(true); };
    $('open-settings').onclick = () => $('prefs-dialog').showModal();
    for (const name of ['dark', 'marks', 'lunar']) {
      $('set-' + name).onchange = e => { settings[name] = e.target.checked; applySettings(true); };
    }
    $('set-week').onchange = $('week-start').onchange = e => {
      settings.week = Number(e.target.value);
      applySettings(true);
    };
    window.addEventListener('storage', e => {
      if (!e.key || e.key === storageKey + 'settings') {
        settings = preferences();
        applySettings();
      }
      if (!e.key || e.key.startsWith(storageKey + 'note.')) { renderNote(); renderMonth(); }
    });
  }

  let events = null, filter = 'main', indexedYear = null;
  function renderSearch() {
    document.querySelectorAll('[data-filter]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(filter === btn.dataset.filter));
    });
    if (!A.ready || !events) {
      $('results').innerHTML = '<p class="hint">' + (A.ready || loading ? '正在整理全年节日…' : '历法库未载入，请关闭窗口后重试加载。') + '</p>';
      return;
    }
    const q = $('query').value.trim().toLowerCase();
    const results = events.filter(item => (filter === 'all' || item.group === filter) &&
      (item.name + item.type + item.date).toLowerCase().includes(q));
    $('results').innerHTML = results.map(item => {
      const [, m, d] = A.parts(item.date);
      return `<button data-result="${item.date}" class="result">
        <span class="result-type ${item.group}">${esc(item.type)}</span>
        <strong>${esc(item.name)}</strong><span>${m}月${d}日</span>${icon('right')}</button>`;
    }).join('') || '<p class="hint">没有找到相关日期，请更换关键词或年份。</p>';
    $('results').scrollTop = 0;
  }
  async function buildSearch() {
    const year = Number($('search-year').value);
    const job = ++searchJob;
    if (indexedYear === year && events) return renderSearch();
    events = null;
    renderSearch();
    if (!A.ready) return;
    const items = await A.yearEvents(year, () => job !== searchJob);
    if (job !== searchJob) return;
    indexedYear = year;
    events = items;
    renderSearch();
  }
  function openSearch(group = 'main') {
    filter = group;
    $('query').value = '';
    $('search-year').value = A.parts(selected)[0];
    $('search-dialog').showModal();
    buildSearch();
  }
  function bindSearch() {
    $('open-search').onclick = () => openSearch();
    $('term').onclick = () => openSearch('terms');
    $('search-year').onchange = buildSearch;
    $('query').oninput = () => { filter = 'all'; renderSearch(); };
    $('query').onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        $('search-dialog').close();
      } else if (e.key === 'Enter') $('results').querySelector('button')?.click();
    };
    document.querySelectorAll('[data-filter]').forEach(btn => {
      btn.onclick = () => { filter = btn.dataset.filter; $('query').value = ''; renderSearch(); };
    });
    $('results').onclick = e => {
      const result = e.target.closest('[data-result]');
      if (!result) return;
      $('search-dialog').close();
      selectDate(result.dataset.result, true);
      document.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    };
    $('search-dialog').onclose = () => { searchJob++; };
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !document.querySelector('dialog[open]') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        openSearch();
      }
    });
  }
  function checkClock() {
    const newToday = A.today();
    if (today !== newToday) {
      const follow = selected === today && !$('note-dialog').open && !$('more-dialog').open;
      today = newToday;
      if (follow) selectDate(today);
      else renderMonth();
    }
    if (!hourManual) hour = nowHour();
    if (detail && !$('hours').contains(document.activeElement)) renderHours();
  }
  async function loadData() {
    loading = true;
    setHTML('status', '');
    const source = await A.load();
    loading = false;
    if (!A.ready) {
      setHTML('status', '历法库加载失败，已保留公历和便笺。请检查网络或本地脚本。<button class="text-btn" id="retry">重新加载</button>');
      $('retry').onclick = loadData;
    } else if (source === 'local' && location.protocol !== 'file:') {
      toast('已切换至本地历法库，功能可正常使用');
    }
    renderMonth();
    renderDetails();
    if ($('search-dialog').open) buildSearch();
  }
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelectorAll('.close').forEach(btn => { btn.onclick = () => dialog.close(); });
    dialog.addEventListener('click', e => {
      if (e.target !== dialog || dialog.id === 'note-dialog') return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => { if (dialog.contains($('toast'))) $('toast').hidden = true; });
  });
  bindCalendar();
  bindDetails();
  bindSettings();
  bindNotes();
  bindSearch();
  applySettings();
  renderDetails();
  if (memoryOnly) toast('浏览器存储受限，便笺和偏好可能无法保留');
  loadData();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkClock(); });
  setInterval(checkClock, 60000);
})();
