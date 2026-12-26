// Limity i stałe współdzielone przez przeglądarkę (src/) i funkcje serwerowe (api/).
// Plik nie może importować niczego spoza `shared/`.

export const SETTLEMENT_BUCKET = 'settlements';

export const MAX_IMAGE_SIZE_MB = 8;
export const MAX_DOCUMENT_SIZE_MB = 20;

export const CONTACT_EMAIL = 'biuro@zaplon.org.pl';
export const CONTACT_MESSAGE_MIN = 5;
export const CONTACT_MESSAGE_MAX = 5000;
export const FIELD_NAME_MAX = 200;
