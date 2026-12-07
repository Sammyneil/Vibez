(function () {
  var CONFIG = {
    VERIFY_ENDPOINT: '/api/verify',
    SUBMIT_ENDPOINT: '/api/submit',
    STORAGE_KEY: 'vibez_airdrop_progress_v3',
    LEGACY_STORAGE_KEY: 'vibez_airdrop_v2',
    PROGRESS_TTL_MS: 30 * 24 * 60 * 60 * 1000
  };
  var X_ACCOUNT = 'Vibez_coin';
  var POST_ID = '2125564862365364671';
  var POST_URL = 'https://x.com/' + X_ACCOUNT + '/status/' + POST_ID;
  var X_LIKE_URL = 'https://x.com/intent/like?tweet_id=' + POST_ID;
  var X_RETWEET_URL = 'https://x.com/intent/retweet?tweet_id=' + POST_ID;
  var X_REPLY_URL = 'https://x.com/intent/tweet?in_reply_to=' + POST_ID;
  var TASKS = [
    { id: 'x', type: 'xapi', apiTask: 'x', icon: 'fa-brands fa-x-twitter', title: 'Follow us on X', desc: 'Connect your X account. Vibez checks your follow through the X API.', links: [{ label: 'Open @' + X_ACCOUNT, url: 'https://x.com/' + X_ACCOUNT, icon: 'fa-brands fa-x-twitter' }] },
    { id: 'like', type: 'xapi', apiTask: 'like', icon: 'fa-solid fa-heart', title: 'Like the launch post', desc: 'Like the official Vibez launch post. We verify the like through the X API.', links: [{ label: 'Like', url: X_LIKE_URL, icon: 'fa-solid fa-heart' }] },
    { id: 'repost', type: 'xapi', apiTask: 'repost', icon: 'fa-solid fa-retweet', title: 'Repost the launch post', desc: 'Repost the official Vibez launch post. We verify the repost through the X API.', links: [{ label: 'Retweet', url: X_RETWEET_URL, icon: 'fa-solid fa-retweet' }] },
    { id: 'comment', type: 'xlink', icon: 'fa-solid fa-comment', title: 'Comment', desc: 'Comment on our launch post, then paste the link to your comment.', postUrl: X_REPLY_URL, placeholder: 'https://x.com/yourname/status/…' },
    { id: 'tg', type: 'telegram', icon: 'fa-brands fa-telegram', title: 'Join our Telegram', desc: 'Join the community channel. Membership is checked securely.', links: [{ label: 'Open Telegram', url: 'https://t.me/vibecoinonsoll', icon: 'fa-brands fa-telegram' }] },
    { id: 'email', type: 'email', icon: 'fa-solid fa-envelope', title: 'Drop your email', desc: 'Used for airdrop updates and announcements.', placeholder: 'you@example.com' },
    { id: 'wallet', type: 'address', icon: 'fa-solid fa-wallet', title: 'Submit your Solana address', desc: 'The public wallet address that will receive your share.', placeholder: 'Your Solana wallet address' }
  ];
  var listEl = document.getElementById('tk-list');
  if (!listEl) return;
  window.vibezAirdropV2 = true;
  var editing = {};
  var drafts = {};
  var state = load();
  var telegramBotId = '';
  var telegramAuth = null;
  var xConnected = false;
  var xUsername = '';
  var xUserId = '';
  var disconnecting = false;
  var xAutoCheckInFlight = false;
  var xLastAutoCheckAt = 0;
  var X_AUTO_CHECK_INTERVAL_MS = 15 * 60 * 1000;
  var draftSaveTimer = null;
  var draftLoadedForUser = '';

  function draftValues() {
    return {
      email: (drafts.email !== undefined ? drafts.email : ((state.email || {}).value || '')).trim(),
      walletAddress: (drafts.wallet !== undefined ? drafts.wallet : ((state.wallet || {}).value || '')).trim(),
      commentUrl: (drafts.comment !== undefined ? drafts.comment : ((state.comment || {}).value || '')).trim()
    };
  }

  function saveDraftNow() {
    if (!xConnected || !xUserId) return Promise.resolve();
    var consent = document.getElementById('tk-consent');
    if (!consent || !consent.checked) return Promise.resolve();
    var values = draftValues();
    if (!values.email && !values.walletAddress && !values.commentUrl) return Promise.resolve();
    return fetch('/api/airdrop-draft', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consent: true, email: values.email, walletAddress: values.walletAddress, commentUrl: values.commentUrl })
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Draft could not be saved.');
        return data;
      });
    });
  }

  function queueDraftSave() {
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(function () {
      draftSaveTimer = null;
      saveDraftNow().catch(function (error) {
        var status = document.getElementById('tk-submit-status');
        if (status) status.textContent = error.message || 'Your draft could not be saved. Keep this page open until it saves.';
      });
    }, 700);
  }

  function loadServerDraft(userId) {
    if (!userId || draftLoadedForUser === userId) return;
    draftLoadedForUser = userId;
    fetch('/api/airdrop-draft', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok || !data.ok) throw new Error(data.error || 'Draft could not be restored.');
          if (!data.draft || xUserId !== userId) return;
          var draft = data.draft;
          if (typeof draft.email === 'string' && draft.email) {
            state.email = { value: draft.email, saved: true };
            drafts.email = draft.email;
          }
          if (typeof draft.commentUrl === 'string' && draft.commentUrl && !(state.comment && state.comment.verified)) drafts.comment = draft.commentUrl;
          if (typeof draft.walletAddress === 'string' && draft.walletAddress) {
            state.wallet = { value: draft.walletAddress, saved: true };
            drafts.wallet = draft.walletAddress;
          }
          var consent = document.getElementById('tk-consent');
          if (consent) consent.checked = true;
          render();
          var status = document.getElementById('tk-submit-status');
          if (status && (draft.email || draft.walletAddress || draft.commentUrl)) status.textContent = 'Your saved draft has been restored. Review your details before submitting.';
        });
      })
      .catch(function () {
        // A missing or temporarily unavailable draft must not block the airdrop form.
      });
  }

  function deleteServerDraft() {
    return fetch('/api/airdrop-draft', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Draft cleanup failed.');
        return data;
      });
    });
  }

  function load() {
    var saved = {};
    try {
      // Migrate only non-identifying progress from the old store, then delete it.
      var raw = localStorage.getItem(CONFIG.STORAGE_KEY) || localStorage.getItem(CONFIG.LEGACY_STORAGE_KEY);
      saved = raw ? JSON.parse(raw) : {};
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
      var age = Date.now() - Number(saved.savedAt || 0);
      if (saved.savedAt && (!Number.isFinite(age) || age > CONFIG.PROGRESS_TTL_MS || age < 0)) saved = {};
      var clean = { version: 3, savedAt: Date.now() };
      ['x', 'like', 'repost'].forEach(function (id) {
        var entry = saved[id] && typeof saved[id] === 'object' ? saved[id] : {};
        var opened = {};
        if (entry.opened && typeof entry.opened === 'object') {
          Object.keys(entry.opened).slice(0, 4).forEach(function (key) {
            if (/^\d{1,2}$/.test(key) && entry.opened[key] === true) opened[key] = true;
          });
        }
        clean[id] = { opened: opened };
      });
      clean.submitted = saved.submitted === true;
      localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(clean));
      localStorage.removeItem(CONFIG.LEGACY_STORAGE_KEY);
      return clean;
    } catch (e) {
      // Storage can be disabled or full; the form still works in memory.
      try { localStorage.removeItem(CONFIG.LEGACY_STORAGE_KEY); } catch (ignore) {}
      return { version: 3 };
    }
  }
  function save() {
    // Persist only non-identifying task progress. Never serialize participant fields
    // (email, wallet, reply URL) or Telegram identity/authentication data.
    var clean = { version: 3, savedAt: Date.now(), submitted: state.submitted === true };
    ['x', 'like', 'repost'].forEach(function (id) {
      var entry = state[id] && typeof state[id] === 'object' ? state[id] : {};
      var opened = {};
      if (entry.opened && typeof entry.opened === 'object') {
        Object.keys(entry.opened).slice(0, 4).forEach(function (key) {
          if (/^\d{1,2}$/.test(key) && entry.opened[key] === true) opened[key] = true;
        });
      }
      clean[id] = { opened: opened };
    });
    try {
      localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(clean));
      localStorage.removeItem(CONFIG.LEGACY_STORAGE_KEY);
    } catch (e) {}
  }
  function getTask(id) { return TASKS.filter(function (task) { return task.id === id; })[0]; }
  function isEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value); }
  function isSolAddress(value) {
  if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let decoded = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let byteLength = 0;
  while (decoded > 0n) {
    byteLength++;
    decoded >>= 8n;
  }
  for (let i = 0; i < value.length && value[i] === '1'; i++) byteLength++;
  return byteLength === 32;
}
  function compareIds(a, b) { return a.length !== b.length ? (a.length < b.length ? -1 : 1) : (a === b ? 0 : (a < b ? -1 : 1)); }
  function bad(message) { return { ok: false, msg: message, value: '', user: '' }; }
  function checkComment(raw) {
    var url;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { return bad('That is not a valid link. Paste the full link to your comment.'); }
    var host = url.hostname.toLowerCase().replace(/^(www|mobile)\./, '');
    if (host !== 'x.com' && host !== 'twitter.com') return bad('Please paste a link from x.com.');
    var match = url.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})(?:\/.*)?$/);
    if (!match) return bad('The link should look like x.com/yourname/status/123…');
    if (match[2] === POST_ID) return bad('That is the link to our post. Paste the link to your own comment.');
    if (match[1].toLowerCase() === X_ACCOUNT.toLowerCase()) return bad("That link is from our own account. Paste your comment's link.");
    return { ok: true, msg: 'Link format looks good. The server will verify that this is a direct reply to the official Vibez post when you submit.', value: 'https://x.com/' + match[1] + '/status/' + match[2], user: match[1] };
  }
  function validate(task, raw) {
    var value = (raw || '').trim();
    if (!value) return bad(task.type === 'email' ? 'Please enter your email address.' : task.type === 'address' ? 'Please enter your Solana address.' : 'Please paste the link to your comment.');
    if (task.type === 'email') return isEmail(value) ? { ok: true, msg: '', value: value } : bad('Please enter a valid email address.');
    if (task.type === 'address') return isSolAddress(value) ? { ok: true, msg: '', value: value } : bad("That doesn't look like a valid Solana address. Check it and try again.");
    return checkComment(value);
  }
  function isDone(task) {
    var entry = state[task.id] || {};
    if (task.type === 'xapi') return !!entry.verified;
    if (task.type === 'xlink' || task.type === 'link' || task.type === 'telegram') return !!entry.verified;
    return !!entry.saved && validate(task, entry.value).ok;
  }
  function allOpened(task, entry) {
    var opened = (entry || {}).opened || {};
    return task.links.every(function (link, index) { return !!opened[index]; });
  }
  function taskHTML(task, index) {
    var entry = state[task.id] || {};
    var done = isDone(task);
    var label = task.type === 'xapi' || task.type === 'xlink' || task.type === 'link' || task.type === 'telegram' ? 'Verified' : 'Saved';
    var html = '<div class="tk-task' + (done ? ' done' : '') + '" data-id="' + task.id + '"><div class="tk-head"><div class="tk-icon"><i class="' + task.icon + '"></i></div><div class="tk-info"><div class="tk-title"><span class="tk-num">' + (index + 1) + '</span>' + task.title + '</div><p class="tk-desc">' + task.desc + '</p></div><span class="tk-pill' + (done ? ' ok' : '') + '">' + (done ? '<i class="fa-solid fa-check"></i> ' + label : 'Pending') + '</span></div>';
    if (task.type === 'xapi') {
      if (done) html += '<div class="tk-actions"><button class="tk-btn success" type="button" disabled><i class="fa-solid fa-circle-check"></i> Verified</button></div>';
      else {
        html += '<div class="tk-actions"><a class="tk-btn primary" href="' + task.links[0].url + '" target="_blank" rel="noopener noreferrer"><i class="' + task.links[0].icon + '"></i> ' + task.links[0].label + '</a>';
        if (!xConnected) html += '<button class="tk-btn" type="button" data-action="connect-x"><i class="fa-brands fa-x-twitter"></i> Connect X account</button>';
        else html += '<button class="tk-btn" type="button" data-action="verify-x"><i class="fa-solid fa-shield-halved"></i> Verify</button>';
        html += '</div>';
      }
    } else if (task.type === 'link' || task.type === 'telegram') {
      if (done) html += '<div class="tk-actions"><button class="tk-btn success" type="button" disabled><i class="fa-solid fa-circle-check"></i> Verified</button></div>';
      else {
        var opened = entry.opened || {};
        html += '<div class="tk-actions">' + task.links.map(function (link, i) { return '<a class="tk-btn ' + (opened[i] ? 'success' : 'primary') + '" data-action="open" data-i="' + i + '" href="' + link.url + '" target="_blank" rel="noopener noreferrer"><i class="' + (opened[i] ? 'fa-solid fa-check' : link.icon) + '"></i> ' + link.label + '</a>'; }).join('');
        html += '<button class="tk-btn" type="button" data-action="verify"' + (allOpened(task, entry) ? '' : ' disabled') + '><i class="fa-solid fa-shield-halved"></i> ' + 'Verify' + '</button></div>';
      }
    } else if (task.type === 'xlink') {
      if (done) {
        html += '<div class="tk-actions"><button class="tk-btn success" type="button" disabled><i class="fa-solid fa-circle-check"></i> Verified</button></div>';
        html += '<div class="tk-form"><input class="tk-input" type="text" value="' + (entry.value || '') + '" readonly aria-label="Verified comment link"></div>';
      } else {
        html += '<div class="tk-actions"><a class="tk-btn primary" href="' + task.postUrl + '" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-x-twitter"></i > Comment</a></div>';
        html += '<div class="tk-form"><input class="tk-input" type="url" placeholder="' + task.placeholder + '" aria-label="Link to your X comment" autocomplete="off" spellcheck="false" autocapitalize="off" inputmode="url" value="' + (drafts[task.id] || entry.value || '') + '"><button class="tk-btn primary" type="button" data-action="verify-comment"><i class="fa-solid fa-shield-halved"></i> Verify</button></div>';
      }
    } else {
      var locked = entry.saved && !editing[task.id];
      html += '<div class="tk-form"><input class="tk-input" type="' + (task.type === 'email' ? 'email' : 'text') + '" placeholder="' + task.placeholder + '" aria-label="' + task.title + '" autocomplete="' + (task.type === 'email' ? 'email' : 'off') + '" spellcheck="false" autocapitalize="off"' + (locked ? ' readonly' : '') + '>';
      html += locked ? '<button class="tk-btn" type="button" data-action="edit"><i class="fa-solid fa-pen"></i> Edit</button>' : '<button class="tk-btn primary" type="button" data-action="save"><i class="fa-solid fa-floppy-disk"></i> ' + (entry.saved ? 'Update' : 'Save') + '</button>' + (entry.saved ? '<button class="tk-btn" type="button" data-action="cancel">Cancel</button>' : '');
      html += '</div>';
    }
    return html + '<div class="tk-msg" role="status" aria-live="polite"></div></div>';
  }
  function render() {
    var oldInputs = listEl.querySelectorAll('.tk-input');
    for (var i = 0; i < oldInputs.length; i++) {
      var input = oldInputs[i];
      if (!input.readOnly) drafts[input.closest('.tk-task').getAttribute('data-id')] = input.value;
    }
    listEl.innerHTML = TASKS.map(taskHTML).join('');
    var accountPanel = document.getElementById('tk-x-account');
    if (accountPanel) {
      accountPanel.hidden = !xConnected;
      var accountName = document.getElementById('tk-x-account-name');
      var disconnectButton = document.getElementById('tk-x-disconnect');
      if (accountName) accountName.textContent = xUsername ? '@' + xUsername : 'Connected X account';
      if (disconnectButton) disconnectButton.disabled = disconnecting;
    }
    var inputs = listEl.querySelectorAll('.tk-input');
    for (var j = 0; j < inputs.length; j++) {
      var field = inputs[j];
      var id = field.closest('.tk-task').getAttribute('data-id');
      field.value = !field.readOnly && drafts[id] !== undefined ? drafts[id] : ((state[id] || {}).value || '');
    }
    var count = TASKS.filter(isDone).length;
    var percent = Math.round((count / TASKS.length) * 100);
    document.getElementById('tk-count').textContent = String(count);
    document.getElementById('tk-total').textContent = String(TASKS.length);
    document.getElementById('tk-fill').style.width = percent + '%';
    document.getElementById('tk-bar').setAttribute('aria-valuenow', String(percent));
    document.getElementById('tk-final').hidden = count !== TASKS.length;
    var submitButton = document.getElementById('tk-submit-btn');
    var submitStatus = document.getElementById('tk-submit-status');
    if (state.submitted && submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML = '<i class="fa-solid fa-circle-check"></i> Entry submitted';
      if (submitStatus) submitStatus.textContent = 'Your entry has been received by Vibez.';
    }
  }
  function say(card, text, ok) {
    var message = card.querySelector('.tk-msg');
    if (message) { message.textContent = text; message.className = 'tk-msg' + (ok ? ' ok' : ''); }
  }
  function loadTelegramWidget() {
    if (!CONFIG.VERIFY_ENDPOINT) return;
    fetch(CONFIG.VERIFY_ENDPOINT).then(function (response) { return response.ok ? response.json() : {}; }).then(function (data) {
      if (!data.telegramBotId) return;
      telegramBotId = String(data.telegramBotId);
      var script = document.createElement('script');
      script.src = 'https://telegram.org/js/telegram-widget.js?22';
      script.async = true;
      document.head.appendChild(script);
    }).catch(function () {});
  }
  function verifyTelegram() {
    return new Promise(function (resolve, reject) {
      if (!window.Telegram || !window.Telegram.Login) return reject(new Error('Telegram login not loaded'));
      window.Telegram.Login.auth({ bot_id: telegramBotId, request_access: false }, function (user) {
        if (!user) return resolve(false);
        fetch(CONFIG.VERIFY_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'tg', telegram: user }) })
          .then(function (response) { return response.json(); }).then(function (data) {
            if (data.verified) {
              telegramAuth = user;
              state.tg = { telegramId: data.telegramId, telegramUsername: user.username || '', verified: true };
            }
            resolve(!!data.verified);
          }).catch(reject);
      });
    });
  }
  function verify(task, button, card) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Checking…';
    var result = task.type === 'telegram' ? (telegramBotId ? verifyTelegram() : Promise.resolve(false)) : Promise.resolve(false);
    result.then(function (ok) {
      if (ok) {
        state[task.id] = Object.assign({}, state[task.id], { verified: true });
        save(); render();
      } else {
        button.disabled = false;
        button.innerHTML = '<i class="fa-solid fa-shield-halved"></i> ' + 'Verify';
        say(card, 'Telegram membership could not be confirmed. Try again after joining the channel.');
      }
    }).catch(function () { button.disabled = false; say(card, 'Something went wrong. Please try again.'); });
  }
  function clearXProgress() {
    ['x', 'like', 'repost', 'comment'].forEach(function (id) { state[id] = {}; });
    delete drafts.comment;
  }
  function checkXConnection() {
    fetch('/api/x-auth/status', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Could not load X account status.');
      return r.json();
    }).then(function (data) {
      var connected = !!(data && data.connected && data.userId);
      var nextUserId = connected ? String(data.userId) : '';
      // Never carry a previous account's in-memory task state into a new session.
      if (nextUserId !== xUserId || !connected) clearXProgress();
      xConnected = connected;
      xUserId = nextUserId;
      xUsername = connected ? String(data.username || '') : '';
      ['x', 'like', 'repost'].forEach(function (id) {
        state[id] = connected && data.verifiedTasks && data.verifiedTasks[id] === true ? { verified: true } : {};
      });
      state.comment = connected && typeof data.commentUrl === 'string' && data.commentUrl
        ? { value: data.commentUrl, verified: true } : {};
      render();
      if (xConnected) { loadServerDraft(xUserId); autoCheckXTasks(); }
    }).catch(function () {
      // A transient status/storage failure is not proof that the OAuth session
      // was disconnected. Keep the last known participant state intact.
      render();
    });
  }
  function disconnectX() {
    if (disconnecting || !xConnected) return;
    disconnecting = true;
    var button = document.getElementById('tk-x-disconnect');
    var message = document.getElementById('tk-x-account-msg');
    if (message) message.textContent = 'Disconnecting…';
    render();
    fetch('/api/x-auth/disconnect', { method: 'POST', credentials: 'same-origin' })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok || !data.ok) throw new Error(data.error || 'Could not disconnect X account.');
          xConnected = false;
          xUserId = '';
          xUsername = '';
          clearXProgress();
          disconnecting = false;
          render();
          if (message) message.textContent = 'X account disconnected.';
        });
      })
      .catch(function (error) {
        disconnecting = false;
        render();
        if (message) message.textContent = error.message || 'Could not disconnect X account. Please try again.';
      });
  }
  function verifyX(task, button, card) {
    var verifyingUserId = xUserId;
    if (!xConnected || !verifyingUserId) return say(card, 'Connect your X account before verifying this task.');
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> ';
    fetch('/api/x-auth/verify', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: task.apiTask, refreshNegative: true })
    }).then(function (response) {
      return response.text().then(function (raw) {
        var data;
        try { data = JSON.parse(raw); }
        catch (parseError) {
          throw new Error('The verification service returned an invalid response (HTTP ' + response.status + '). Please try again later.');
        }
        if (!response.ok || !data.ok) throw new Error(data.error || 'X API verification failed.');
        if (!xConnected || xUserId !== verifyingUserId || String(data.userId || '') !== verifyingUserId) {
          throw new Error('The connected X account changed during verification. Please verify again.');
        }
        if (!data.verified) {
          state[task.id] = {};
          render();
          var refreshedCard = listEl.querySelector('.tk-task[data-id="' + task.id + '"]');
          if (refreshedCard) say(refreshedCard, 'X no longer confirms this action. Complete it again to restore verification.');
          return;
        }
        state[task.id] = { verified: true };
        render();
        var verifiedCard = listEl.querySelector('.tk-task[data-id="' + task.id + '"]');
        if (verifiedCard) say(verifiedCard, 'X currently confirms this action.', true);
      });
    }).catch(function (error) {
      button.disabled = false;
      button.innerHTML = '<i class="fa-solid fa-shield-halved"></i> Verify';
      say(card, error.message || 'Could not verify this X task. Please try again.');
    });
  }

  function autoCheckXTasks() {
    if (!xConnected || !xUserId || xAutoCheckInFlight || document.visibilityState === 'hidden') return;
    var now = Date.now();
    // Use one shared cooldown for initial load, tab returns, and the periodic
    // timer. The server refreshes only evidence older than its cache TTL.
    var elapsed = now - xLastAutoCheckAt;
    if (elapsed < X_AUTO_CHECK_INTERVAL_MS) return;

    // Reconcile only tasks already shown as verified. This avoids spending X
    // API credits checking actions the participant has not completed.
    var pendingIds = ['x', 'like', 'repost'].filter(function (id) {
      return !!(state[id] && state[id].verified === true);
    });
    xLastAutoCheckAt = now;
    if (!pendingIds.length) return;

    var checkingUserId = xUserId;
    xAutoCheckInFlight = true;
    (async function () {
      var updated = false;
      try {
        // Keep each participant's background checks sequential. Concurrent
        // max-cost reservations across Follow/Like/Repost can temporarily hit
        // the shared ceiling even when the eventual reconciled cost is lower.
        for (var i = 0; i < pendingIds.length; i++) {
          if (!xConnected || xUserId !== checkingUserId) break;
          var id = pendingIds[i];
          var task = getTask(id);
          try {
            var response = await fetch('/api/x-auth/verify', {
              method: 'POST', credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ task: task.apiTask })
            });
            var raw = await response.text();
            var data;
            try { data = JSON.parse(raw); }
            catch (error) { throw new Error('Invalid automatic verification response.'); }
            if (!response.ok || !data.ok) throw new Error(data.error || 'Automatic X task check failed.');
            if (!xConnected || xUserId !== checkingUserId || String(data.userId || '') !== checkingUserId) break;
            state[id] = data.verified === true ? { verified: true } : {};
            updated = true;
          } catch (error) {
            // A failed check must not revoke or falsely confirm the last known state.
          }
        }
        if (updated) render();
      } finally {
        xAutoCheckInFlight = false;
      }
    })().catch(function () {
      xAutoCheckInFlight = false;
    });
  }

  function verifyComment(task, button, card) {
    var input = card.querySelector('.tk-input');
    var parsed = validate(task, input && input.value);
    if (!parsed.ok) return say(card, parsed.msg);
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Checking…';
    fetch('/api/x-auth/verify-reply', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commentUrl: parsed.value })
    }).then(function (response) {
      return response.text().then(function (raw) {
        var data;
        try { data = JSON.parse(raw); }
        catch (e) { throw new Error('The verification service returned an invalid response (HTTP ' + response.status + ').'); }
        if (!response.ok || !data.ok) throw new Error(data.error || 'X API comment verification failed.');
        if (!data.verified) throw new Error('X has not confirmed that comment as a direct reply to the Vibez launch post.');
        state[task.id] = { value: parsed.value, verified: true };
        delete drafts[task.id];
        save();
        render();
      });
    }).catch(function (error) {
      button.disabled = false;
      button.innerHTML = '<i class="fa-solid fa-shield-halved"></i> Verify';
      say(card, error.message || 'Could not verify this comment. Please try again.');
    });
  }

  function submitValue(id) {
    var task = getTask(id);
    var card = listEl.querySelector('.tk-task[data-id="' + id + '"]');
    var input = card.querySelector('.tk-input');
    var result = validate(task, input.value);
    if (!result.ok) return say(card, result.msg);
    state[id] = { value: result.value, saved: true };
    delete editing[id];
    delete drafts[id];
    save(); render();
    if (id === 'email' || id === 'wallet') queueDraftSave();
    var fresh = listEl.querySelector('.tk-task[data-id="' + id + '"]');
    if (fresh) say(fresh, task.type === 'xlink' ? 'Saved. Comment by @' + result.user + '.' : 'Saved. You can update it any time.', true);
  }

  function submitEntry() {
    var button = document.getElementById('tk-submit-btn');
    var status = document.getElementById('tk-submit-status');
    var consent = document.getElementById('tk-consent');
    if (state.submitted) return;
    if (!TASKS.every(isDone)) {
      status.textContent = 'Please complete all seven tasks first.';
      return;
    }
    if (!consent || !consent.checked) {
      status.textContent = 'Please agree to the data-use notice before submitting.';
      return;
    }
    if (!CONFIG.SUBMIT_ENDPOINT) {
      status.textContent = 'Submission is not configured yet. Your details remain saved only in this browser.';
      return;
    }
    var email = (state.email || {}).value || '';
    var walletAddress = (state.wallet || {}).value || '';
    var commentUrl = (state.comment || {}).value || '';
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Submitting…';
    status.textContent = 'Sending your entry securely…';
    fetch(CONFIG.SUBMIT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        walletAddress: walletAddress,
        commentUrl: commentUrl,
        consent: true,
        telegramAuth: telegramAuth,
        referralCode: (function () { try { return localStorage.getItem('vibez_ref') || ''; } catch (e) { return ''; } })()
      })
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok || !data.ok) throw new Error(data.error || 'Submission failed. Please try again.');
        state = { submitted: true };
        drafts = {};
        deleteServerDraft().catch(function () {});
        editing = {};
        telegramAuth = null;
        save();
        button.innerHTML = '<i class="fa-solid fa-circle-check"></i> Entry submitted';
        status.textContent = 'Your entry has been received by Vibez. You can close this page.';
      });
    }).catch(function (error) {
      button.disabled = false;
      button.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit my airdrop entry';
      status.textContent = error && error.message ? error.message : 'Could not submit your entry. Please try again.';
    });
  }

  var disconnectButton = document.getElementById('tk-x-disconnect');
  if (disconnectButton) disconnectButton.addEventListener('click', disconnectX);

  listEl.addEventListener('click', function (event) {
    var element = event.target.closest('[data-action]');
    if (!element) return;
    var card = element.closest('.tk-task');
    var id = card.getAttribute('data-id');
    var task = getTask(id);
    var action = element.getAttribute('data-action');
    if (action === 'connect-x') { window.location.href = '/api/x-auth/start'; }
    else if (action === 'verify-x') verifyX(task, element, card);
    else if (action === 'verify-comment') verifyComment(task, element, card);
    else if (action === 'open') {
      var index = element.getAttribute('data-i');
      var entry = state[id] || {};
      var opened = Object.assign({}, entry.opened);
      opened[index] = true;
      state[id] = Object.assign({}, entry, { opened: opened });
      save();
      if (allOpened(task, state[id])) { var verifyButton = card.querySelector('[data-action="verify"]'); if (verifyButton) verifyButton.disabled = false; say(card, 'Done? Press the completion button.', true); }
      else say(card, Object.keys(opened).length + ' of ' + task.links.length + ' steps opened.', true);
    } else if (action === 'verify') verify(task, element, card);
    else if (action === 'save') submitValue(id);
    else if (action === 'edit') { if (task.type === 'xlink' && state[id] && state[id].verified) return; editing[id] = true; render(); var field = listEl.querySelector('.tk-task[data-id="' + id + '"] .tk-input'); if (field) field.focus(); }
    else if (action === 'cancel') { delete editing[id]; delete drafts[id]; render(); }
  });
  listEl.addEventListener('keydown', function (event) {
    var input = event.target;
    if (event.key === 'Enter' && !event.nativeEvent?.isComposing && event.keyCode !== 229 && input.classList && input.classList.contains('tk-input') && !input.readOnly) {
      event.preventDefault();
      submitValue(input.closest('.tk-task').getAttribute('data-id'));
    }
  });
  document.getElementById('tk-submit-btn').addEventListener('click', submitEntry);
  listEl.addEventListener('input', function (event) {
    var input = event.target;
    if (!input.classList || !input.classList.contains('tk-input')) return;
    var card = input.closest('.tk-task');
    if (!card) return;
    var id = card.getAttribute('data-id');
    if (id === 'email' || id === 'wallet' || id === 'comment') {
      drafts[id] = input.value;
      queueDraftSave();
    }
  });
  var consentControl = document.getElementById('tk-consent');
  if (consentControl) consentControl.addEventListener('change', function () {
    if (consentControl.checked) queueDraftSave();
    else {
      if (draftSaveTimer) clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
      deleteServerDraft().catch(function () {
        var status = document.getElementById('tk-submit-status');
        if (status) status.textContent = 'We could not delete your saved draft just now. Please keep this box checked until deletion can be confirmed.';
      });
    }
  });
  loadTelegramWidget();
  render();
  checkXConnection();
  // Revalidate quietly while the task page is open; no participant action needed.
  window.setInterval(autoCheckXTasks, X_AUTO_CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') autoCheckXTasks();
  });
})();
