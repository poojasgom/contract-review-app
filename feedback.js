(function () {
  var dialog = document.getElementById('feedback-dialog');
  var openBtn = document.getElementById('feedback-open');
  var form = document.getElementById('feedback-form');
  var fields = document.getElementById('feedback-fields');
  var success = document.getElementById('feedback-success');
  var banner = document.getElementById('feedback-error');
  var submitBtn = document.getElementById('feedback-submit');
  var spinner = submitBtn.querySelector('.spinner');
  var label = submitBtn.querySelector('.btn-label');
  var ratingField = document.getElementById('rating-field');
  var ratings = form.querySelectorAll('input[name="rating"]');
  var comment = document.getElementById('feedback-comment');
  var nameInput = document.getElementById('feedback-name');
  var email = document.getElementById('feedback-email');
  var submitting = false;

  function selectedRating() {
    var checked = form.querySelector('input[name="rating"]:checked');
    return checked ? Number(checked.value) : null;
  }

  function setError(control, errorId, message) {
    var el = document.getElementById(errorId);
    el.textContent = message;
    el.hidden = !message;
    if (control === ratingField) control.classList.toggle('invalid', !!message);
    else control.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  // Returns the first invalid control, or null when everything is valid
  function validate() {
    var ratingMsg = selectedRating() ? '' : 'Choose a rating from 1 to 5.';
    var text = comment.value.trim();
    var commentMsg = !text ? 'Enter your feedback.' : text.length > 5000 ? 'Keep your feedback under 5000 characters.' : '';
    var emailMsg = !email.value.trim() || (email.validity.valid && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim()))
      ? '' : 'Enter a valid email address, or leave this blank.';
    setError(ratingField, 'rating-error', ratingMsg);
    setError(comment, 'comment-error', commentMsg);
    setError(email, 'email-error', emailMsg);
    return ratingMsg ? ratings[0] : commentMsg ? comment : emailMsg ? email : null;
  }

  function setSubmitting(on) {
    submitting = on;
    fields.disabled = on;
    submitBtn.disabled = on;
    submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
    spinner.hidden = !on;
    label.textContent = on ? 'Submitting…' : 'Submit feedback';
  }

  function reset() {
    form.reset();
    setError(ratingField, 'rating-error', '');
    setError(comment, 'comment-error', '');
    setError(email, 'email-error', '');
    banner.hidden = true;
    form.hidden = false;
    success.hidden = true;
  }

  // A half-written draft is kept; only a finished submission is cleared on reopen
  openBtn.addEventListener('click', function () {
    if (!success.hidden) reset();
    dialog.showModal();
  });
  ['feedback-close', 'feedback-cancel', 'feedback-done'].forEach(function (id) {
    document.getElementById(id).addEventListener('click', function () { dialog.close(); openBtn.focus(); });
  });
  // Clear a field's error as soon as the user edits it
  form.addEventListener('input', function (e) {
    if (e.target.name === 'rating') setError(ratingField, 'rating-error', '');
    if (e.target === comment) setError(comment, 'comment-error', '');
    if (e.target === email) setError(email, 'email-error', '');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return;
    banner.hidden = true;
    var invalid = validate();
    if (invalid) { invalid.focus(); return; }

    var data = {
      rating: selectedRating(),
      feedback: comment.value.trim(),
      name: nameInput.value.trim() || null,
      email: email.value.trim() || null
    };
    setSubmitting(true);
    window.db.insertFeedback(data)
      .then(function () {
        setSubmitting(false);
        form.hidden = true;
        success.hidden = false;
        if (dialog.open) document.getElementById('feedback-done').focus();
      })
      .catch(function () {
        setSubmitting(false);
        banner.textContent = 'Your feedback was not submitted. Your entries are still here, so please try again.';
        banner.hidden = false;
        if (dialog.open) submitBtn.focus();
      });
  });
})();
