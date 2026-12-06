/**
 * Curated Stay Planner — client interaction layer.
 *
 * This module owns presentation and interaction only. Every business decision
 * comes from `src/lib/inquiry.ts`; every amount is formatted by
 * `src/lib/currency.ts`. Nothing is transmitted, persisted or collected.
 *
 * Accessibility behaviour:
 *  - validation issues are rendered as a linked error summary inside a
 *    `role="alert"` region,
 *  - summary changes are announced through a polite status region,
 *  - focus moves to the error summary on a failed review and to the summary
 *    heading on a successful review,
 *  - the live estimate is only shown while `evaluateInquiry` accepts the
 *    current input; it is cleared the moment the input is invalid,
 *  - the reviewed summary is withdrawn the moment any input changes, so a
 *    stale subtotal can never remain on screen (BR-020, BR-035).
 */

import { SEREIN_CONFIG, findAccommodation } from '../config/serein.config';
import type { AccommodationConfig } from '../config/serein.config';
import { addCalendarMonthsClamped, formatIsoDate } from '../lib/calendar';
import type { CivilDate } from '../lib/calendar';
import { tryFormatIdr } from '../lib/currency';
import { evaluateInquiry, reconcileSummary } from '../lib/inquiry';
import type { InquiryEvaluation, InquiryField, InquiryIssue, Itinerary, RawInquiryInput } from '../lib/inquiry';
import { getPropertyDate } from '../lib/property-time';
import { resolveAccommodationParam } from '../lib/stay-params';

const config = SEREIN_CONFIG;

const SUMMARY_FIELDS = [
  'accommodation',
  'check-in',
  'check-out',
  'nights',
  'guests',
  'rate',
  'preferences',
  'subtotal',
] as const;

type SummaryField = (typeof SUMMARY_FIELDS)[number];

const ESTIMATE_FIELDS = ['dates', 'nights', 'guests', 'subtotal'] as const;

type EstimateField = (typeof ESTIMATE_FIELDS)[number];

const BEDROOM_WORDS = ['None', 'One', 'Two', 'Three', 'Four'] as const;

function bedroomLabel(bedrooms: number): string {
  const word = BEDROOM_WORDS[bedrooms] ?? String(bedrooms);
  return `${word} ${bedrooms === 1 ? 'bedroom' : 'bedrooms'}`;
}

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function initPlanner(): void {
  const form = byId<HTMLFormElement>('planner-form');
  if (!form) return;

  const errors = byId<HTMLElement>('planner-errors');
  const errorsHeading = byId<HTMLElement>('planner-errors-heading');
  const errorsList = byId<HTMLUListElement>('planner-errors-list');
  const status = byId<HTMLElement>('planner-status');
  const summary = byId<HTMLElement>('itinerary-summary');
  const summaryHeading = byId<HTMLElement>('summary-heading');
  const emptyNote = byId<HTMLElement>('planner-empty');
  const estimate = byId<HTMLElement>('planner-estimate');
  const roomTitle = byId<HTMLElement>('summary-room-title');
  const roomEyebrow = byId<HTMLElement>('summary-room-eyebrow');
  const notice = byId<HTMLElement>('planner-notice');
  const rateNote = byId<HTMLElement>('selected-rate');
  const submit = byId<HTMLButtonElement>('planner-submit');

  const checkInInput = byId<HTMLInputElement>('check-in');
  const checkOutInput = byId<HTMLInputElement>('check-out');
  const guestsInput = byId<HTMLInputElement>('guests');
  const mediaPanels = Array.from(document.querySelectorAll<HTMLElement>('[data-planner-media]'));

  let referenceDate: CivilDate | null = getPropertyDate(new Date(), config.stayPolicy.timezone);
  let accepted: Itinerary | null = null;
  let validationTimer: number | undefined;

  // -------------------------------------------------------------------------
  // Form reading
  // -------------------------------------------------------------------------

  const selectedRadio = (): HTMLInputElement | null =>
    form.querySelector<HTMLInputElement>('input[name="accommodation"]:checked');

  const selectedAccommodation = (): AccommodationConfig | null => {
    const radio = selectedRadio();
    return radio ? findAccommodation(radio.value, config) : null;
  };

  const readInput = (): RawInquiryInput => ({
    accommodationId: selectedRadio()?.value ?? '',
    checkIn: checkInInput?.value ?? '',
    checkOut: checkOutInput?.value ?? '',
    guests: guestsInput?.value ?? '',
    preferences: Array.from(form.querySelectorAll<HTMLInputElement>('input[name="preferences"]:checked')).map(
      (input) => input.value,
    ),
  });

  const evaluate = (): InquiryEvaluation | null => {
    if (!referenceDate) return null;
    return evaluateInquiry(readInput(), { referenceDate, config });
  };

  // -------------------------------------------------------------------------
  // Announcements and summary rendering
  // -------------------------------------------------------------------------

  const announce = (message: string): void => {
    if (!status) return;
    status.textContent = '';
    window.setTimeout(() => {
      if (status) status.textContent = message;
    }, 0);
  };

  const setSummaryText = (field: SummaryField, value: string): void => {
    const node = summary?.querySelector<HTMLElement>(`[data-summary="${field}"]`);
    if (node) node.textContent = value;
  };

  const setEstimateText = (field: EstimateField, value: string): void => {
    const node = estimate?.querySelector<HTMLElement>(`[data-estimate="${field}"]`);
    if (node) node.textContent = value;
  };

  const clearEstimate = (): void => {
    if (estimate) estimate.hidden = true;
    for (const field of ESTIMATE_FIELDS) setEstimateText(field, '');
    // The empty note only returns when there is neither an estimate nor a
    // reviewed summary to show.
    if (emptyNote && summary?.hidden) emptyNote.hidden = false;
  };

  /**
   * The panel's resting copy depends on why nothing is shown: an untouched
   * form invites a selection, while a rejected one says so plainly instead of
   * asking for input that is already there.
   */
  const setEmptyNote = (kind: 'initial' | 'invalid'): void => {
    if (!emptyNote) return;
    emptyNote.textContent =
      kind === 'initial'
        ? 'Choose a suite, dates and guest count to see an estimate.'
        : 'Check your selection to see an estimate.';
  };

  const hasAnyInput = (): boolean =>
    Boolean(selectedRadio() || checkInInput?.value || checkOutInput?.value || guestsInput?.value);

  const clearSummary = (): void => {
    if (summary) summary.hidden = true;
    for (const field of SUMMARY_FIELDS) setSummaryText(field, '');
    if (emptyNote) emptyNote.hidden = false;
  };

  /**
   * A pre-review estimate of the current, valid input. It never renders an
   * amount for an invalid selection, and it yields to a reviewed summary.
   */
  const renderEstimate = (itinerary: Itinerary): void => {
    if (!estimate) return;
    if (summary && !summary.hidden) {
      clearEstimate();
      return;
    }

    setEstimateText('dates', `${itinerary.checkInLabel} — ${itinerary.checkOutLabel}`);
    setEstimateText('nights', String(itinerary.nights));
    setEstimateText('guests', String(itinerary.guests));
    setEstimateText('subtotal', itinerary.formattedSubtotal);
    if (emptyNote) emptyNote.hidden = true;
    estimate.hidden = false;
  };

  const updateEstimate = (): void => {
    const result = evaluate();
    if (result?.ok) renderEstimate(result.itinerary);
    else clearEstimate();
  };

  const renderSummary = (itinerary: Itinerary): void => {
    setSummaryText('accommodation', itinerary.accommodationName);
    setSummaryText('check-in', itinerary.checkInLabel);
    setSummaryText('check-out', itinerary.checkOutLabel);
    setSummaryText('nights', String(itinerary.nights));
    setSummaryText('guests', String(itinerary.guests));
    setSummaryText(
      'rate',
      `${itinerary.nights} ${itinerary.nights === 1 ? 'night' : 'nights'} × ${itinerary.formattedNightlyRate}`,
    );
    setSummaryText(
      'preferences',
      itinerary.preferences.length > 0
        ? itinerary.preferences.map((preference) => preference.label).join(', ')
        : 'None selected',
    );
    setSummaryText('subtotal', itinerary.formattedSubtotal);
    clearEstimate();
    if (summary) summary.hidden = false;
    if (emptyNote) emptyNote.hidden = true;

    announce(
      `Illustrative summary updated: ${itinerary.accommodationName}, ${itinerary.nights} nights, ${itinerary.formattedSubtotal}. This is not a reservation.`,
    );
  };

  // -------------------------------------------------------------------------
  // Validation rendering
  // -------------------------------------------------------------------------

  const fieldTargetId = (field: InquiryField): string => {
    switch (field) {
      case 'accommodation':
        return `accommodation-${config.accommodations[0]?.id ?? ''}`;
      case 'checkIn':
        return 'check-in';
      case 'checkOut':
        return 'check-out';
      case 'guests':
        return 'guests';
      case 'preferences':
        return `preference-${config.preferences[0]?.id ?? ''}`;
      default:
        return 'planner-heading';
    }
  };

  const inputsForField = (field: InquiryField): HTMLInputElement[] => {
    switch (field) {
      case 'accommodation':
        return Array.from(form.querySelectorAll<HTMLInputElement>('input[name="accommodation"]'));
      case 'preferences':
        return Array.from(form.querySelectorAll<HTMLInputElement>('input[name="preferences"]'));
      case 'checkIn':
        return checkInInput ? [checkInInput] : [];
      case 'checkOut':
        return checkOutInput ? [checkOutInput] : [];
      case 'guests':
        return guestsInput ? [guestsInput] : [];
      default:
        return [];
    }
  };

  const clearFieldErrors = (): void => {
    for (const input of form.querySelectorAll<HTMLInputElement>('input')) {
      input.removeAttribute('aria-invalid');
      if (input.getAttribute('aria-describedby') === 'planner-errors') {
        input.removeAttribute('aria-describedby');
      }
    }
  };

  const renderIssues = (issues: readonly InquiryIssue[]): void => {
    if (!errors || !errorsList) return;

    errorsList.replaceChildren();
    clearFieldErrors();

    if (issues.length === 0) {
      errors.hidden = true;
      return;
    }

    for (const issue of issues) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${fieldTargetId(issue.field)}`;
      link.textContent = issue.message;
      item.append(link);

      if (issue.guidance) {
        const guidance = document.createElement('span');
        guidance.className = 'issues__guidance';
        guidance.textContent = issue.guidance;
        item.append(guidance);
      }

      errorsList.append(item);

      for (const input of inputsForField(issue.field)) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'planner-errors');
      }
    }

    errors.hidden = false;
  };

  // -------------------------------------------------------------------------
  // Ancillary UI state
  // -------------------------------------------------------------------------

  const updateRateNote = (): void => {
    if (!rateNote) return;
    const accommodation = selectedAccommodation();
    rateNote.hidden = !accommodation;
    if (!accommodation) return;
    const rate = tryFormatIdr(accommodation.nightlyRateIdr);
    rateNote.textContent = rate.ok
      ? `${rate.formatted} per night · Illustrative`
      : 'The illustrative rate for this accommodation is unavailable.';
  };

  const syncUrl = (): void => {
    const accommodation = selectedAccommodation();
    const url = new URL(window.location.href);
    if (accommodation) url.searchParams.set('stay', accommodation.id);
    else url.searchParams.delete('stay');
    window.history.replaceState(null, '', url);
  };

  /**
   * Keeps the contextual image in step with the selected room without
   * re-rendering or fetching anything on the client. Before a selection is
   * made the first room's illustration is shown as a neutral preview.
   */
  const syncMedia = (): void => {
    if (mediaPanels.length === 0) return;
    const selected = selectedAccommodation()?.id ?? config.accommodations[0]?.id;
    for (const panel of mediaPanels) {
      panel.hidden = panel.dataset.plannerMedia !== selected;
    }
  };

  /**
   * The room title and image are a live preview of the current selection.
   * With no room chosen the panel stays deliberately neutral.
   */
  const syncRoomPreview = (): void => {
    const accommodation = selectedAccommodation();
    if (roomEyebrow) {
      roomEyebrow.textContent = accommodation ? bedroomLabel(accommodation.bedrooms) : 'Illustrative stay';
    }
    if (roomTitle) {
      roomTitle.textContent = accommodation ? accommodation.name : 'Your stay';
    }
  };

  const syncDateBounds = (): void => {
    if (!referenceDate) return;
    const minimum = formatIsoDate(referenceDate);
    const maximum = addCalendarMonthsClamped(referenceDate, config.stayPolicy.maxAdvanceMonths);
    if (checkInInput) {
      checkInInput.min = minimum;
      if (maximum) checkInInput.max = formatIsoDate(maximum);
    }
    if (checkOutInput) checkOutInput.min = minimum;
  };

  const showFatal = (message: string): void => {
    if (errors && errorsList) {
      const item = document.createElement('li');
      item.textContent = message;
      errorsList.replaceChildren(item);
      errors.hidden = false;
    }
    if (submit) submit.disabled = true;
    clearEstimate();
    announce(message);
  };

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------

  const runLiveValidation = (): void => {
    window.clearTimeout(validationTimer);
    validationTimer = undefined;

    const result = evaluate();
    if (!result) return;

    if (result.ok) {
      renderIssues([]);
      updateEstimate();
      return;
    }

    accepted = null;
    clearSummary();
    clearEstimate();
    setEmptyNote(hasAnyInput() ? 'invalid' : 'initial');
    renderIssues(result.issues);
  };

  // Keystrokes settle before errors are announced, so typing a date does not
  // produce a burst of assertive announcements.
  const scheduleLiveValidation = (): void => {
    window.clearTimeout(validationTimer);
    validationTimer = window.setTimeout(runLiveValidation, 180);
  };

  const syncPresentation = (): void => {
    updateRateNote();
    syncUrl();
    syncMedia();
    syncRoomPreview();

    if (accepted) {
      accepted = null;
      clearSummary();
      announce('Selection changed. The previous illustrative summary has been withdrawn.');
    }

    updateEstimate();
  };

  form.addEventListener('input', () => {
    syncPresentation();
    scheduleLiveValidation();
  });

  // A change event fires when focus leaves a field — including the moment a
  // pointer goes down on the submit control. Rendering validation or the
  // estimate synchronously here could shrink the document between mousedown
  // and mouseup and swallow the click. Let the debounced validation settle
  // instead; submit always recomputes from scratch.
  form.addEventListener('change', () => {
    scheduleLiveValidation();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    window.clearTimeout(validationTimer);

    // BR-036: refresh the property date before accepting an itinerary.
    referenceDate = getPropertyDate(new Date(), config.stayPolicy.timezone);
    if (!referenceDate) {
      showFatal('The current property date could not be determined, so no itinerary can be produced.');
      return;
    }
    syncDateBounds();

    const result = evaluate();
    if (!result) {
      showFatal('The stay planner is unavailable, so no itinerary can be produced.');
      return;
    }

    if (!result.ok) {
      accepted = null;
      clearSummary();
      clearEstimate();
      setEmptyNote(hasAnyInput() ? 'invalid' : 'initial');
      renderIssues(result.issues);
      announce(
        `Your selection has ${result.issues.length} issue${result.issues.length === 1 ? '' : 's'}. No summary has been produced.`,
      );
      errorsHeading?.focus();
      return;
    }

    const reconciliation = reconcileSummary(accepted, result);
    accepted = reconciliation.itinerary;
    renderIssues([]);
    if (accepted) {
      renderSummary(accepted);
      summaryHeading?.focus();
    }
  });

  // -------------------------------------------------------------------------
  // Initialisation
  // -------------------------------------------------------------------------

  if (!referenceDate) {
    showFatal('The current property date could not be determined, so the stay planner is unavailable.');
    return;
  }

  syncDateBounds();

  const resolution = resolveAccommodationParam(new URLSearchParams(window.location.search).get('stay'), config);
  if (resolution.rejected) {
    if (notice) {
      notice.hidden = false;
      notice.textContent =
        'The link you followed named an accommodation that is not part of this demonstration. Choose one of the options below.';
    }
  }
  if (resolution.accommodationId) {
    const radio = form.querySelector<HTMLInputElement>(
      `input[name="accommodation"][value="${resolution.accommodationId}"]`,
    );
    if (radio) radio.checked = true;
  }

  updateRateNote();
  syncUrl();
  syncMedia();
  syncRoomPreview();
  updateEstimate();
  // Keep the native submission path disabled until the local handler is ready.
  if (submit) submit.disabled = false;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPlanner, { once: true });
} else {
  initPlanner();
}
