/* 所有日期键均为民用日期 YYYY-MM-DD。UTC 只用于公历加减，避免夏令时影响天数。 */
(() => {
  'use strict';
  const MIN = 1900, MAX = 2100;
  const pad = n => String(n).padStart(2, '0');
  const key = (y, m, d) => [y, pad(m), pad(d)].join('-');
  const parts = iso => iso.split('-').map(Number);
  const today = () => {
    const t = new Date();
    return key(t.getFullYear(), t.getMonth() + 1, t.getDate());
  };
  const ms = iso => Date.parse(iso + 'T00:00:00Z');
  const shift = (iso, days) => new Date(ms(iso) + days * 86400000).toISOString().slice(0, 10);
  const diff = (a, b) => Math.round((ms(a) - ms(b)) / 86400000);
  const week = iso => new Date(ms(iso)).getUTCDay();
  const weekday = iso => '星期' + '日一二三四五六'[week(iso)];
  const fullDate = iso => {
    const [y, m, d] = parts(iso);
    return y + '年' + m + '月' + d + '日';
  };
  const inRange = iso => iso >= key(MIN, 1, 1) && iso <= key(MAX, 12, 31) &&
    /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(ms(iso)) && shift(iso, 0) === iso;
  function changeMonth(iso, delta) {
    const [y, m, d] = parts(iso);
    const first = new Date(Date.UTC(y, m - 1 + delta, 1));
    const last = new Date(Date.UTC(y, m + delta, 0)).getUTCDate();
    return key(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(d, last));
  }
  function monthGrid(iso, start) {
    const first = iso.slice(0, 8) + '01';
    const offset = (week(first) + 7 - start) % 7;
    const n = diff(changeMonth(first, 1), first);
    return Array.from({ length: n + offset > 35 ? 42 : 35 }, (_, i) => shift(first, i - offset));
  }

  // 通过单个入口访问 UMD 导出对象。旧版本、无记录、越界异常都只影响相关字段。
  function call(object, method, ...args) {
    try {
      if (object && typeof object[method] === 'function') return object[method](...args);
    } catch (_) { /* 某些版本会对边界日期或缺失的记录抛出异常 */ }
    return null;
  }
  const clean = value => typeof value === 'string' &&
    !/(?:undefined|null|NaN|\[object Object\])/.test(value) ? value.trim() : '';
  const str = (o, method) => clean(call(o, method));
  const array = value => Array.isArray(value) ? value : [];
  const unique = items => [...new Set(items.filter(Boolean))];
  const list = (o, method) => unique(array(call(o, method)).map(clean));
  const solar = iso => call(window.Solar, 'fromYmd', ...parts(iso));
  const validLibrary = () => {
    const lunar = call(solar('2024-02-10'), 'getLunar');
    return !!str(lunar, 'getDayInChinese') && !!str(lunar, 'getMonthInChinese');
  };

  const cache = new Map();
  let ready = false;
  const cdn = 'https://cdn.jsdelivr.net/npm/lunar-javascript@1.7.9/lunar.js';
  const local = './vendor/lunar.js';
  function loadScript(src, timeout) {
    return new Promise(resolve => {
      const script = document.createElement('script');
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        script.onload = script.onerror = null;
        const ok = validLibrary();
        if (!ok) script.remove();
        resolve(ok);
      };
      const timer = setTimeout(finish, timeout);
      if (src === cdn) {
        script.crossOrigin = 'anonymous';
        script.integrity = 'sha384-t/sPzpJgrSXGngM/ixiDVW2Qep7OAIfbzgAg0yWLiLod18RPy8pTqouz93tKRGn6';
      }
      script.onload = script.onerror = finish;
      script.src = src;
      document.head.append(script);
    });
  }
  async function load() {
    const direct = location.protocol === 'file:';
    let source = 'cdn';
    if (!validLibrary() && (direct || !await loadScript(cdn, 1800))) {
      source = await loadScript(local, 6000) ? 'local' : 'missing';
    }
    ready = validLibrary();
    cache.clear();
    return ready ? source : 'missing';
  }

  function readDate(iso) {
    if (cache.has(iso)) return cache.get(iso);
    const s = ready ? solar(iso) : null;
    const l = call(s, 'getLunar');
    const h = s && call(window.HolidayUtil, 'getHoliday', ...parts(iso));
    const work = call(h, 'isWork');
    const holiday = typeof work === 'boolean' ? {
      work, name: str(h, 'getName'), target: str(h, 'getTarget')
    } : null;
    const month = str(l, 'getMonthInChinese');
    const day = str(l, 'getDayInChinese');
    const monthName = month ? (call(l, 'getMonth') < 0 && !month.startsWith('闰') ? '闰' : '') +
      month + (month.endsWith('月') ? '' : '月') : '';
    const lunarFest = list(l, 'getFestivals');
    const solarFest = list(s, 'getFestivals');
    const otherFest = unique([...list(l, 'getOtherFestivals'), ...list(s, 'getOtherFestivals')]);
    const term = str(l, 'getJieQi');
    const main = unique([...lunarFest, ...solarFest]);
    const extra = otherFest.filter(f => !main.includes(f));
    const badge = main[0] || term || extra.find(f => ['中元节', '寒衣节', '下元节', '小年', '寒食节'].includes(f)) || '';
    const data = { iso, holiday, day, monthName, main, extra, term, badge, lunarFest, solarFest };
    if (cache.size >= 850) cache.delete(cache.keys().next().value);
    cache.set(iso, data);
    return data;
  }

  function readTerm(l, iso, next) {
    // wholeDay=true 以节气所在的公历日为界，交节当天直接计算下个节气。
    const t = call(l, next ? 'getNextJieQi' : 'getPrevJieQi', true);
    const date = str(call(t, 'getSolar'), 'toYmd');
    const name = str(t, 'getName');
    const gap = diff(date, iso);
    if (!name || !Number.isFinite(gap) || (next ? gap <= 0 : gap > 0)) return null;
    return { name, date, days: Math.abs(gap) };
  }

  const branches = '子丑寅卯辰巳午未申酉戌亥';
  function readHours(l, iso) {
    if (!l) return [];
    const records = array(call(l, 'getTimes'));
    // 库按公历日给出 13 段，早子与晚子分别读取，不能沿用同一干支。
    return Array.from({ length: 13 }, (_, i) => {
      const from = Math.max(0, i * 2 - 1), to = Math.min(24, i * 2 + 1);
      const branch = branches[i % 12];
      let t = records.length === 13 ? records[i] : null;
      if (!t || str(t, 'getZhi') !== branch) {
        const s = call(window.Solar, 'fromYmdHms', ...parts(iso), from, 0, 0);
        t = call(call(s, 'getLunar'), 'getTime');
      }
      return {
        branch, from, to, range: pad(from) + ':00–' + pad(to - 1) + ':59',
        ganzhi: str(t, 'getGanZhi'), spirit: str(t, 'getTianShen'),
        luck: str(t, 'getTianShenLuck'), yi: list(t, 'getYi'), ji: list(t, 'getJi')
      };
    });
  }

  function details(iso) {
    const day = readDate(iso);
    const s = ready ? solar(iso) : null;
    const l = call(s, 'getLunar');
    if (!l) return { ...day, available: false, hours: [] };
    const get = method => str(l, method);
    const z = str(s, 'getXingZuo') || str(s, 'getXingzuo');
    const chong = get('getDayChongDesc') || get('getChongDesc');
    const sha = get('getDaySha') || get('getSha');
    const zx = get('getZhiXing');
    const chongSha = [chong && '冲' + chong.replace(/^\((.+)\)(.+)$/, '$2（$1）'), sha && '煞' + sha].filter(Boolean).join(' ');
    const gz = [get('getYearInGanZhi'), get('getMonthInGanZhi'), get('getDayInGanZhi')];
    const animal = get('getYearShengXiao') || get('getShengxiao');
    const nayin = [get('getYearNaYin'), get('getMonthNaYin'), get('getDayNaYin')];
    const five = str(call(l, 'getEightChar'), 'getDayWuXing') || clean(array(call(l, 'getBaZiWuXing'))[2]);
    const deity = [get('getDayTianShen'), get('getDayTianShenType')].filter(Boolean).join(' · ');
    const pengZu = [get('getPengZuGan'), get('getPengZuZhi')].filter(Boolean);
    const facts = [
      ['纳音', nayin[2]], ['五行', five], ['值神', deity], ['建除', zx && zx + '日'], ['冲煞', chongSha], ['胎神', get('getDayPositionTai')]
    ].filter(row => row[1]);
    const more = [
      ['农历', [get('getYearInChinese') && get('getYearInChinese') + '年', day.monthName + day.day, animal && '属' + animal].filter(Boolean).join(' ')],
      ['干支', gz.map((v, i) => v && v + '年月日'[i]).filter(Boolean).join('　')],
      ...facts, ['年柱纳音', nayin[0]], ['月柱纳音', nayin[1]],
      ['彭祖百忌', pengZu.join('\n')],
      ['吉神宜趋', list(l, 'getDayJiShen').join('、')], ['凶神宜忌', list(l, 'getDayXiongSha').join('、')],
      ['喜神方位', get('getDayPositionXiDesc')], ['财神方位', get('getDayPositionCaiDesc')],
      ['福神方位', get('getDayPositionFuDesc')], ['月相', get('getYueXiang')], ['物候', get('getWuHou')]
    ].filter(row => row[1]);
    return {
      ...day, available: true, gz, animal, facts, more, zodiac: z && (z.endsWith('座') ? z : z + '座'),
      yi: list(l, 'getDayYi'), ji: list(l, 'getDayJi'),
      prev: readTerm(l, iso, false), next: readTerm(l, iso, true), hours: readHours(l, iso)
    };
  }

  // 按需建立查询索引，分批让出主线程，切换年份时由调用方取消旧任务。
  async function yearEvents(year, cancelled) {
    const result = [];
    for (let date = key(year, 1, 1), i = 0; date < key(year + 1, 1, 1); date = shift(date, 1), i++) {
      if (i % 30 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (cancelled()) return [];
      }
      const d = readDate(date);
      const add = (name, type, group) => {
        if (name) result.push({ date, name, type, group });
      };
      add(d.term, '节气', 'terms');
      for (const name of d.main) add(name, d.lunarFest.includes(name) ? '传统节日' : '节日', 'main');
      for (const name of d.extra) add(name, '节日纪念', 'other');
      const h = d.holiday;
      if (h?.name && h.target === date && !d.main.includes(h.name)) add(h.name, '节假日', 'main');
    }
    return result;
  }
  window.Almanac = Object.freeze({ MIN, MAX, pad, key, parts, today, shift, week, weekday, fullDate, inRange,
    changeMonth, monthGrid, load, readDate, details, yearEvents, get ready() { return ready; } });
})();
