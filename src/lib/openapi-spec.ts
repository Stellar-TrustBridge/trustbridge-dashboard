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
      "/api/auth/session-info": {
        get: {
          operationId: "getSessionInfo",
          summary: "Get current session and organization context",
          description:
            "Returns the authenticated user's session metadata, active organization, and CSRF token required for state-changing requests. Clients must send the returned CSRF token in the X-CSRF-Token header on mutating requests.",
          tags: ["Auth"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Session info",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      user: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          email: { type: "string", format: "email" },
                          role: { type: "string" },
                        },
                      },
                      organization: {
                        type: "object",
                        nullable: true,
                        properties: {
                          id: { type: "string" },
                          name: { type: "string" },
                          role: { type: "string" },
                        },
                      },
                      csrfToken: { type: "string" },
                    },
                  },
                },
              },
            },
            "401": { description: "Not authenticated" },
          },
        },
      },
      "/api/auth/switch-org": {
        post: {
          operationId: "switchOrganization",
          summary: "Switch the active organization for the current session",
          description:
            "Switches the active organization for the authenticated user. Requires a valid CSRF token in the X-CSRF-Token header. The user must be a member of the target organization.",
          tags: ["Auth"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "X-CSRF-Token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token obtained from /api/auth/session-info",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["organizationId"],
                  properties: {
                    organizationId: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Organization switched",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      organizationId: { type: "string" },
                    },
                  },
                },
              },
            },
            "400": { description: "Invalid request body" },
            "401": { description: "Not authenticated" },
            "403": {
              description: "Forbidden. Invalid CSRF token or user is not a member of the target organization.",
            },
          },
        },
      },
      "/api/invites/generate": {
        post: {
          operationId: "generateInvite",
          summary: "Generate an organization invite",
          description:
            "Creates a new invite for the active organization. Requires a valid CSRF token in the X-CSRF-Token header and an admin/owner role.",
          tags: ["Invites"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "X-CSRF-Token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token obtained from /api/auth/session-info",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    email: { type: "string", format: "email" },
                    role: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Invite generated",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      token: { type: "string" },
                      expiresAt: { type: "string", format: "date-time" },
                    },
                  },
                },
              },
            },
            "400": { description: "Invalid request body" },
            "401": { description: "Not authenticated" },
            "403": { description: "Forbidden. Invalid CSRF token or insufficient role." },
          },
        },
      },
      "/api/notifications": {
        get: {
          operationId: "listNotifications",
          summary: "List notifications for the authenticated user",
          tags: ["Notifications"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "cursor",
              in: "query",
              schema: { type: "string" },
              description: "Pagination cursor",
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
              description: "List of notifications",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      items: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            type: { type: "string" },
                            message: { type: "string" },
                            readAt: { type: "string", format: "date-time", nullable: true },
                            createdAt: { type: "string", format: "date-time" },
                          },
                        },
                      },
                      nextCursor: { type: "string", nullable: true },
                    },
                  },
                },
              },
            },
            "401": { description: "Not authenticated" },
          },
        },
      },
      "/api/notifications/email-nudge": {
        post: {
          operationId: "sendEmailNudge",
          summary: "Send an email nudge for pending notifications",
          description:
            "Triggers an email nudge to the authenticated user for unread notifications. Requires a valid CSRF token in the X-CSRF-Token header.",
          tags: ["Notifications"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "X-CSRF-Token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token obtained from /api/auth/session-info",
            },
          ],
          responses: {
            "200": {
              description: "Email nudge queued",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      queued: { type: "boolean" },
                    },
                  },
                },
              },
            },
            "401": { description: "Not authenticated" },
            "403": { description: "Forbidden. Invalid CSRF token." },
            "429": { description: "Rate limit exceeded" },
          },
        },
      },
      "/api/audit": {
        get: {
          operationId: "listAuditEvents",
          summary: "List audit events",
          description:
            "Returns audit log events scoped to the active organization. Requires operator or maintainer access.",
          tags: ["Audit"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "cursor",
              in: "query",
              schema: { type: "string" },
              description: "Pagination cursor",
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 50 },
              description: "Number of results per page",
            },
            {
              name: "action",
              in: "query",
              schema: { type: "string" },
              description: "Filter by audit action",
            },
          ],
          responses: {
            "200": {
              description: "List of audit events",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      items: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            action: { type: "string" },
                            actorId: { type: "string" },
                            targetId: { type: "string", nullable: true },
                            metadata: { type: "object", nullable: true },
                            createdAt: { type: "string", format: "date-time" },
                          },
                        },
                      },
                      nextCursor: { type: "string", nullable: true },
                    },
                  },
                },
              },
            },
            "401": { description: "Not authenticated" },
            "403": { description: "Forbidden. Operator or maintainer access required." },
          },
        },
      },
      "/api/contract-sync": {
        post: {
          operationId: "syncContractState",
          summary: "Sync on-chain contract state",
          description:
            "Triggers a synchronization of on-chain contract state into the dashboard. Requires operator access and a valid CSRF token in the X-CSRF-Token header.",
          tags: ["Contract"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "X-CSRF-Token",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "CSRF token obtained from /api/auth/session-info",
            },
          ],
          responses: {
            "200": {
              description: "Contract state synced",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      synced: { type: "boolean" },
                      lastSyncedAt: { type: "string", format: "date-time" },
                    },
                  },
                },
              },
            },
            "401": { description: "Not authenticated" },
            "403": { description: "Forbidden. Operator access or valid CSRF token required." },
            "502": { description: "Upstream contract/RPC error" },
          },
        },
      },
      "/api/graphql": {
        post: {
          operationId: "graphqlQuery",
          summary: "Execute a GraphQL query",
          description:
            "GraphQL endpoint for dashboard data. Requires authentication. Mutations require a valid CSRF token in the X-CSRF-Token header.",
          tags: ["GraphQL"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["query"],
                  properties: {
                    query: { type: "string" },
                    variables: { type: "object", nullable: true },
                    operationName: { type: "string", nullable: true },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "GraphQL response",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      data: { type: "object", nullable: true },
                      errors: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            message: { type: "string" },
                            path: { type: "array", items: { type: "string" } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            "400": { description: "Malformed GraphQL request" },
            "401": { description: "Not authenticated" },
            "403": { description: "Forbidden. Invalid CSRF token for mutations." },
          },
        },
      },
      "/api/cron/{job}": {
        post: {
          operationId: "runCronJob",
          summary: "Internal: run a scheduled cron job",
          description:
            "Internal route invoked by the scheduler. Not a public client contract. Authenticated via a shared secret supplied in the Authorization header (CRON_SECRET).",
          tags: ["Internal"],
          security: [{ cronSecret: [] }],
          parameters: [
            {
              name: "job",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Cron job identifier",
            },
          ],
          responses: {
            "200": { description: "Cron job executed" },
            "401": { description: "Missing or invalid cron secret" },
          },
        },
      },
      "/api/webhooks/github-org-membership": {
        post: {
          operationId: "githubOrgMembershipWebhook",
          summary: "Internal: GitHub organization membership webhook",
          description:
            "Internal route receiving GitHub organization membership events. Not a public client contract. Authenticated via HMAC signature verification of the request body (X-Hub-Signature-256).",
          tags: ["Internal"],
          security: [{ githubWebhookHmac: [] }],
          parameters: [
            {
              name: "X-Hub-Signature-256",
              in: "header",
              required: true,
              schema: { type: "string" },
              description: "HMAC SHA-256 signature of the raw request body",
            },
          ],
          responses: {
            "200": { description: "Webhook processed" },
            "401": { description: "Missing or invalid HMAC signature" },
          },
        },
      },
      "/api/disputes": {
        get: {
          operationId: "listDisputes",
          summary: "List disputes visible to the authenticated user",
          description: "Contributors see d

/* … truncated 32987 chars — edit only what you need near the top … */
