import { logger } from "@navikt/pino-logger";

// 403 (manglende tilgang) og 404 (finnes ikke) skyldes brukerens forespørsel, ikke feil hos oss
const FORVENTEDE_STATUSER = new Set([403, 404]);

export function loggUpstreamFeil(
  response,
  { dokumentType, dokumentId },
  melding,
) {
  const felter = { status: response.status, dokumentType, dokumentId };
  const tekst = `${melding}: ${response.status} ${response.statusText}`;

  if (FORVENTEDE_STATUSER.has(response.status)) {
    logger.warn(felter, tekst);
  } else {
    logger.error(felter, tekst);
  }
}
