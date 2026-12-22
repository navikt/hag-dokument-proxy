import { requestOboToken } from "@navikt/oasis";
import { logger } from "@navikt/pino-logger";
import { validate } from "uuid";
import { loggUpstreamFeil } from "./loggUpstreamFeil.js";

const API_BASEPATH = process.env.API_BASEPATH || "";
const AUDIENCE = process.env.AUDIENCE || "";
const SYKEPENGER_PATHS = {
  sykmelding: "sykmelding",
  sykepengesoeknad: "sykepengesoeknad",
  refusjon: "refusjon",
};

export function isSykepengerType(type) {
  return type in SYKEPENGER_PATHS;
}

export async function hentSykepengerDokument(token, dokumentType, dokumentId) {
  const path = SYKEPENGER_PATHS[dokumentType];

  if (!validate(dokumentId)) {
    return { ok: false, redirect: "/ugyldig" };
  }

  const obo = await requestOboToken(token, AUDIENCE);
  if (!obo.ok) {
    logger.error(`Feil ved henting av OBO-token med audience ${AUDIENCE}`);
    return {
      ok: false,
      redirect: "/feilmelding",
    };
  }

  const data = await fetch(`${API_BASEPATH}/${path}/${dokumentId}/pdf`, {
    method: "GET",
    headers: {
      Accept: "application/pdf, application/json",
      Authorization: `Bearer ${obo.token}`,
    },
  });

  if (!data.ok) {
    loggUpstreamFeil(
      data,
      { dokumentType, dokumentId },
      `Feil ved henting av ${dokumentType} med ID ${dokumentId}`,
    );
    if (data.status === 404) return { ok: false, redirect: "/404" };
    if (data.status === 403) return { ok: false, redirect: "/403" };
    if (data.status === 401) return { ok: false, redirect: "/403" };
    return {
      ok: false,
      redirect: "/feilmelding",
    };
  }

  return { ok: true, data };
}
