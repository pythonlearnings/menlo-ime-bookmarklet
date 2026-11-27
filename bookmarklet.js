(() => {
  if (window.__zhAutoOff) {
    window.__zhAutoOff();
    return;
  }

  // 仅针对 Google Antigravity（Lexical 聊天输入框）
  const AGY = '[data-lexical-editor="true"][aria-label="Message input"]';
  const LIMIT = 250;
  const CHUNK = 220;
  const GAP = 2000;

  const isUsable = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 100 && r.height > 16;
  };

  const getEl = (node) => {
    if (node) {
      const el = node.closest && node.closest(AGY);
      return isUsable(el) ? el : null;
    }
    return [...document.querySelectorAll(AGY)].find(isUsable) || null;
  };

  const findCard = (el) => {
    let p = el.parentElement;
    let best = el;
    for (let i = 0; i < 6 && p && p !== document.body; i++, p = p.parentElement) {
      const r = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      const br = parseFloat(cs.borderRadius) || 0;
      if (r.height > 260 || r.width > window.innerWidth * 0.96) break;
      if (br >= 10 || (parseFloat(cs.borderWidth) > 0 && cs.borderStyle !== 'none')) {
        best = p;
      }
    }
    return best;
  };

  const waitFor = (cond, ms, cb) => {
    const t0 = Date.now();
    const tick = () => {
      if (cond()) return cb(true);
      if (Date.now() - t0 >= ms) return cb(false);
      setTimeout(tick, 60);
    };
    tick();
  };

  const fireKey = (el, key, code, keyCode, extra) =>
    el.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        code,
        keyCode,
        which: keyCode,
        bubbles: true,
        cancelable: true,
        ...extra,
      })
    );

  // 聚焦并把光标折叠到 Lexical 最内层末尾（同时取消任何选中状态）
  const focusEnd = (t) => {
    t.focus();
    try {
      let n = t;
      while (n.lastChild && n.lastChild.nodeName !== 'BR') n = n.lastChild;
      const range = document.createRange();
      if (n.nodeType === 3) range.setStart(n, n.length);
      else if (n.firstChild && n.firstChild.nodeName === 'BR') range.setStart(n, 0);
      else {
        range.selectNodeContents(n);
        range.collapse(false);
      }
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) {}
  };

  const mk = (tag, css, props) => {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (props) Object.assign(n, props);
    return n;
  };

  let compEndAt = 0;
  let draft = '';
  let stopJob = null;

  const toast = (msg, ms = 2200) => {
    const old = document.getElementById('__zh_toast');
    if (old) old.remove();
    const s = mk(
      'div',
      'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'background:#1a73e8;color:#fff;padding:8px 14px;border-radius:10px;font-size:13px;' +
        'font-family:sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.2);pointer-events:none;',
      { id: '__zh_toast', textContent: msg }
    );
    document.body.appendChild(s);
    setTimeout(() => s.remove(), ms);
  };

  const dot = mk(
    'div',
    'position:fixed;z-index:2147483647;width:24px;height:24px;line-height:24px;text-align:center;' +
      'border-radius:50%;background:#1a73e8;color:#fff;font-size:12px;font-family:sans-serif;' +
      'cursor:pointer;opacity:.7;box-shadow:0 2px 6px rgba(0,0,0,.2);user-select:none;' +
      'transition:opacity .15s;display:none;',
    { id: '__zh_dot', title: '中文输入助手（点击打开/关闭，点书签退出）', textContent: '中' }
  );
  dot.onmouseenter = () => (dot.style.opacity = '1');
  dot.onmouseleave = () => (dot.style.opacity = '.7');
  document.body.appendChild(dot);

  const placeBox = (box, el) => {
    const card = findCard(el);
    const r = card.getBoundingClientRect();
    const br = Math.max(parseFloat(getComputedStyle(card).borderRadius) || 18, 14);
    const w = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    box.style.bottom = Math.max(4, window.innerHeight - r.bottom) + 'px';
    box.style.width = w + 'px';
    box.style.minHeight = Math.max(r.height, 64) + 'px';
    box.style.borderRadius = br + 'px';
  };

  const placeDot = () => {
    const el = getEl();
    if (!el) {
      dot.style.display = 'none';
      return;
    }
    const r = findCard(el).getBoundingClientRect();
    if (!r.width && !r.height) {
      dot.style.display = 'none';
      return;
    }
    dot.style.display = 'block';
    dot.style.left = Math.max(6, r.left - 32) + 'px';
    dot.style.top = Math.round(r.top + Math.min(r.height, 48) / 2 - 12) + 'px';
  };

  const onResize = () => {
    placeDot();
    const b = document.getElementById('__zh_box');
    const el = b && getEl();
    if (el) placeBox(b, el);
  };

  placeDot();
  const timer = setInterval(placeDot, 500);
  window.addEventListener('resize', onResize);

  const norm = (s) => (s || '').replace(/\s+/g, '');

  const findSendBtn = (t) => {
    const re = /\b(send|submit)\b|发送/i;
    const bad = /feedback|反馈|report/i;
    let scope = t.parentElement;
    for (let i = 0; i < 6 && scope && scope !== document.documentElement; i++) {
      const btn = [...scope.querySelectorAll('button')].find((b) => {
        if (b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
        const label = b.getAttribute('aria-label') || b.title || b.textContent || '';
        if (!re.test(label) || bad.test(label)) return false;
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (btn) return btn;
      scope = scope.parentElement;
    }
    return null;
  };

  const sendNow = (t) => {
    focusEnd(t);
    const before = norm(t.innerText);
    fireKey(t, 'Enter', 'Enter', 13);
    waitFor(() => !t.isConnected || norm(t.innerText) !== before, 800, (ok) => {
      if (ok) return;
      const btn = findSendBtn(t);
      if (btn) btn.click();
      else toast('已填入，但未找到发送按钮，请手动发送');
    });
  };

  const splitChunks = (s) => {
    const chars = Array.from(s);
    if (chars.length <= LIMIT) return [s];
    const out = [];
    for (let i = 0; i < chars.length; i += CHUNK) {
      out.push(chars.slice(i, i + CHUNK).join(''));
    }
    return out;
  };

  const commitText = (v, autoSend) => {
    if (!v || !v.trim()) return;
    if (navigator.clipboard) navigator.clipboard.writeText(v).catch(() => {});

    const t = getEl();
    if (!t) {
      openBox(v);
      toast('未找到输入框，内容已保留');
      return;
    }

    const existing = norm(t.innerText);
    if (norm(v) === existing) {
      draft = '';
      if (autoSend) sendNow(t);
      return;
    }

    const chunks = splitChunks(v);
    const totalChars = Array.from(v).length;
    let idx = 0;
    let aborted = false;
    let gapTimer = 0;

    const finishJob = () => {
      clearTimeout(gapTimer);
      document.removeEventListener('keydown', onEsc, true);
      stopJob = null;
    };

    const abortNow = (msg) => {
      if (aborted) return;
      aborted = true;
      finishJob();
      const rest = chunks.slice(idx).join('');
      if (rest && navigator.clipboard) navigator.clipboard.writeText(rest).catch(() => {});
      if (rest) openBox(rest);
      if (msg) toast(msg);
    };

    const onEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        abortNow('已中止分段填入，剩余内容已保留');
      }
    };

    if (chunks.length > 1) {
      if (stopJob) stopJob();
      stopJob = () => abortNow();
      document.addEventListener('keydown', onEsc, true);
    }

    const pasteOne = (piece, cb) => {
      const before = norm(t.innerText);
      const needle = norm(piece).slice(0, 12);
      const hasNew = () => {
        const cur = norm(t.innerText);
        return !needle || (cur.length > before.length && cur.includes(needle));
      };

      focusEnd(t);
      setTimeout(() => {
        if (aborted) return;
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', piece);
          t.dispatchEvent(
            new ClipboardEvent('paste', {
              clipboardData: dt,
              bubbles: true,
              cancelable: true,
            })
          );
        } catch (err) {}

        if (!needle) return setTimeout(() => cb(isUsable(t)), 100);
        waitFor(hasNew, 900, (ok) => {
          if (aborted) return;
          if (!ok) return cb(false);
          setTimeout(() => !aborted && cb(isUsable(t) && hasNew()), 120);
        });
      }, 100);
    };

    const next = () => {
      if (aborted) return;
      if (idx >= chunks.length) {
        finishJob();
        draft = '';
        if (autoSend) sendNow(t);
        return;
      }
      if (chunks.length > 1) {
        const msg =
          idx === 0
            ? `共 ${totalChars} 字，分 ${chunks.length} 段填入（1/${chunks.length}，按 Esc 可中止）…`
            : `正在分段填入（${idx + 1}/${chunks.length}，按 Esc 可中止）…`;
        toast(msg, GAP + 800);
      }
      pasteOne(chunks[idx], (ok) => {
        if (aborted) return;
        if (!ok) {
          abortNow(
            chunks.length > 1
              ? `第 ${idx + 1}/${chunks.length} 段未生效，剩余内容已保留`
              : '自动填入未生效，内容已保留（且已复制到剪贴板）'
          );
          return;
        }
        idx++;
        if (idx < chunks.length) gapTimer = setTimeout(next, GAP);
        else next();
      });
    };

    // 统一逻辑：原框已有文字时先清空，确认已清空后再粘贴
    if (existing.length > 0) {
      const isMac = /Mac/i.test(navigator.platform || '');
      t.focus();
      try {
        document.execCommand('selectAll', false, null);
      } catch (e) {}
      fireKey(t, 'a', 'KeyA', 65, { ctrlKey: !isMac, metaKey: isMac });
      setTimeout(() => {
        if (aborted) return;
        try {
          t.dispatchEvent(
            new InputEvent('beforeinput', {
              inputType: 'deleteContentBackward',
              bubbles: true,
              cancelable: true,
            })
          );
        } catch (e) {}
        fireKey(t, 'Backspace', 'Backspace', 8);
        waitFor(() => !norm(t.innerText), 450, (cleared) => {
          if (aborted) return;
          if (cleared) return next();
          finishJob();
          openBox(v);
          toast('未能清空原框旧文字，请先清空原框后再试（内容已保留）');
        });
      }, 80);
    } else {
      next();
    }
  };

  const closeCancel = () => {
    const b = document.getElementById('__zh_box');
    if (!b) return;
    const ta = b.querySelector('#__zh_ta');
    draft = ta ? ta.value : '';
    b.remove();
    if (draft.trim()) toast('草稿已保留，下次打开自动恢复');
  };

  const openBox = (restore) => {
    const ex = document.getElementById('__zh_box');
    if (ex) {
      const eta = document.getElementById('__zh_ta');
      if (eta) {
        if (restore) eta.value = restore;
        eta.focus();
        setTimeout(() => eta.focus(), 30);
      }
      return;
    }

    const tEl = getEl();
    if (!tEl) {
      toast('当前页面未找到 Antigravity 输入框');
      return;
    }

    const d = mk(
      'div',
      'position:fixed;z-index:2147483647;background:#fff;border:2px solid #1a73e8;' +
        'border-radius:18px;padding:10px 14px 8px;box-shadow:0 8px 24px rgba(0,0,0,.16);' +
        'box-sizing:border-box;font-family:sans-serif;display:flex;flex-direction:column;' +
        'justify-content:space-between;',
      { id: '__zh_box' }
    );
    placeBox(d, tEl);

    const ta = mk(
      'textarea',
      'width:100%;display:block;box-sizing:border-box;font-size:15px;line-height:1.5;' +
        'padding:2px 0;border:none;outline:none;background:transparent;resize:none;' +
        'max-height:260px;overflow-y:auto;',
      { id: '__zh_ta', rows: 1 }
    );
    const bar = mk(
      'div',
      'font-size:11px;color:#777;margin-top:6px;padding-top:4px;border-top:1px solid #f0f0f0;' +
        'display:flex;justify-content:space-between;align-items:center;'
    );
    const tip = mk('span');
    const closeBtn = mk(
      'button',
      'border:none;background:none;color:#666;cursor:pointer;font-size:13px;',
      { id: '__zh_close', type: 'button', title: '关闭（保留草稿）', textContent: '✕' }
    );
    bar.append(tip, closeBtn);
    d.append(ta, bar);
    document.body.appendChild(d);

    const updateUI = () => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(Math.max(ta.scrollHeight, 26), 260) + 'px';
      const len = Array.from(ta.value).length;
      if (len > LIMIT) {
        const n = Math.ceil(len / CHUNK);
        tip.textContent = `⚠ 已输入 ${len} 字（超 ${LIMIT}），提交将分 ${n} 段、每段间隔 2 秒`;
        tip.style.color = '#d93025';
      } else {
        tip.textContent = 'Enter 发送 / Ctrl+Enter 仅填入 / Shift+Enter 换行';
        tip.style.color = '#777';
      }
    };

    const existingText = (tEl.innerText || '').replace(/\n+$/, '');
    ta.value = restore || draft || existingText;
    updateUI();

    [
      'keydown',
      'keyup',
      'keypress',
      'compositionstart',
      'compositionupdate',
      'compositionend',
      'input',
    ].forEach((ev) => ta.addEventListener(ev, (e) => e.stopPropagation()));

    ta.addEventListener('compositionend', () => {
      compEndAt = Date.now();
    });
    ta.addEventListener('input', updateUI);

    const focusTa = () => {
      if (ta.isConnected && document.activeElement !== ta) {
        ta.focus();
        ta.selectionStart = ta.selectionEnd = ta.value.length;
      }
    };
    focusTa();
    setTimeout(focusTa, 30);
    setTimeout(focusTa, 120);

    closeBtn.onclick = closeCancel;

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeCancel();
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey) return;
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (Date.now() - compEndAt <= 80) return;
      const autoSend = !(e.ctrlKey || e.metaKey);
      const v = ta.value;
      d.remove();
      commitText(v, autoSend);
    });
  };

  dot.onclick = (e) => {
    e.stopPropagation();
    if (document.getElementById('__zh_box')) closeCancel();
    else openBox();
  };

  const onClick = (e) => {
    if (
      e.target.closest &&
      (e.target.closest('#__zh_box') || e.target.closest('#__zh_dot'))
    ) {
      return;
    }
    if (!e.altKey && getEl(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      openBox();
      return;
    }
    const b = document.getElementById('__zh_box');
    if (b) {
      const ta = b.querySelector('#__zh_ta');
      if (!ta || !ta.value.trim()) closeCancel();
    }
  };

  document.addEventListener('click', onClick, true);

  window.__zhAutoOff = () => {
    if (stopJob) stopJob();
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('resize', onResize);
    clearInterval(timer);
    const b = document.getElementById('__zh_box');
    const ta = b && b.querySelector('#__zh_ta');
    const left = (ta ? ta.value : draft) || '';
    if (b) b.remove();
    dot.remove();
    delete window.__zhAutoOff;
    if (left.trim() && navigator.clipboard) {
      navigator.clipboard.writeText(left).catch(() => {});
      toast('已关闭中文输入助手（未发送内容已复制到剪贴板）');
    } else {
      toast('已关闭中文输入助手');
    }
  };

  toast('中文输入助手已开启');
})();
