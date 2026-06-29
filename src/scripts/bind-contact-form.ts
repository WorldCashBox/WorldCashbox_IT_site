import { submitContactForm } from '@/scripts/contact-form';

export interface BindContactFormOptions {
  formId: string;
  successId?: string;
  errorId?: string;
  submitId?: string;
  requireEmail?: boolean;
  requireMessage?: boolean;
  requireConsent?: boolean;
  defaultSubmitLabel?: string;
}

export function bindContactForm(options: BindContactFormOptions) {
  const form = document.getElementById(options.formId) as HTMLFormElement | null;
  if (!form) return;

  const success = options.successId ? document.getElementById(options.successId) : null;
  const formError = options.errorId ? document.getElementById(options.errorId) : null;
  const submitButton = options.submitId
    ? (document.getElementById(options.submitId) as HTMLButtonElement | null)
    : (form.querySelector('[type="submit"]') as HTMLButtonElement | null);

  const requireEmail = options.requireEmail ?? false;
  const requireMessage = options.requireMessage ?? false;
  const requireConsent = options.requireConsent ?? true;
  const defaultLabel = options.defaultSubmitLabel ?? submitButton?.textContent ?? 'Отправить';

  function showError(id: string, message: string) {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = message;
      el.classList.remove('hidden');
    }
  }

  function clearErrors() {
    form.querySelectorAll('[role="alert"]').forEach((el) => {
      if (el.id.endsWith('-error')) el.classList.add('hidden');
    });
    formError?.classList.add('hidden');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    success?.classList.add('hidden');

    const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
    const phone = (form.elements.namedItem('phone') as HTMLInputElement).value.trim();
    const emailEl = form.elements.namedItem('email') as HTMLInputElement | null;
    const messageEl = form.elements.namedItem('message') as HTMLTextAreaElement | null;
    const consentEl = form.elements.namedItem('consent') as HTMLInputElement | null;
    const sourceField = form.elements.namedItem('source') as HTMLInputElement | null;

    const email = emailEl?.value.trim() ?? '';
    const message = messageEl?.value.trim() ?? '';
    const consent = consentEl?.checked ?? !requireConsent;
    const source = sourceField?.value.trim() || undefined;

    let valid = true;
    if (!name) {
      showError(`${form.id}-name-error`, 'Укажите имя');
      valid = false;
    }
    if (!phone || phone.length < 6) {
      showError(`${form.id}-phone-error`, 'Укажите корректный телефон');
      valid = false;
    }
    if (requireEmail && !email) {
      showError(`${form.id}-email-error`, 'Укажите email');
      valid = false;
    } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError(`${form.id}-email-error`, 'Некорректный email');
      valid = false;
    }
    if (requireMessage && !message) {
      showError(`${form.id}-message-error`, 'Напишите сообщение');
      valid = false;
    }
    if (requireConsent && !consent) {
      showError(`${form.id}-consent-error`, 'Нужно согласие на обработку персональных данных');
      valid = false;
    }

    if (!valid) return;

    submitButton?.setAttribute('disabled', 'true');
    if (submitButton) submitButton.textContent = 'Отправляем…';

    try {
      await submitContactForm({
        name,
        phone,
        email: email || undefined,
        message: message || undefined,
        source,
      });
      form.reset();
      success?.classList.remove('hidden');
    } catch (error) {
      const messageText =
        error instanceof Error && error.message === 'NOT_CONFIGURED'
          ? 'Сервис заявок временно недоступен. Позвоните нам или напишите на почту.'
          : 'Не удалось отправить заявку. Попробуйте позже или свяжитесь с нами по телефону.';

      if (formError) {
        formError.textContent = messageText;
        formError.classList.remove('hidden');
      }
    } finally {
      submitButton?.removeAttribute('disabled');
      if (submitButton) submitButton.textContent = defaultLabel;
    }
  });
}
