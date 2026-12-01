import {
  isContactTopicId,
  topicDetailCopy,
  topicNeedsDetail,
} from '@/data/contact-topics';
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
  requireTopic?: boolean;
  defaultSubmitLabel?: string;
}

type ValidatedField = 'topic' | 'topicDetail' | 'name' | 'phone' | 'email' | 'message' | 'consent';

const FIELD_ORDER: ValidatedField[] = [
  'topic',
  'topicDetail',
  'name',
  'phone',
  'email',
  'message',
  'consent',
];

const FIELD_LIMITS = {
  name: 120,
  phone: 18,
  email: 254,
  message: 2000,
  topicDetail: 240,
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

function getSelectedTopic(form: HTMLFormElement): string {
  return form.querySelector<HTMLInputElement>('input[name="topic"]:checked')?.value.trim() ?? '';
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
  const requireTopic = options.requireTopic ?? Boolean(form.elements.namedItem('topic'));
  const defaultLabel = options.defaultSubmitLabel ?? submitButton?.textContent ?? 'Отправить';

  const topicDetailWrap = form.querySelector<HTMLElement>('[data-topic-detail]');
  const topicDetailLabel = form.querySelector<HTMLLabelElement>('#contact-topic-detail-label');
  const topicDetailInput = form.elements.namedItem('topicDetail');

  let submitting = false;

  const syncTopicDetail = () => {
    const topic = getSelectedTopic(form);
    const needsDetail = topicNeedsDetail(topic);
    const copy = topicDetailCopy(topic);

    if (topicDetailWrap) {
      topicDetailWrap.hidden = !needsDetail;
      topicDetailWrap.classList.toggle('hidden', !needsDetail);
    }
    if (topicDetailLabel) topicDetailLabel.textContent = copy.label;
    if (topicDetailInput instanceof HTMLInputElement) {
      topicDetailInput.placeholder = copy.placeholder;
      topicDetailInput.required = needsDetail;
      if (!needsDetail) {
        topicDetailInput.value = '';
        setFieldInvalid('topicDetail', false);
        const err = document.getElementById(getErrorId(form.id, 'topicDetail'));
        err?.classList.add('hidden');
      }
    }
  };

  const ensureFieldA11y = (field: ValidatedField) => {
    const control = getFieldControl(form, field);
    const errorId = getErrorId(form.id, field);
    if (!control) return;

    if (field === 'topic') {
      const group = form.querySelector('[role="radiogroup"][aria-labelledby]');
      if (group) {
        const describedBy = group.getAttribute('aria-describedby');
        if (!describedBy?.split(/\s+/).includes(errorId)) {
          group.setAttribute('aria-describedby', describedBy ? `${describedBy} ${errorId}` : errorId);
        }
      }
      return;
    }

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

  form.querySelectorAll<HTMLInputElement>('input[name="topic"]').forEach((input) => {
    input.addEventListener('change', syncTopicDetail);
  });
  syncTopicDetail();

  function setFieldInvalid(field: ValidatedField, invalid: boolean) {
    if (field === 'topic') {
      const group = form.querySelector<HTMLElement>('.contact-topic-group');
      if (!group) return;
      if (invalid) group.setAttribute('aria-invalid', 'true');
      else group.removeAttribute('aria-invalid');
      return;
    }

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
    const topicDetailEl = form.elements.namedItem('topicDetail') as HTMLInputElement | null;
    const topic = getSelectedTopic(form);
    const topicDetail = topicDetailEl?.value.trim() ?? '';

    const email = emailEl?.value.trim() ?? '';
    const message = messageEl?.value.trim() ?? '';
    const consent = consentEl?.checked ?? !requireConsent;
    const source = sourceField?.value.trim() || window.location.pathname;
    const website = honeypotEl?.value.trim() ?? '';

    const invalidFields: ValidatedField[] = [];

    if (requireTopic) {
      if (!topic || !isContactTopicId(topic)) {
        showError('topic', 'Выберите вариант');
        invalidFields.push('topic');
      }
    }

    if (topicNeedsDetail(topic)) {
      if (!topicDetail) {
        showError('topicDetail', topic === 'custom' ? 'Напишите, что разработать' : 'Уточните, о чём речь');
        invalidFields.push('topicDetail');
      } else if (topicDetail.length > FIELD_LIMITS.topicDetail) {
        showError('topicDetail', `Не более ${FIELD_LIMITS.topicDetail} символов`);
        invalidFields.push('topicDetail');
      }
    }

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
      if (first === 'topic') {
        form.querySelector<HTMLInputElement>('input[name="topic"]')?.focus();
      } else {
        getFieldControl(form, first!)?.focus();
      }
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
        topic: topic || undefined,
        topicDetail: topicNeedsDetail(topic) ? topicDetail : undefined,
        source,
        website: website || undefined,
      });
      form.reset();
      const phoneAfterReset = form.elements.namedItem('phone');
      if (phoneAfterReset instanceof HTMLInputElement) {
        phoneAfterReset.value = PHONE_MASK_EMPTY;
      }
      const topicGroup = form.querySelector<HTMLElement>('.contact-topic-group');
      const defaultTopic = topicGroup?.dataset.defaultTopic?.trim();
      if (defaultTopic) {
        const defaultInput = form.querySelector<HTMLInputElement>(
          `input[name="topic"][value="${CSS.escape(defaultTopic)}"]`,
        );
        if (defaultInput) defaultInput.checked = true;
      }
      syncTopicDetail();
      success?.classList.remove('hidden');
      success?.focus();
      reachMetrikaGoal(METRIKA_GOALS.LEAD_FORM, {
        source: source ?? 'contact-form',
        topic: topic || undefined,
      });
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
