(function () {
  var dialog = document.getElementById('history-dialog');
  var openBtn = document.getElementById('history-open');
  var backBtn = document.getElementById('history-back');
  var title = document.getElementById('history-title');
  var body = document.getElementById('history-body');
  var request = 0; // ignores responses that arrive after the view has changed

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function show(load, render) {
    var current = ++request;
    var loading = el('div', 'history-state');
    loading.setAttribute('role', 'status');
    loading.appendChild(el('span', 'spinner'));
    loading.appendChild(el('span', '', 'Loading history…'));
    body.replaceChildren(loading);

    load()
      .then(function (rows) {
        if (current === request) render(rows);
      })
      .catch(function (err) {
        if (current !== request) return;
        console.warn('Chat history could not be loaded:', err.message);
        var state = el('div', 'history-state');
        var banner = el('p', 'banner banner-danger', 'Chat history could not be loaded. Check your connection and try again.');
        banner.setAttribute('role', 'alert');
        var retry = el('button', 'btn-outline', 'Retry');
        retry.type = 'button';
        retry.addEventListener('click', function () { show(load, render); });
        state.append(banner, retry);
        body.replaceChildren(state);
      });
  }

  function empty() {
    body.replaceChildren(el('div', 'history-state', 'No chat history yet'));
  }

  function showList() {
    title.textContent = 'Chat history';
    backBtn.hidden = true;
    show(window.db.listContracts, function (rows) {
      if (!rows.length) return empty();
      var list = el('ul', 'history-list');
      rows.forEach(function (row) {
        var button = el('button', 'history-item');
        button.type = 'button';
        var count = row.question_count + (row.question_count === 1 ? ' question' : ' questions');
        button.appendChild(el('span', 'history-name', row.contract_name));
        button.appendChild(el('span', 'history-meta',
          count + ' · ' + new Date(row.last_message_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })));
        button.addEventListener('click', function () { showConversation(row.contract_name); });
        var item = el('li');
        item.appendChild(button);
        list.appendChild(item);
      });
      body.replaceChildren(list);
    });
  }

  function showConversation(name) {
    title.textContent = name;
    backBtn.hidden = false;
    backBtn.focus();
    show(function () { return window.db.conversation(name); }, function (rows) {
      if (!rows.length) return empty();
      var thread = el('div', 'messages');
      rows.forEach(function (row) { thread.append.apply(thread, window.chatUI.turnNodes(row)); });
      body.replaceChildren(thread);
    });
  }

  openBtn.addEventListener('click', function () {
    dialog.showModal();
    showList(); // refetched every time the panel opens
  });
  backBtn.addEventListener('click', showList);
  document.getElementById('history-close').addEventListener('click', function () {
    dialog.close();
    openBtn.focus();
  });
})();
