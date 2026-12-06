const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEnquiryInput(body) {
  const errors = {};
  const name = typeof body?.student_name === 'string' ? body.student_name.trim() : '';
  const email = typeof body?.student_email === 'string' ? body.student_email.trim() : '';
  const question = typeof body?.question === 'string' ? body.question.trim() : '';

  if (name.length < 2 || name.length > 80) {
    errors.student_name = 'Name must be between 2 and 80 characters.';
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    errors.student_email = 'Enter a valid email address.';
  }
  if (question.length < 10 || question.length > 1000) {
    errors.question = 'Question must be between 10 and 1000 characters.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      student_name: name,
      student_email: email,
      question,
      channel: 'web',
    },
  };
}
