// Small Supabase REST client (no SDK). Uses only the anon/publishable key; access is limited by RLS.
(function () {
  var LIMIT = 200;

  function request(path, options) {
    var cfg = window.APP_CONFIG || {};
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      return Promise.reject(new Error('Supabase is not configured. Check config.js.'));
    }
    options = options || {};
    options.headers = Object.assign({ apikey: cfg.SUPABASE_ANON_KEY }, options.headers);
    if (window.AbortSignal && AbortSignal.timeout) options.signal = AbortSignal.timeout(10000);
    return fetch(cfg.SUPABASE_URL + '/rest/v1/' + path, options).then(function (res) {
      if (!res.ok) throw new Error('Supabase request failed (' + res.status + ').');
      return res;
    });
  }

  function insert(table, row) {
    return request(table, {
      method: 'POST',
      keepalive: true, // lets a save finish if the page is reloaded right away
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row)
    });
  }

  var lastSave = Promise.resolve();

  window.db = {
    insertFeedback: function (row) { return insert('feedback', row); },

    // Never rejects: a failed save must not affect the chat
    saveChat: function (row) {
      var save = insert('chat_messages', row).catch(function (err) {
        console.warn('Chat message was not saved:', err.message);
      });
      lastSave = Promise.all([lastSave, save]);
      return save;
    },

    // Reads wait for in-flight saves so new messages show up straight away
    listContracts: function () {
      return lastSave.then(function () {
        return request('chat_history?select=contract_name,question_count,last_message_at' +
          '&order=last_message_at.desc&limit=' + LIMIT);
      }).then(function (res) { return res.json(); });
    },

    // Latest rows for one contract, returned oldest first
    conversation: function (name) {
      return lastSave.then(function () {
        return request('chat_messages?select=question,response,citation,reasoning,created_at' +
          '&contract_name=eq.' + encodeURIComponent(name) +
          '&order=created_at.desc&limit=' + LIMIT);
      }).then(function (res) { return res.json(); })
        .then(function (rows) { return rows.reverse(); });
    }
  };

  window.contractNameFrom = function (fileName) {
    return String(fileName || '').replace(/\.[^.\/\\]+$/, '').trim() || 'Untitled contract';
  };
})();
