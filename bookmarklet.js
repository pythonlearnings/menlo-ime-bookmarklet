(() => {
  if (window.__zhAutoOff) {
    window.__zhAutoOff();
    return;
  }

  const AGY = '[data-lexical-editor="true"][aria-label="Message input"]';

  const getEl = (node) => {
    const selector = document.querySelector(AGY)
      ? AGY
      : '[contenteditable="true"],textarea';
    const el = node
      ? node.closest && node.closest(selector)
      : document.querySelector(selector);
    if (!el || el.id === '__zh_ta') return null;
    const r = el.getBoundingClientRect();
    return r.width > 100 && r.height > 16 ? el : null;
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

  let compEndAt = 0;
  let curTarget = null;

  const toast = (msg) => {
    const s = document.createElement('div');
    s.textContent = msg;
    s.style =
      'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
      'background:#1a73e8;color:#fff;padding:8px 14px;border-radius:10px;font-size:13px;' +
      'font-family:sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.2);pointer-events:none;';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 2200);
  };

  const dot = document.createElement('div');
  dot.id = '__zh_dot';
  dot.title = '中文输入助手（点击打开/关闭，点书签退出）';
  dot.textContent = '中';
  dot.style =
    'position:fixed;z-index:2147483647;width:24px;height:24px;line-height:24px;text-align:center;' +
    'border-radius:50%;background:#1a73e8;color:#fff;font-size:12px;font-family:sans-serif;' +
    'cursor:pointer;opacity:.7;box-shadow:0 2px 6px rgba(0,0,0,.2);user-select:none;' +
    'transition:opacity .15s;display:none;';
  dot.onmouseenter = () => (dot.style.opacity = '1');
  dot.onmouseleave = () => (dot.style.opacity = '.7');
  document.body.appendChild(dot);

  const placeDot = () => {
    const el = curTarget && curTarget.isConnected ? curTarget : getEl();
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

  placeDot();
  const timer = setInterval(placeDot, 500);
  window.addEventListener('resize', placeDot);

  const sendNow = (t) => {
    t.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      })
    );
    setTimeout(() => {
      const txt = (t.tagName === 'TEXTAREA' ? t.value : t.innerText) || '';
      if (txt.trim()) {
        const btn = [...document.querySelectorAll('button')].find(
          (b) =>
            !b.disabled &&
            /send|submit|发送/i.test(
              b.getAttribute('aria-label') || b.title || b.textContent || ''
            )
        );
        if (btn) btn.click();
      }
    }, 120);
  };

  const commitText = (v, autoSend, target) => {
    if (!v || !v.trim()) return;
    if (navigator.clipboard) navigator.clipboard.writeText(v).catch(() => {});

    const t = target && target.isConnected ? target : getEl();
    if (!t) {
      openBox(null, v);
      toast('未找到输入框，内容已保留');
      return;
    }

    if (t.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value'
      ).set;
      setter.call(t, t.value + v);
      t.dispatchEvent(new Event('input', { bubbles: true }));
      t.focus();
      if (autoSend) setTimeout(() => sendNow(t), 100);
      return;
    }

    t.focus();
    setTimeout(() => {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', v);
        t.dispatchEvent(
          new ClipboardEvent('paste', {
            clipboardData: dt,
            bubbles: true,
            cancelable: true,
          })
        );
      } catch (err) {
        try {
          document.execCommand('insertText', false, v);
        } catch (e2) {}
      }

      setTimeout(() => {
        if (!(t.innerText || '').trim()) {
          openBox(t, v);
          toast('自动填入未生效，内容已保留（且已复制到剪贴板）');
          return;
        }
        if (autoSend) sendNow(t);
      }, 120);
    }, 100);
  };

  const closeCancel = () => {
    const b = document.getElementById('__zh_box');
    if (b) b.remove();
  };

  const openBox = (target, restore) => {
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

    const tEl = target && target.isConnected ? target : getEl();
    if (!tEl) {
      toast('当前页面未找到输入框');
      return;
    }

    curTarget = tEl;
    const card = findCard(tEl);
    const r = card.getBoundingClientRect();
    const br = Math.max(parseFloat(getComputedStyle(card).borderRadius) || 18, 14);
    const w = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const bottom = Math.max(4, window.innerHeight - r.bottom);

    const d = document.createElement('div');
    d.id = '__zh_box';
    d.style =
      `position:fixed;bottom:${bottom}px;left:${left}px;width:${w}px;` +
      `min-height:${Math.max(r.height, 64)}px;z-index:2147483647;background:#fff;` +
      `border:2px solid #1a73e8;border-radius:${br}px;padding:10px 14px 8px;` +
      `box-shadow:0 8px 24px rgba(0,0,0,.16);box-sizing:border-box;font-family:sans-serif;` +
      `display:flex;flex-direction:column;justify-content:space-between;`;

    d.innerHTML =
      '<textarea id="__zh_ta" rows="1" style="width:100%;display:block;box-sizing:border-box;' +
      'font-size:15px;line-height:1.5;padding:2px 0;border:none;outline:none;background:transparent;' +
      'resize:none;max-height:260px;overflow-y:auto;"></textarea>' +
      '<div style="font-size:11px;color:#777;margin-top:6px;padding-top:4px;border-top:1px solid #f0f0f0;' +
      'display:flex;justify-content:space-between;align-items:center;">' +
      '<span>Enter 发送 / Ctrl+Enter 仅填入 / Shift+Enter 换行</span>' +
      '<span><button id="__zh_fill" style="border:1px solid #ddd;background:#f8f9fa;color:#333;' +
      'border-radius:6px;padding:1px 8px;margin-right:6px;cursor:pointer;font-size:11px;">仅填入</button>' +
      '<button id="__zh_close" title="取消并关闭" style="border:none;background:none;color:#666;' +
      'cursor:pointer;font-size:13px;">✕</button></span></div>';

    document.body.appendChild(d);

    const ta = d.querySelector('#__zh_ta');
    const fit = () => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(Math.max(ta.scrollHeight, 26), 260) + 'px';
    };

    ta.value = restore || '';
    fit();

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
    ta.addEventListener('input', fit);

    const focusTa = () => {
      if (!ta.isConnected) return;
      if (document.activeElement !== ta) {
        ta.focus();
        ta.selectionStart = ta.selectionEnd = ta.value.length;
      }
    };
    focusTa();
    setTimeout(focusTa, 30);
    setTimeout(focusTa, 120);

    d.querySelector('#__zh_close').onclick = closeCancel;
    d.querySelector('#__zh_fill').onclick = () => {
      const v = ta.value;
      d.remove();
      commitText(v, false, curTarget);
    };

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeCancel();
      } else if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        Date.now() - compEndAt > 80
      ) {
        e.preventDefault();
        const autoSend = !(e.ctrlKey || e.metaKey);
        const v = ta.value;
        d.remove();
        commitText(v, autoSend, curTarget);
      }
    });
  };

  dot.onclick = (e) => {
    e.stopPropagation();
    if (document.getElementById('__zh_box')) {
      closeCancel();
    } else {
      openBox(getEl());
    }
  };

  const onClick = (e) => {
    if (
      e.target.closest &&
      (e.target.closest('#__zh_box') || e.target.closest('#__zh_dot'))
    ) {
      return;
    }
    const el = !e.altKey && getEl(e.target);
    if (el) {
      e.preventDefault();
      e.stopPropagation();
      openBox(el);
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
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('resize', placeDot);
    clearInterval(timer);
    closeCancel();
    dot.remove();
    delete window.__zhAutoOff;
    toast('已关闭中文输入助手');
  };

  toast('中文输入助手已开启');
})();
