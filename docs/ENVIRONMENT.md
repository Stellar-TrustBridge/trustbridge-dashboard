# Environment Variables

This document describes the environment variables used by the TrustBridge dashboard, including validation rules and how related switches combine.

## Tracing (OpenTelemetry)

Tracing is controlled by two independent switches. **Both must be enabled** for tracing to activate:

| Variable | Description | Default | Validation |
| --- | --- | --- | --- |
| `OTEL_TRACES_ENABLED` | Enables OpenTelemetry trace collection/export. | `false` | Boolean (`true`/`false`). |
| `FEATURE_FLAG_OTEL_TRACES` | Feature flag gating tracing rollout. | `false` | Boolean (`true`/`false`). |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP collector endpoint URL. | _(unset)_ | Must be a well-formed URL. **HTTPS is required when `NODE_ENV=production`.** |
| `OTEL_SERVICE_NAME` | Service name reported on spans. | `trustbridge-dashboard` | Non-empty string. |

### Switch combination semantics

Tracing is active only when **both** `OTEL_TRACES_ENABLED=true` **and** `FEATURE_FLAG_OTEL_TRACES=true`.

- If either switch is `false` (or unset), tracing is disabled and no spans are exported.
- When both are enabled, `OTEL_EXPORTER_OTLP_ENDPOINT` must be set and valid; otherwise startup fails with a validation error.

### Validation rules

`OTEL_EXPORTER_OTLP_ENDPOINT` is validated at startup:

- **Empty**: rejected when tracing is enabled — the endpoint must be provided.
- **Malformed**: rejected if the value is not a valid URL (must include a scheme and host).
- **Oversized**: rejected if the value exceeds the maximum allowed length.
- **Insecure in production**: rejected if `NODE_ENV=production` and the URL scheme is not `https`.

Misconfiguration fails fast at startup with a stable, actionable error message rather than silently dropping spans or exporting to an unintended endpoint.

### Example

```dotenv
OTEL_TRACES_ENABLED=false
FEATURE_FLAG_OTEL_TRACES=false
OTEL_EXPORTER_OTLP_ENDPOINT=https://otel-collector.example.com:4318
OTEL_SERVICE_NAME=trustbridge-dashboard
```
