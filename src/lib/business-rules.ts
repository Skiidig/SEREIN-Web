/**
 * Business-rule register — BR-001 … BR-037 (PRD §12.2).
 *
 * This is a machine-readable map, not documentation that can drift: unit tests
 * assert that all 37 identifiers exist exactly once and that every rule
 * implemented in the inquiry engine is exercised by an executing scenario.
 *
 * `layer` describes where the rule is enforced:
 *  - `engine`        — pure TypeScript in `src/lib`; independently testable.
 *  - `configuration` — enforced by validated, centralized configuration.
 *  - `presentation`  — enforced by rendered copy, disclosure text or interaction
 *                      structure in the route layer.
 */

export type BusinessRuleId =
  | 'BR-001'
  | 'BR-002'
  | 'BR-003'
  | 'BR-004'
  | 'BR-005'
  | 'BR-006'
  | 'BR-007'
  | 'BR-008'
  | 'BR-009'
  | 'BR-010'
  | 'BR-011'
  | 'BR-012'
  | 'BR-013'
  | 'BR-014'
  | 'BR-015'
  | 'BR-016'
  | 'BR-017'
  | 'BR-018'
  | 'BR-019'
  | 'BR-020'
  | 'BR-021'
  | 'BR-022'
  | 'BR-023'
  | 'BR-024'
  | 'BR-025'
  | 'BR-026'
  | 'BR-027'
  | 'BR-028'
  | 'BR-029'
  | 'BR-030'
  | 'BR-031'
  | 'BR-032'
  | 'BR-033'
  | 'BR-034'
  | 'BR-035'
  | 'BR-036'
  | 'BR-037';

export type BusinessRuleLayer = 'engine' | 'configuration' | 'presentation';

export interface BusinessRule {
  readonly id: BusinessRuleId;
  readonly statement: string;
  readonly layer: BusinessRuleLayer;
  /** Symbols that implement or enforce the rule. */
  readonly implementation: readonly string[];
}

export const BUSINESS_RULES: readonly BusinessRule[] = Object.freeze([
  {
    id: 'BR-001',
    statement: 'Check-in must not precede the current date in the property timezone.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'getPropertyDate', 'compareCivilDates'],
  },
  {
    id: 'BR-002',
    statement: 'Check-out must be later than check-in.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'differenceInCalendarNights'],
  },
  {
    id: 'BR-003',
    statement: 'Guest count must be a positive integer.',
    layer: 'engine',
    implementation: ['parseGuestCount'],
  },
  {
    id: 'BR-004',
    statement: 'Guest count must not exceed the selected accommodation capacity.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'findCapacitySuggestion'],
  },
  {
    id: 'BR-005',
    statement: 'Accommodation must match a configured inventory category.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'findAccommodation'],
  },
  {
    id: 'BR-006',
    statement: 'Stay duration must be calculated using calendar dates.',
    layer: 'engine',
    implementation: ['differenceInCalendarNights', 'toEpochDay'],
  },
  {
    id: 'BR-007',
    statement: 'Invalid selections must produce understandable and accessible errors.',
    layer: 'presentation',
    implementation: ['InquiryIssue.message', 'renderIssues', 'aria-live regions'],
  },
  {
    id: 'BR-008',
    statement: 'Valid submissions produce a local demonstration itinerary only.',
    layer: 'engine',
    implementation: ['buildItinerary', 'Itinerary.bookingConfirmed'],
  },
  {
    id: 'BR-009',
    statement: 'No availability guarantee may be presented.',
    layer: 'presentation',
    implementation: ['disclosures.noAvailability', 'Itinerary.availabilityGuaranteed'],
  },
  {
    id: 'BR-010',
    statement: 'No personal guest information may be collected or transmitted.',
    layer: 'presentation',
    implementation: ['RawInquiryInput', 'disclosures.noPersonalInformation'],
  },
  {
    id: 'BR-011',
    statement: 'Users must be able to modify their selection.',
    layer: 'presentation',
    implementation: ['planner form controls', 'reconcileSummary'],
  },
  {
    id: 'BR-012',
    statement: 'Property timezone defaults to Asia/Makassar.',
    layer: 'configuration',
    implementation: ['SEREIN_CONFIG.stayPolicy.timezone'],
  },
  {
    id: 'BR-013',
    statement: 'Stay duration must satisfy the configured minimum-stay requirement.',
    layer: 'engine',
    implementation: ['evaluateInquiry'],
  },
  {
    id: 'BR-014',
    statement:
      'Accommodation subtotal equals valid stay duration multiplied by the selected nightly rate.',
    layer: 'engine',
    implementation: ['calculateSubtotalIdr'],
  },
  {
    id: 'BR-015',
    statement: 'All prices must be explicitly labelled illustrative.',
    layer: 'presentation',
    implementation: ['disclosures.illustrativePricing', 'Itinerary.pricingLabel'],
  },
  {
    id: 'BR-016',
    statement: 'Optional preferences must use predefined non-personal values.',
    layer: 'engine',
    implementation: ['resolvePreferences', 'APPROVED_PREFERENCE_IDS'],
  },
  {
    id: 'BR-017',
    statement: 'Preferences must not imply actual service availability or confirmation.',
    layer: 'presentation',
    implementation: ['disclosures.preferencesIllustrative', 'StayPreferenceConfig.description'],
  },
  {
    id: 'BR-018',
    statement: 'Optional preferences must not alter the base accommodation estimate.',
    layer: 'engine',
    implementation: ['buildItinerary'],
  },
  {
    id: 'BR-019',
    statement: 'Accommodation changes must trigger capacity validation and estimate recalculation.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'planner input handler'],
  },
  {
    id: 'BR-020',
    statement: 'Changes to reviewed input must invalidate or update the previous itinerary summary.',
    layer: 'engine',
    implementation: ['reconcileSummary', 'Itinerary.signature'],
  },
  {
    id: 'BR-021',
    statement: 'Unsupported occupancy must not be silently reduced.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'findCapacitySuggestion'],
  },
  {
    id: 'BR-022',
    statement: 'Taxes, service charges, and optional service fees must not be implied to be included.',
    layer: 'presentation',
    implementation: ['disclosures.taxesNotIncluded'],
  },
  {
    id: 'BR-023',
    statement: 'The itinerary must not be presented as a confirmed booking or final payable quote.',
    layer: 'engine',
    implementation: ['Itinerary.bookingConfirmed', 'Itinerary.finalQuote'],
  },
  {
    id: 'BR-024',
    statement: 'Only one accommodation unit may be selected per itinerary.',
    layer: 'configuration',
    implementation: ['SEREIN_CONFIG.stayPolicy.unitsPerItinerary', 'Itinerary.units'],
  },
  {
    id: 'BR-025',
    statement: 'Invalid input must not generate an accepted itinerary or valid subtotal.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'reconcileSummary'],
  },
  {
    id: 'BR-026',
    statement: 'Stay duration must not exceed the configured maximum.',
    layer: 'engine',
    implementation: ['evaluateInquiry'],
  },
  {
    id: 'BR-027',
    statement: 'Check-in must not exceed the configured advance check-in window.',
    layer: 'engine',
    implementation: ['evaluateInquiry', 'addCalendarMonthsClamped'],
  },
  {
    id: 'BR-028',
    statement:
      'The advance check-in window must use calendar-month arithmetic in the property timezone.',
    layer: 'engine',
    implementation: ['addCalendarMonthsClamped'],
  },
  {
    id: 'BR-029',
    statement: 'The advance check-in limit applies to check-in, not check-out.',
    layer: 'engine',
    implementation: ['evaluateInquiry'],
  },
  {
    id: 'BR-030',
    statement: 'Minimum stay, maximum stay, and advance check-in boundaries are inclusive.',
    layer: 'engine',
    implementation: ['evaluateInquiry'],
  },
  {
    id: 'BR-031',
    statement: 'All guest-facing monetary amounts must follow the standardized IDR formatting contract.',
    layer: 'engine',
    implementation: ['formatIdr', 'tryFormatIdr'],
  },
  {
    id: 'BR-032',
    statement: 'Nightly rates and subtotals must be finite, non-negative, safe integer IDR amounts.',
    layer: 'engine',
    implementation: ['isValidIdrAmount', 'calculateSubtotalIdr'],
  },
  {
    id: 'BR-033',
    statement:
      'Validation must not rely solely on date-picker constraints or presentation-layer restrictions.',
    layer: 'engine',
    implementation: ['evaluateInquiry'],
  },
  {
    id: 'BR-034',
    statement: 'Configuration values must be validated before use.',
    layer: 'configuration',
    implementation: ['validateConfiguration', 'assertValidConfiguration'],
  },
  {
    id: 'BR-035',
    statement: 'Invalid input must not leave a stale valid subtotal or accepted itinerary visible.',
    layer: 'engine',
    implementation: ['reconcileSummary'],
  },
  {
    id: 'BR-036',
    statement:
      'Date-dependent validation must be refreshed when the relevant property date changes and before itinerary acceptance.',
    layer: 'engine',
    implementation: ['Itinerary.signature', 'createPropertyClock'],
  },
  {
    id: 'BR-037',
    statement: 'Invalid or out-of-range dates must not be silently normalized into different valid dates.',
    layer: 'engine',
    implementation: ['parseIsoDate', 'evaluateInquiry'],
  },
]);

export const BUSINESS_RULE_IDS: readonly BusinessRuleId[] = BUSINESS_RULES.map((rule) => rule.id);

export function getBusinessRule(id: BusinessRuleId): BusinessRule {
  const rule = BUSINESS_RULES.find((candidate) => candidate.id === id);
  if (!rule) throw new Error(`Unknown business rule: ${String(id)}`);
  return rule;
}
