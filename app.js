(function () {
  var fileInput = document.getElementById('file-input');
  var dropzone = document.getElementById('dropzone');
  var uploadError = document.getElementById('upload-error');
  var viewer = document.getElementById('pdf-viewer');
  var chip = document.getElementById('file-chip');
  var fileName = document.getElementById('file-name');
  var fileSize = document.getElementById('file-size');
  var replaceBtn = document.getElementById('replace-btn');
  var messages = document.getElementById('messages');
  var form = document.getElementById('chat-form');
  var input = document.getElementById('chat-input');
  var sendBtn = document.getElementById('send-btn');
  var currentUrl = null;
  var ingestStatus = document.getElementById('ingest-status');
  var ready = false;     // true once the current contract is indexed
  var ingesting = false;
  var pending = false;
  var contractName = null;

  var config = window.APP_CONFIG || {}; // set in config.js

  function postWebhook(url, body) {
    if (!url) return Promise.reject(new Error('A webhook URL is missing. Check config.js.'));
    return fetch(url, { method: 'POST', body: body });
  }

  function formatSize(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function showError(msg) {
    uploadError.textContent = msg;
    uploadError.hidden = false;
  }

  function setStatus(text, isError) {
    ingestStatus.textContent = text;
    ingestStatus.classList.toggle('failed', !!isError);
    ingestStatus.hidden = !text;
  }

  // Send the PDF once, right after upload. Chat stays locked until it succeeds.
  function ingest(file) {
    ingesting = true;
    ready = false;
    replaceBtn.disabled = true; // one upload at a time: the store is shared
    updateChat();
    setStatus('Indexing contract…');

    var fd = new FormData();
    fd.append('data', file, file.name);
    postWebhook(config.INGEST_URL, fd)
      .then(function (res) {
        if (!res.ok) throw new Error('The webhook returned an error (' + res.status + ').');
        ready = true;
        setStatus('');
      })
      .catch(function (err) {
        var reason = err instanceof TypeError ? 'Could not reach the webhook.' : err.message;
        setStatus('Indexing failed. ' + reason + ' Please upload the contract again.', true);
      })
      .then(function () {
        ingesting = false;
        replaceBtn.disabled = false;
        updateChat();
        if (ready) input.focus();
      });
  }

  function showFile(file) {
    if (ingesting) return;
    uploadError.hidden = true;
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      showError('Please choose a PDF file.');
      return;
    }
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(file);
    viewer.src = currentUrl;
    viewer.hidden = false;
    dropzone.hidden = true;
    fileName.textContent = file.name;
    fileName.title = file.name;
    fileSize.textContent = formatSize(file.size);
    chip.hidden = false;
    replaceBtn.hidden = false;
    openContract(window.contractNameFrom(file.name));
    ingest(file);
  }

  fileInput.addEventListener('change', function () {
    if (fileInput.files[0]) showFile(fileInput.files[0]);
    fileInput.value = ''; // allow re-selecting the same file
  });

  replaceBtn.addEventListener('click', function () { fileInput.click(); });

  // Drag and drop: works on the whole viewer, including over the PDF
  var viewerEl = document.querySelector('.viewer');
  viewerEl.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropzone.classList.add('drag');
  });
  viewerEl.addEventListener('dragleave', function () { dropzone.classList.remove('drag'); });
  viewerEl.addEventListener('drop', function (e) {
    e.preventDefault();
    dropzone.classList.remove('drag');
    if (e.dataTransfer.files[0]) showFile(e.dataTransfer.files[0]);
  });
  // Stop the browser from navigating to a PDF dropped outside the viewer
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });

  function scrollToEnd() { messages.scrollTop = messages.scrollHeight; }

  function buildMessage(text, who) {
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    return div;
  }

  function addMessage(text, who) {
    var div = buildMessage(text, who);
    messages.appendChild(div);
    scrollToEnd();
    return div;
  }

  // Assistant reply: response, then citations and reasoning beneath it
  function buildReply(data) {
    var div = document.createElement('div');
    div.className = 'msg bot rich';

    var answer = document.createElement('div');
    answer.className = 'answer';
    answer.textContent = data.response;
    div.appendChild(answer);

    if (data.citation.length) {
      var label = document.createElement('div');
      label.className = 'sub-label';
      label.textContent = data.citation.length === 1 ? 'Citation' : 'Citations';
      div.appendChild(label);
      data.citation.forEach(function (c) {
        var q = document.createElement('blockquote');
        q.className = 'citation';
        q.textContent = c;
        div.appendChild(q);
      });
    }

    if (data.reasoning) {
      var rl = document.createElement('div');
      rl.className = 'sub-label';
      rl.textContent = 'Reasoning';
      div.appendChild(rl);
      var r = document.createElement('div');
      r.className = 'reasoning';
      r.textContent = data.reasoning;
      div.appendChild(r);
    }
    return div;
  }

  function addAssistantReply(data) {
    messages.appendChild(buildReply(data));
    scrollToEnd();
  }

  // A saved row rendered exactly like a live question and answer
  function turnNodes(row) {
    return [
      buildMessage(row.question, 'user'),
      buildReply({ response: row.response, citation: row.citation || [], reasoning: row.reasoning || '' })
    ];
  }
  window.chatUI = { turnNodes: turnNodes };

  // Switching contracts starts a fresh thread, then restores that contract's saved messages
  function openContract(name) {
    if (name === contractName) return;
    contractName = name;
    while (messages.children.length > 1) messages.removeChild(messages.lastChild); // keep the greeting
    var greeting = messages.firstElementChild;
    window.db.conversation(name)
      .then(function (rows) {
        if (name !== contractName) return;
        var saved = document.createDocumentFragment();
        rows.forEach(function (row) { saved.append.apply(saved, turnNodes(row)); });
        messages.insertBefore(saved, greeting.nextSibling);
        scrollToEnd();
      })
      .catch(function (err) { console.warn('Previous messages were not loaded:', err.message); });
  }

  // Validate and normalise the webhook JSON
  function normalise(body) {
    if (Array.isArray(body)) body = body[0]; // n8n can wrap the item in an array
    if (!body || typeof body.response !== 'string') {
      throw new Error('Unexpected response format from the webhook.');
    }
    return {
      response: body.response,
      citation: Array.isArray(body.citation) ? body.citation.map(String) : [],
      reasoning: typeof body.reasoning === 'string' ? body.reasoning : ''
    };
  }

  function askWebhook(message) {
    var fd = new FormData();
    fd.append('message', message);
    return postWebhook(config.CHAT_URL, fd).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) throw new Error('The webhook returned an error (' + res.status + ').');
        try { return normalise(JSON.parse(text)); }
        catch (e) {
          if (e instanceof SyntaxError) throw new Error('The webhook did not return valid JSON.');
          throw e;
        }
      });
    });
  }

  function showTyping() {
    var div = document.createElement('div');
    div.className = 'msg bot typing';
    div.setAttribute('aria-label', 'Assistant is typing');
    div.innerHTML = '<span></span><span></span><span></span>';
    messages.appendChild(div);
    scrollToEnd();
    return div;
  }

  function updateChat() {
    input.disabled = !ready;
    sendBtn.disabled = !ready || pending || !input.value.trim();
  }
  input.addEventListener('input', updateChat);
  updateChat();

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!ready || !text || pending) return;

    addMessage(text, 'user');
    input.value = '';

    pending = true;
    updateChat();
    var typing = showTyping();
    var askedAbout = contractName || 'Untitled contract';

    askWebhook(text)
      .then(function (data) {
        typing.remove();
        // The contract may have been replaced while waiting; save it under the one asked about
        if (askedAbout === (contractName || 'Untitled contract')) addAssistantReply(data);
        window.db.saveChat({ // not awaited: saving never delays or breaks the chat
          contract_name: askedAbout,
          question: text,
          response: data.response,
          citation: data.citation.length ? data.citation : null,
          reasoning: data.reasoning || null
        });
      })
      .catch(function (err) {
        typing.remove();
        var msg = err instanceof TypeError
          ? 'Could not reach the webhook. Check your connection and that the n8n workflow is running (CORS must also allow this page).'
          : err.message;
        var div = addMessage(msg, 'bot');
        div.classList.add('error-msg');
      })
      .then(function () {
        pending = false;
        updateChat();
        input.focus();
      });
  });
})();
