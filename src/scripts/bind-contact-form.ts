import { submitContactForm } from '@/scripts/contact-form';
import { METRIKA_GOALS, reachMetrikaGoal } from '@/scripts/metrika';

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

type ValidatedField = 'name' | 'phone' | 'email' | 'message' | 'consent';

const FIELD_ORDER: ValidatedField[] = ['name', 'phone', 'email', 'message', 'consent'];

const FIELD_LIMITS = {
  name: 120,
  phone: 18,
  email: 254,
  message: 2000,
} as const;

const PHONE_MASK_EMPTY = '+7(';
const PHONE_MASK_FULL = '+7(999)-999-99-99';
const PHONE_NATIONAL_DIGITS = 10;
const PHONE_PREFIX_LEN = PHONE_MASK_EMPTY.length;

function extractNationalDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.startsWith('7') || digits.startsWith('8')) {
    return digits.slice(1, 1 + PHONE_NATIONAL_DIGITS);
  }
  return digits.slice(0, PHONE_NATIONAL_DIGITS);
}

function formatPhoneMask(nationalDigits: string): string {
  if (!nationalDigits) return PHONE_MASK_EMPTY;

  const d = nationalDigits;
  let result = '+7(';
  result += d.slice(0, 3);
  if (d.length > 3) result += `)-${d.slice(3, 6)}`;
  if (d.length > 6) result += `-${d.slice(6, 8)}`;
  if (d.length > 8) result += `-${d.slice(8, 10)}`;
  return result;
}

function bindPhoneInput(input: HTMLInputElement) {
  const applyMask = () => {
    const national = extractNationalDigits(input.value);
    input.value = formatPhoneMask(national);
  };

  if (!input.value.trim() || input.value === '+7') {
    input.value = PHONE_MASK_EMPTY;
  } else {
    applyMask();
  }

  input.addEventListener('focus', () => {
    if (!extractNationalDigits(input.value)) {
      input.value = PHONE_MASK_EMPTY;
    }
  });

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Backspace' && event.key !== 'Delete') return;

    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    if (start < PHONE_PREFIX_LEN || (start === end && start <= PHONE_PREFIX_LEN)) {
      event.preventDefault();
    }
  });

  input.addEventListener('input', applyMask);

  input.addEventListener('blur', () => {
    if (!extractNationalDigits(input.value)) {
      input.value = PHONE_MASK_EMPTY;
    }
  });
}

function getFieldControl(form: HTMLFormElement, field: ValidatedField): HTMLElement | null {
  const item = form.elements.namedItem(field);
  if (item instanceof HTMLElement) return item;
  if (item instanceof RadioNodeList && item[0] instanceof HTMLElement) return item[0];
  return null;
}

function getErrorId(formId: string, field: ValidatedField): string {
  return `${formId}-${field}-error`;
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

  let submitting = false;

  const ensureFieldA11y = (field: ValidatedField) => {
    const control = getFieldControl(form, field);
    const errorId = getErrorId(form.id, field);
    if (!control) return;

    const describedBy = control.getAttribute('aria-describedby');
    if (!describedBy?.split(/\s+/).includes(errorId)) {
      const next = describedBy ? `${describedBy} ${errorId}` : errorId;
      control.setAttribute('aria-describedby', next);
    }
  };

  for (const field of FIELD_ORDER) {
    if (getFieldControl(form, field)) ensureFieldA11y(field);
  }

  const phoneInput = form.elements.namedItem('phone');
  if (phoneInput instanceof HTMLInputElement) {
    bindPhoneInput(phoneInput);
  }

  function setFieldInvalid(field: ValidatedField, invalid: boolean) {
    const control = getFieldControl(form, field);
    if (!control) return;
    if (invalid) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }

  function showError(field: ValidatedField, message: string) {
    const id = getErrorId(form.id, field);
    const el = document.getElementById(id);
    if (el) {
      el.textContent = message;
      el.classList.remove('hidden');
    }
    setFieldInvalid(field, true);
  }

  function clearErrors() {
    form.querySelectorAll('[role="alert"]').forEach((el) => {
      if (el.id.endsWith('-error')) el.classList.add('hidden');
    });
    formError?.classList.add('hidden');

    for (const field of FIELD_ORDER) {
      setFieldInvalid(field, false);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;

    clearErrors();
    success?.classList.add('hidden');

    const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
    const phoneRaw = (form.elements.namedItem('phone') as HTMLInputElement).value.trim();
    const phoneDigits = extractNationalDigits(phoneRaw);
    const phone = formatPhoneMask(phoneDigits);
    const emailEl = form.elements.namedItem('email') as HTMLInputElement | null;
    const messageEl = form.elements.namedItem('message') as HTMLTextAreaElement | null;
    const consentEl = form.elements.namedItem('consent') as HTMLInputElement | null;
    const sourceField = form.elements.namedItem('source') as HTMLInputElement | null;
    const honeypotEl = form.elements.namedItem('website') as HTMLInputElement | null;

    const email = emailEl?.value.trim() ?? '';
    const message = messageEl?.value.trim() ?? '';
    const consent = consentEl?.checked ?? !requireConsent;
    const source = sourceField?.value.trim() || undefined;
    const website = honeypotEl?.value.trim() ?? '';

    const invalidFields: ValidatedField[] = [];

    if (!name) {
      showError('name', 'Укажите имя');
      invalidFields.push('name');
    } else if (name.length > FIELD_LIMITS.name) {
      showError('name', `Имя — не более ${FIELD_LIMITS.name} символов`);
      invalidFields.push('name');
    }

    if (phoneDigits.length < PHONE_NATIONAL_DIGITS) {
      showError('phone', `Укажите номер полностью: ${PHONE_MASK_FULL}`);
      invalidFields.push('phone');
    } else if (phone.length > FIELD_LIMITS.phone) {
      showError('phone', `Телефон — не более ${FIELD_LIMITS.phone} символов`);
      invalidFields.push('phone');
    }

    if (requireEmail && !email) {
      showError('email', 'Укажите email');
      invalidFields.push('email');
    } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('email', 'Некорректный email');
      invalidFields.push('email');
    } else if (email.length > FIELD_LIMITS.email) {
      showError('email', `Email — не более ${FIELD_LIMITS.email} символов`);
      invalidFields.push('email');
    }

    if (requireMessage && !message) {
      showError('message', 'Напишите сообщение');
      invalidFields.push('message');
    } else if (message.length > FIELD_LIMITS.message) {
      showError('message', `Сообщение — не более ${FIELD_LIMITS.message} символов`);
      invalidFields.push('message');
    }

    if (requireConsent && !consent) {
      showError('consent', 'Нужно согласие на обработку персональных данных');
      invalidFields.push('consent');
    }

    if (invalidFields.length > 0) {
      const first = FIELD_ORDER.find((field) => invalidFields.includes(field));
      const control = first ? getFieldControl(form, first) : null;
      control?.focus();
      return;
    }

    submitting = true;
    form.setAttribute('aria-busy', 'true');
    submitButton?.setAttribute('disabled', 'true');
    if (submitButton) submitButton.textContent = 'Отправляем…';

    try {
      await submitContactForm({
        name,
        phone,
        email: email || undefined,
        message: message || undefined,
        source,
        website: website || undefined,
      });
      form.reset();
      const phoneInput = form.elements.namedItem('phone');
      if (phoneInput instanceof HTMLInputElement) {
        phoneInput.value = PHONE_MASK_EMPTY;
      }
      success?.classList.remove('hidden');
      success?.focus();
      reachMetrikaGoal(METRIKA_GOALS.LEAD_FORM, { source: source ?? 'contact-form' });
    } catch (error) {
      const messageText =
        error instanceof Error && error.message === 'NOT_CONFIGURED'
          ? 'Сервис заявок временно недоступен. Позвоните нам или напишите на почту.'
          : 'Не удалось отправить заявку. Попробуйте позже или свяжитесь с нами по телефону.';

      if (formError) {
        formError.textContent = messageText;
        formError.classList.remove('hidden');
        formError.focus();
      }
    } finally {
      submitting = false;
      form.removeAttribute('aria-busy');
      submitButton?.removeAttribute('disabled');
      if (submitButton) submitButton.textContent = defaultLabel;
    }
  });
}
