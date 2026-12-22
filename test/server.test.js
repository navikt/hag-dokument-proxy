import { describe, it, expect, vi, beforeEach } from "vitest";
import { Readable } from "node:stream";
import request from "supertest";
import "./mocks.js";
import { getToken, validateToken, requestOboToken } from "@navikt/oasis";
import { logger } from "@navikt/pino-logger";
import * as decoratorModule from "@navikt/nav-dekoratoren-moduler/ssr/index.js";

const { default: app } = await import("../src/server.js");

const SYKMELDING_PATH =
  "/dokument/sykmelding/550e8400-e29b-41d4-a716-446655440000.pdf";
const SOKNAD_PATH =
  "/dokument/sykepengesoeknad/550e8400-e29b-41d4-a716-446655440000.pdf";
const REFUSJON_PATH =
  "/dokument/refusjon/550e8400-e29b-41d4-a716-446655440000.pdf";
const GRAVID_SOKNAD_PATH =
  "/dokument/gravid-soeknad/550e8400-e29b-41d4-a716-446655440000.pdf";
const GRAVID_KRAV_PATH =
  "/dokument/gravid-krav/550e8400-e29b-41d4-a716-446655440000.pdf";
const KRONISK_SOKNAD_PATH =
  "/dokument/kronisk-soeknad/550e8400-e29b-41d4-a716-446655440000.pdf";
const KRONISK_KRAV_PATH =
  "/dokument/kronisk-krav/550e8400-e29b-41d4-a716-446655440000.pdf";
const DOKUMENT_ID = "550e8400-e29b-41d4-a716-446655440000";

function mockFetch({ ok = true, status = 200, contentLength = null } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      const headers = new Headers();
      if (contentLength) headers.set("content-length", String(contentLength));
      const body = Readable.toWeb(Readable.from(Buffer.from("%PDF-test")));
      return Promise.resolve({
        ok,
        status,
        statusText: String(status),
        headers,
        body,
      });
    }),
  );
}

function mockJsonResponse({ ok = true, status = 200 } = {}) {
  return Promise.resolve({
    ok,
    status,
    statusText: String(status),
    headers: new Headers({ "content-type": "application/json" }),
    json: () => Promise.resolve({ navn: "Test Person" }),
  });
}

function mockPdfResponse({
  ok = true,
  status = 200,
  contentLength = null,
} = {}) {
  const headers = new Headers();
  if (contentLength) headers.set("content-length", String(contentLength));
  const body = Readable.toWeb(Readable.from(Buffer.from("%PDF-test")));
  return Promise.resolve({
    ok,
    status,
    statusText: String(status),
    headers,
    body,
  });
}

function mockFritakagpFetch({
  jsonOk = true,
  jsonStatus = 200,
  pdfOk = true,
  pdfStatus = 200,
  contentLength = null,
} = {}) {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockReturnValueOnce(mockJsonResponse({ ok: jsonOk, status: jsonStatus }))
      .mockReturnValueOnce(
        mockPdfResponse({ ok: pdfOk, status: pdfStatus, contentLength }),
      ),
  );
}

describe("Server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.mocked(getToken).mockReturnValue("mock-token");
    vi.mocked(validateToken).mockResolvedValue({ ok: true });
    vi.mocked(requestOboToken).mockResolvedValue({
      ok: true,
      token: "obo-token",
    });
  });

  describe("X-Powered-By", () => {
    it("skal ikke sende X-Powered-By-header", async () => {
      mockFetch();
      const response = await request(app).get(SYKMELDING_PATH);
      expect(response.headers["x-powered-by"]).toBeUndefined();
    });
  });

  describe("PDF-endepunkt", () => {
    it("skal returnere PDF ved gyldig sykmelding-forespørsel", async () => {
      mockFetch();
      const response = await request(app).get(SYKMELDING_PATH).expect(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
    });

    it("skal returnere PDF ved gyldig soknad-forespørsel", async () => {
      mockFetch();
      const response = await request(app).get(SOKNAD_PATH).expect(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
    });

    it("skal returnere PDF ved gyldig refusjon-forespørsel", async () => {
      mockFetch();
      const response = await request(app).get(REFUSJON_PATH).expect(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
      expect(fetch).toHaveBeenCalledWith(
        `/refusjon/${DOKUMENT_ID}/pdf`,
        expect.objectContaining({ method: "GET" }),
      );
    });

    it("skal sette Content-Disposition med riktig filnavn", async () => {
      mockFetch();
      const response = await request(app).get(SYKMELDING_PATH).expect(200);
      expect(response.headers["content-disposition"]).toBe(
        `inline; filename="sykmelding-${DOKUMENT_ID}.pdf"`,
      );
    });

    it("skal videresende Content-Length når upstream sender den", async () => {
      const body = Buffer.from("%PDF-test");
      mockFetch({ contentLength: body.length });
      const response = await request(app).get(SYKMELDING_PATH).expect(200);
      expect(response.headers["content-length"]).toBe(String(body.length));
    });

    it("skal redirecte til /feilmelding når token mangler", async () => {
      vi.mocked(getToken).mockReturnValueOnce(null);
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/sesjonfeil");
    });

    it("skal redirecte til /feilmelding når token er ugyldig", async () => {
      vi.mocked(validateToken).mockResolvedValueOnce({ ok: false });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/sesjonfeil");
    });

    it("skal redirecte til /feilmelding når OBO-token feiler", async () => {
      vi.mocked(requestOboToken).mockResolvedValueOnce({ ok: false });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/feilmelding");
    });

    it("skal redirecte til /ugyldig når dokumentType er ugyldig", async () => {
      const response = await request(app)
        .get("/dokument/ukjent-type/550e8400-e29b-41d4-a716-446655440000.pdf")
        .expect(302);
      expect(response.headers.location).toBe("/dokument/ugyldig");
    });

    it("skal redirecte til /ugyldig når dokumentId ikke er en gyldig UUID", async () => {
      const response = await request(app)
        .get("/dokument/sykmelding/ikke-en-uuid.pdf")
        .expect(302);
      expect(response.headers.location).toBe("/dokument/ugyldig");
    });

    it("skal redirecte til /404 når upstream returnerer 404", async () => {
      mockFetch({ ok: false, status: 404 });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/404");
    });

    it("skal redirecte til /403 når upstream returnerer 403", async () => {
      mockFetch({ ok: false, status: 403 });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/403");
    });

    it("skal redirecte til /feilmelding ved annen upstream-feil", async () => {
      mockFetch({ ok: false, status: 500 });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/feilmelding");
    });

    it("skal redirecte til /403 når upstream returnerer 401", async () => {
      mockFetch({ ok: false, status: 401 });
      const response = await request(app).get(SYKMELDING_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/403");
    });

    it.each([403, 404])(
      "skal logge warn og ikke error når upstream returnerer %i",
      async (status) => {
        mockFetch({ ok: false, status });
        await request(app).get(SYKMELDING_PATH).expect(302);
        expect(logger.warn).toHaveBeenCalledWith(
          { status, dokumentType: "sykmelding", dokumentId: DOKUMENT_ID },
          expect.stringContaining(`${status}`),
        );
        expect(logger.error).not.toHaveBeenCalled();
      },
    );

    it.each([401, 500])(
      "skal logge error når upstream returnerer %i",
      async (status) => {
        mockFetch({ ok: false, status });
        await request(app).get(SYKMELDING_PATH).expect(302);
        expect(logger.error).toHaveBeenCalledWith(
          { status, dokumentType: "sykmelding", dokumentId: DOKUMENT_ID },
          expect.stringContaining(`${status}`),
        );
        expect(logger.warn).not.toHaveBeenCalled();
      },
    );
  });

  describe("Fritakagp PDF-endepunkt", () => {
    it.each([
      ["gravid-soeknad", GRAVID_SOKNAD_PATH],
      ["gravid-krav", GRAVID_KRAV_PATH],
      ["kronisk-soeknad", KRONISK_SOKNAD_PATH],
      ["kronisk-krav", KRONISK_KRAV_PATH],
    ])("skal returnere PDF for %s", async (type, path) => {
      mockFritakagpFetch();
      const response = await request(app).get(path).expect(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
      expect(response.headers["content-disposition"]).toBe(
        `inline; filename="${type}-${DOKUMENT_ID}.pdf"`,
      );
    });

    it("skal gjøre to fetch-kall (JSON + pdfgen) for fritakagp", async () => {
      mockFritakagpFetch();
      await request(app).get(GRAVID_SOKNAD_PATH).expect(200);
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("skal redirecte til /404 når fritakagp API returnerer 404", async () => {
      mockFritakagpFetch({ jsonOk: false, jsonStatus: 404 });
      const response = await request(app).get(GRAVID_SOKNAD_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/404");
    });

    it("skal redirecte til /403 når fritakagp API returnerer 403", async () => {
      mockFritakagpFetch({ jsonOk: false, jsonStatus: 403 });
      const response = await request(app).get(GRAVID_KRAV_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/403");
    });

    it.each([403, 404])(
      "skal logge warn og ikke error når fritakagp API returnerer %i",
      async (status) => {
        mockFritakagpFetch({ jsonOk: false, jsonStatus: status });
        await request(app).get(GRAVID_KRAV_PATH).expect(302);
        expect(logger.warn).toHaveBeenCalledWith(
          { status, dokumentType: "gravid-krav", dokumentId: DOKUMENT_ID },
          expect.stringContaining(`${status}`),
        );
        expect(logger.error).not.toHaveBeenCalled();
      },
    );

    it.each([401, 500])(
      "skal logge error når fritakagp API returnerer %i",
      async (status) => {
        mockFritakagpFetch({ jsonOk: false, jsonStatus: status });
        await request(app).get(GRAVID_KRAV_PATH).expect(302);
        expect(logger.error).toHaveBeenCalledWith(
          { status, dokumentType: "gravid-krav", dokumentId: DOKUMENT_ID },
          expect.stringContaining(`${status}`),
        );
        expect(logger.warn).not.toHaveBeenCalled();
      },
    );

    it("skal returnere PDF når pdfgen feiler første gang men lykkes på retry", async () => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockReturnValueOnce(mockJsonResponse())
          .mockReturnValueOnce(mockPdfResponse({ ok: false, status: 500 }))
          .mockReturnValueOnce(mockPdfResponse()),
      );
      const response = await request(app).get(KRONISK_SOKNAD_PATH).expect(200);
      expect(response.headers["content-type"]).toContain("application/pdf");
    });

    it("skal redirecte til /feilmelding når pdfgen feiler 2 ganger", async () => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockReturnValueOnce(mockJsonResponse())
          .mockReturnValueOnce(mockPdfResponse({ ok: false, status: 500 }))
          .mockReturnValueOnce(mockPdfResponse({ ok: false, status: 500 })),
      );
      const response = await request(app).get(KRONISK_SOKNAD_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/feilmelding");
    });

    it("skal redirecte til /feilmelding når OBO-token for fritakagp feiler", async () => {
      vi.mocked(requestOboToken).mockResolvedValueOnce({ ok: false });
      const response = await request(app).get(KRONISK_KRAV_PATH).expect(302);
      expect(response.headers.location).toBe("/dokument/feilmelding");
    });

    it("skal videresende Content-Length fra pdfgen", async () => {
      const body = Buffer.from("%PDF-test");
      mockFritakagpFetch({ contentLength: body.length });
      const response = await request(app).get(GRAVID_SOKNAD_PATH).expect(200);
      expect(response.headers["content-length"]).toBe(String(body.length));
    });
  });

  describe("Feilsider", () => {
    it("skal videresende feil uten å rendre når responsen allerede er sendt", async () => {
      const error = new Error("Responsen er allerede sendt");
      const res = { headersSent: true, status: vi.fn(), setHeader: vi.fn() };
      const next = vi.fn();
      const errorHandler = app.router.stack.find(
        (layer) => layer.handle.length === 4,
      ).handle;

      await errorHandler(error, {}, res, next);

      expect(next).toHaveBeenCalledExactlyOnceWith(error);
      expect(res.status).not.toHaveBeenCalled();
      expect(res.setHeader).not.toHaveBeenCalled();
    });

    it("skal injisere dekoratøren og sette CSP-header", async () => {
      const response = await request(app)
        .get("/dokument/feilmelding")
        .expect(200);

      expect(response.headers["content-security-policy"]).toBe(
        "default-src 'self'",
      );
      expect(decoratorModule.injectDecoratorServerSide).toHaveBeenCalledWith(
        expect.objectContaining({
          filePath: "dist/feilmelding/index.html",
          params: { context: "arbeidsgiver" },
        }),
      );
    });

    it("skal returnere 404 for ukjente stier", async () => {
      const response = await request(app).get("/finnes-ikke");
      expect(response.status).toBe(404);
    });

    it("skal falle tilbake til statisk HTML ved SSR-feil", async () => {
      vi.mocked(
        decoratorModule.injectDecoratorServerSide,
      ).mockRejectedValueOnce(new Error("SSR feilet"));
      const response = await request(app).get("/dokument/feilmelding");
      expect(response.status).toBe(200);
    });
  });
});
