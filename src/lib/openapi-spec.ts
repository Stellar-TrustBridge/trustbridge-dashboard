import "server-only";

/**
 * OpenAPI 3.0.0 schema object
 */
export interface OpenAPISpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
    contact?: {
      name: string;
      url: string;
    };
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  paths: Record<string, Record<string, unknown>>;
  components?: {
    schemas?: Record<string, unknown>;
    securitySchemes?: Record<string, unknown>;
  };
}

/**
 * Generates the OpenAPI 3.0.0 specification for TrustBridge Dashboard
 */
export function generateOpenAPISpec(
  apiUrl: string = "http://localhost:3000"
): OpenAPISpec {
  return {
    openapi: "3.0.0",
    info: {
      title: "TrustBridge Dashboard API",
      version: "1.0.0",
      description:
        "API for managing Stellar address registrations and payout readiness validation",
      contact: {
        name: "TrustBridge",
        url: "https://github.com/Stellar-TrustBridge/trustbridge-dashboard",
      },
    },
    servers: [
      {
        url: apiUrl,
        description: "TrustBridge Dashboard API",
      },
    ],
    paths: {
      "/api/register": {
        get: {
          operationId: "getRegistration",
          summary: "Get contributor registration",
          tags: ["Registration"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Registration found",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/Registration",
                  },
                },
              },
            },
            "401": {
              description: "Not authenticated",
            },
            "404": {
              description: "Registration not found",
            },
          },
        },
        post: {
          operationId: "updateRegistration",
          summary: "Create or update contributor registration",
          tags: ["Registration"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/RegistrationInput",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Registration updated",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/Registration",
                  },
                },
              },
            },
            "400": {
              description: "Invalid request",
            },
            "401": {
              description: "Not authenticated",
            },
          },
        },
      },
      "/api/check": {
        post: {
          operationId: "checkAddress",
          summary: "Validate Stellar address via Horizon",
          tags: ["Validation"],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CheckRequest",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Address check result",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/CheckResult",
                  },
                },
              },
            },
            "400": {
              description: "Invalid address",
            },
            "429": {
              description: "Rate limit exceeded",
            },
          },
        },
      },
      "/api/contributors": {
        get: {
          operationId: "listContributors",
          summary: "List all contributors with readiness status",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "cursor",
              in: "query",
              schema: { type: "string" },
              description: "Pagination cursor (base64-encoded ID)",
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
              description: "Number of results per page",
            },
          ],
          responses: {
            "200": {
              description: "List of contributors",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/ContributorList",
                  },
                },
              },
            },
            "401": {
              description: "Not authenticated or not a maintainer",
            },
          },
        },
        post: {
          operationId: "recheckAllContributors",
          summary: "Batch re-check all contributors via Horizon",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Batch re-check initiated",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      checked: { type: "integer" },
                    },
                  },
                },
              },
            },
            "401": {
              description: "Not authenticated or not a maintainer",
            },
          },
        },
      },
      "/api/contributors/paginated": {
        get: {
          operationId: "listContributorsPaginated",
          summary: "List contributors with cursor pagination",
          description:
            "Returns a cursor-paginated page of contributors. Requires a maintainer session or an API key with the contributors:read scope.",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          parameters: [
            {
              name: "cursor",
              in: "query",
              schema: { type: "string" },
              description: "Opaque pagination cursor returned as nextCursor by a previous page",
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
              description: "Number of results per page",
            },
          ],
          responses: {
            "200": {
              description: "Paginated list of contributors",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/ContributorList",
                  },
                },
              },
            },
            "400": {
              description: "Invalid cursor or limit parameter",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access or contributors:read API-key scope required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/contributors/{id}": {
        get: {
          operationId: "getContributor",
          summary: "Get a single contributor by ID",
          description:
            "Returns contributor detail including readiness status. Requires a maintainer session or an API key with the contributors:read scope.",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Contributor identifier",
            },
          ],
          responses: {
            "200": {
              description: "Contributor detail",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Contributor" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access or contributors:read API-key scope required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "404": {
              description: "Contributor not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
        patch: {
          operationId: "updateContributor",
          summary: "Update a contributor",
          description:
            "Updates contributor fields. Requires a maintainer session and a valid CSRF token (x-csrf-token header).",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Contributor identifier",
            },
            {
              name: "x-csrf-token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token issued for the current session",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ContributorUpdateInput" },
              },
            },
          },
          responses: {
            "200": {
              description: "Contributor updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Contributor" },
                },
              },
            },
            "400": {
              description: "Invalid request body",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access required or CSRF token invalid.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "404": {
              description: "Contributor not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/contributors/{id}/notes": {
        get: {
          operationId: "listContributorNotes",
          summary: "List notes for a contributor",
          description:
            "Returns notes attached to a contributor. Requires a maintainer session or an API key with the contributors:read scope.",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Contributor identifier",
            },
            {
              name: "cursor",
              in: "query",
              schema: { type: "string" },
              description: "Opaque pagination cursor returned as nextCursor by a previous page",
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
              description: "Number of notes per page",
            },
          ],
          responses: {
            "200": {
              description: "List of contributor notes",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ContributorNoteList" },
                },
              },
            },
            "400": {
              description: "Invalid cursor or limit parameter",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access or contributors:read API-key scope required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "404": {
              description: "Contributor not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
        post: {
          operationId: "createContributorNote",
          summary: "Add a note to a contributor",
          description:
            "Creates a note on a contributor. Requires a maintainer session and a valid CSRF token (x-csrf-token header).",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Contributor identifier",
            },
            {
              name: "x-csrf-token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token issued for the current session",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ContributorNoteInput" },
              },
            },
          },
          responses: {
            "201": {
              description: "Note created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ContributorNote" },
                },
              },
            },
            "400": {
              description: "Invalid request body",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access required or CSRF token invalid.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "404": {
              description: "Contributor not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/contributors/export/csv": {
        get: {
          operationId: "exportContributorsCsv",
          summary: "Export contributors as CSV",
          description:
            "Streams a CSV export of contributors. Requires a maintainer session or an API key with the contributors:export scope.",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          responses: {
            "200": {
              description: "CSV export of contributors",
              content: {
                "text/csv": {
                  schema: { type: "string" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access or contributors:export API-key scope required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/contributors/export/json": {
        get: {
          operationId: "exportContributorsJson",
          summary: "Export contributors as JSON",
          description:
            "Returns a JSON export of contributors. Requires a maintainer session or an API key with the contributors:export scope.",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          responses: {
            "200": {
              description: "JSON export of contributors",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ContributorList" },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access or contributors:export API-key scope required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/contributors/export/cron": {
        post: {
          operationId: "runContributorExportCron",
          summary: "Trigger scheduled contributor export",
          description:
            "Triggers the scheduled contributor export job. Requires a maintainer session or an API key with the contributors:export scope, plus a valid CSRF token (x-csrf-token header).",
          tags: ["Contributors"],
          security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
          parameters: [
            {
              name: "x-csrf-token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token issued for the current session",
            },
          ],
          responses: {
            "200": {
              description: "Export job triggered",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      triggered: { type: "boolean" },
                      jobId: { type: "string" },
                    },
                  },
                },
              },
            },
            "401": {
              description: "Not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "403": {
              description: "Forbidden. Maintainer access, contributors:export API-key scope, or CSRF token required.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/stats": {
        get: {
          operationId: "getStats",
          summary: "Get aggregate readiness statistics",
          tags: ["Stats"],
          responses: {
            "200": {
              description: "Dashboard statistics",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/DashboardStats",
                  },
                },
              },
            },
          },
        },
      },
      "/api/metrics": {
        get: {
          operationId: "getAdminMetrics",
          summary: "Get admin operational metrics",
          description: "Returns contributor readiness, Horizon latency, address-change anomaly, audit activity, circuit-breaker, rate-limit, and operational configuration metrics. Requires operator access.",
          tags: ["Metrics"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Admin operational metrics snapshot",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AdminMetrics" },
                },
              },
            },
            "403": { description: "Forbidden. Operator access required." },
          },
        },
      },
      "/api/metrics/prometheus": {
        get: {
          operationId: "getPrometheusMetrics",
          summary: "Scrape Prometheus metrics",
          description: "Returns metrics in Prometheus text exposition format. Access requires an operator session or a bearer token listed in PROMETHEUS_SCRAPE_TOKENS.",
          tags: ["Metrics"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Prometheus text exposition",
              content: {
                "text/plain": {
                  schema: { type: "string" },
                },
              },
            },
            "403": { description: "Forbidden. Operator access or an allowlisted scrape token is required." },
          },
        },
      },
      "/api/disputes": {
        get: {
          operationId: "listDisputes",
          summary: "List disputes visible to the authenticated user",
          description: "Contributors see d

/* … truncated 32987 chars — edit only what you need near the top … */
