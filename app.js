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

  var INGEST_URL = 'https://usnikesh.app.n8n.cloud/webhook-test/d487554e-506e-45a2-8b66-8b65b48b8e42';
  var CHAT_URL = 'https://usnikesh.app.n8n.cloud/webhook-test/4f1d5804-70d3-43a7-ac13-41979289449c';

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
    fetch(INGEST_URL, { method: 'POST', body: fd })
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

  function addMessage(text, who) {
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    messages.appendChild(div);
    scrollToEnd();
    return div;
  }

  // Assistant reply: response, then citations and reasoning beneath it
  function addAssistantReply(data) {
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

    messages.appendChild(div);
    scrollToEnd();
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
    return fetch(CHAT_URL, { method: 'POST', body: fd }).then(function (res) {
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

    askWebhook(text)
      .then(function (data) {
        typing.remove();
        addAssistantReply(data);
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
